import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Bucket, StorageItem } from '../types/storage';
import {
  CHUNK_BYTE_SIZE,
  SEED_BUCKETS,
  getDescendantIds,
  reassembleBase64ChunksToBytes,
  splitBytesToBase64Chunks,
} from '../utils/storageLogic';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  cacheBlobInIdb,
  clearCachedBlobsInIdb,
  deleteCachedBlobsInIdb,
  getCachedBlobFromIdb,
} from './indexedDb';
import type { FileUploadEntry } from './indexedDb';

const COLLECTION_BUCKETS = 'buckets';
const COLLECTION_ITEMS = 'items';
const COLLECTION_META = 'meta';

function generateCloudId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return Date.now();
}

export function subscribeCloudBuckets(
  onData: (buckets: Bucket[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = COLLECTION_BUCKETS;
  const q = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Bucket[] = snapshot.docs.map((snap) => {
        const data = snap.data();
        return {
          id: String(data.id ?? snap.id),
          name: String(data.name ?? ''),
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
          createdAt: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => a.createdAt - b.createdAt || a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

export function subscribeCloudItems(
  onData: (items: StorageItem[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = COLLECTION_ITEMS;
  const q = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: StorageItem[] = snapshot.docs.map((snap) => {
        const data = snap.data();
        return {
          id: String(data.id ?? snap.id),
          bucketId: String(data.bucketId ?? ''),
          parentId: typeof data.parentId === 'string' ? data.parentId : null,
          type: data.type === 'folder' ? 'folder' : 'file',
          name: String(data.name ?? ''),
          size: typeof data.size === 'number' ? data.size : 0,
          mimeType: String(data.mimeType ?? 'application/octet-stream'),
          extension: String(data.extension ?? ''),
          chunkCount: typeof data.chunkCount === 'number' ? data.chunkCount : 0,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
          createdAt: toMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

type BatchOp =
  | { kind: 'set'; ref: DocumentReference; data: Record<string, unknown> }
  | { kind: 'delete'; ref: DocumentReference };

async function commitOperationsInBatches(ops: BatchOp[], pathForError: string): Promise<void> {
  const BATCH_LIMIT = 400;
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const slice = ops.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const op of slice) {
      if (op.kind === 'set') {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, pathForError);
    }
  }
}

function buildCloudSeedOps(ownerId: string, useDeterministicIds: boolean): BatchOp[] {
  const ops: BatchOp[] = [];

  SEED_BUCKETS.forEach((def, bIndex) => {
    const bucketId = useDeterministicIds ? `seed_bkt_${bIndex}_${def.name}` : generateCloudId('bkt');
    ops.push({
      kind: 'set',
      ref: doc(db, COLLECTION_BUCKETS, bucketId),
      data: {
        id: bucketId,
        name: def.name,
        ownerId,
        visibility: 'public',
        createdAt: serverTimestamp(),
      },
    });

    def.folders.forEach((folderName, fIndex) => {
      const folderId = useDeterministicIds
        ? `seed_fld_${bIndex}_${fIndex}`
        : generateCloudId('fld');
      ops.push({
        kind: 'set',
        ref: doc(db, COLLECTION_ITEMS, folderId),
        data: {
          id: folderId,
          bucketId,
          parentId: null,
          type: 'folder',
          name: folderName,
          size: 0,
          mimeType: 'inode/directory',
          extension: '',
          chunkCount: 0,
          ownerId,
          visibility: 'public',
          createdAt: serverTimestamp(),
        },
      });
    });
  });

  ops.push({
    kind: 'set',
    ref: doc(db, COLLECTION_META, 'default_seed'),
    data: {
      seeded: true,
      ownerId,
      visibility: 'public',
      seededAt: serverTimestamp(),
    },
  });

  return ops;
}

export async function initializeDefaultBucketsInCloud(ownerId: string): Promise<boolean> {
  const sentinelRef = doc(db, COLLECTION_META, 'default_seed');
  let alreadySeeded = false;
  try {
    const snap = await getDoc(sentinelRef);
    alreadySeeded = snap.exists() && snap.data()?.seeded === true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${COLLECTION_META}/default_seed`);
  }

  if (alreadySeeded) {
    return false;
  }

  const ops = buildCloudSeedOps(ownerId, true);
  await commitOperationsInBatches(ops, COLLECTION_BUCKETS);
  return true;
}

export async function createCloudBucket(name: string, ownerId: string): Promise<string> {
  const id = generateCloudId('bkt');
  const path = `${COLLECTION_BUCKETS}/${id}`;
  try {
    await setDoc(doc(db, COLLECTION_BUCKETS, id), {
      id,
      name: name.trim(),
      ownerId,
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createCloudFolder(
  bucketId: string,
  parentId: string | null,
  name: string,
  ownerId: string
): Promise<string> {
  const id = generateCloudId('fld');
  const path = `${COLLECTION_ITEMS}/${id}`;
  try {
    await setDoc(doc(db, COLLECTION_ITEMS, id), {
      id,
      bucketId,
      parentId,
      type: 'folder',
      name: name.trim(),
      size: 0,
      mimeType: 'inode/directory',
      extension: '',
      chunkCount: 0,
      ownerId,
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function uploadFilesToCloud(
  bucketId: string,
  parentId: string | null,
  entries: FileUploadEntry[],
  ownerId: string
): Promise<string[]> {
  const createdIds: string[] = [];

  for (const entry of entries) {
    const itemId = generateCloudId('fil');
    const buffer = await entry.file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const base64Chunks = splitBytesToBase64Chunks(bytes, CHUNK_BYTE_SIZE);

    const ops: BatchOp[] = [
      {
        kind: 'set',
        ref: doc(db, COLLECTION_ITEMS, itemId),
        data: {
          id: itemId,
          bucketId,
          parentId,
          type: 'file',
          name: entry.resolvedName.slice(0, 150),
          size: entry.file.size,
          mimeType: (entry.file.type || 'application/octet-stream').slice(0, 150),
          extension: entry.extension.slice(0, 16),
          chunkCount: base64Chunks.length,
          ownerId,
          visibility: 'public',
          createdAt: serverTimestamp(),
        },
      },
    ];

    base64Chunks.forEach((chunkData, index) => {
      ops.push({
        kind: 'set',
        ref: doc(db, COLLECTION_ITEMS, itemId, 'chunks', `chunk_${index}`),
        data: {
          index,
          data: chunkData,
          ownerId,
          visibility: 'public',
        },
      });
    });

    await commitOperationsInBatches(ops, `${COLLECTION_ITEMS}/${itemId}`);
    await cacheBlobInIdb(itemId, entry.file);
    createdIds.push(itemId);
  }

  return createdIds;
}

export async function fetchCloudFileBlob(item: StorageItem): Promise<Blob | null> {
  const cached = await getCachedBlobFromIdb(item.id);
  if (cached) {
    return cached;
  }

  const chunksPath = `${COLLECTION_ITEMS}/${item.id}/chunks`;
  try {
    const q = query(
      collection(db, COLLECTION_ITEMS, item.id, 'chunks'),
      where('visibility', '==', 'public'),
      limit(25)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return null;
    }

    const sortedDocs = [...snap.docs].sort(
      (a, b) => Number(a.data().index ?? 0) - Number(b.data().index ?? 0)
    );
    const base64Parts = sortedDocs.map((d) => String(d.data().data ?? ''));
    const bytes = reassembleBase64ChunksToBytes(base64Parts);
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], {
      type: item.mimeType || 'application/octet-stream',
    });
    await cacheBlobInIdb(item.id, blob);
    return blob;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chunksPath);
  }
}

async function collectFileChunkDeleteOps(fileIds: string[]): Promise<BatchOp[]> {
  const ops: BatchOp[] = [];
  for (const fileId of fileIds) {
    const chunksPath = `${COLLECTION_ITEMS}/${fileId}/chunks`;
    try {
      const snap = await getDocs(
        query(
          collection(db, COLLECTION_ITEMS, fileId, 'chunks'),
          where('visibility', '==', 'public'),
          limit(25)
        )
      );
      snap.docs.forEach((chunkDoc) => {
        ops.push({ kind: 'delete', ref: chunkDoc.ref });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, chunksPath);
    }
  }
  return ops;
}

export async function deleteCloudBucket(bucketId: string, allItems: StorageItem[]): Promise<void> {
  const bucketItems = allItems.filter((item) => item.bucketId === bucketId);
  const fileIds = bucketItems.filter((item) => item.type === 'file').map((item) => item.id);

  const chunkDeleteOps = await collectFileChunkDeleteOps(fileIds);
  const ops: BatchOp[] = [
    ...chunkDeleteOps,
    ...bucketItems.map((item) => ({
      kind: 'delete' as const,
      ref: doc(db, COLLECTION_ITEMS, item.id),
    })),
    {
      kind: 'delete',
      ref: doc(db, COLLECTION_BUCKETS, bucketId),
    },
  ];

  await commitOperationsInBatches(ops, `${COLLECTION_BUCKETS}/${bucketId}`);
  await deleteCachedBlobsInIdb(fileIds);
}

export async function deleteCloudItem(itemId: string, allItems: StorageItem[]): Promise<string[]> {
  const idsToDelete = getDescendantIds(itemId, allItems);
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const fileIds = idsToDelete.filter((id) => itemMap.get(id)?.type === 'file');

  const chunkDeleteOps = await collectFileChunkDeleteOps(fileIds);
  const ops: BatchOp[] = [
    ...chunkDeleteOps,
    ...idsToDelete.map((id) => ({
      kind: 'delete' as const,
      ref: doc(db, COLLECTION_ITEMS, id),
    })),
  ];

  await commitOperationsInBatches(ops, `${COLLECTION_ITEMS}/${itemId}`);
  await deleteCachedBlobsInIdb(fileIds);
  return idsToDelete;
}

export async function resetDefaultInCloud(
  existingBuckets: Bucket[],
  existingItems: StorageItem[],
  ownerId: string
): Promise<void> {
  const fileIds = existingItems.filter((i) => i.type === 'file').map((i) => i.id);
  const chunkDeleteOps = await collectFileChunkDeleteOps(fileIds);

  const deleteOps: BatchOp[] = [
    ...chunkDeleteOps,
    ...existingItems.map((item) => ({
      kind: 'delete' as const,
      ref: doc(db, COLLECTION_ITEMS, item.id),
    })),
    ...existingBuckets.map((bucket) => ({
      kind: 'delete' as const,
      ref: doc(db, COLLECTION_BUCKETS, bucket.id),
    })),
  ];

  if (deleteOps.length > 0) {
    await commitOperationsInBatches(deleteOps, COLLECTION_BUCKETS);
  }

  const seedOps = buildCloudSeedOps(ownerId, false);
  await commitOperationsInBatches(seedOps, COLLECTION_BUCKETS);
  await clearCachedBlobsInIdb();
}
