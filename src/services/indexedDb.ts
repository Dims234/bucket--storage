import type { Bucket, StorageItem } from '../types/storage';
import { SEED_BUCKETS, getDescendantIds } from '../utils/storageLogic';

const DB_NAME = 'university-bucket-storage-db';
const DB_VERSION = 1;

const STORE_BUCKETS = 'buckets';
const STORE_ITEMS = 'items';
const STORE_BLOBS = 'blobs';
const STORE_META = 'meta';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia pada browser ini.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BUCKETS)) {
        db.createObjectStore(STORE_BUCKETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const itemStore = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        itemStore.createIndex('bucketId', 'bucketId', { unique: false });
        itemStore.createIndex('parentId', 'parentId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Operasi IndexedDB gagal.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Transaksi IndexedDB gagal.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transaksi IndexedDB dibatalkan.'));
  });
}

function buildSeedRecords(): { buckets: Bucket[]; items: StorageItem[] } {
  const baseTime = Date.now();
  const buckets: Bucket[] = [];
  const items: StorageItem[] = [];

  SEED_BUCKETS.forEach((def, bIndex) => {
    const bucketId = generateId('bkt');
    buckets.push({
      id: bucketId,
      name: def.name,
      createdAt: baseTime + bIndex,
    });

    def.folders.forEach((folderName, fIndex) => {
      items.push({
        id: generateId('fld'),
        bucketId,
        parentId: null,
        type: 'folder',
        name: folderName,
        size: 0,
        mimeType: 'inode/directory',
        extension: '',
        createdAt: baseTime + bIndex * 100 + fIndex,
      });
    });
  });

  return { buckets, items };
}

export async function initAndLoadStorage(): Promise<{ buckets: Bucket[]; items: StorageItem[] }> {
  const db = await openDatabase();
  try {
    const checkTx = db.transaction([STORE_BUCKETS, STORE_META], 'readonly');
    const existingBuckets = await requestToPromise<Bucket[]>(checkTx.objectStore(STORE_BUCKETS).getAll());
    const seededFlag = await requestToPromise<{ key: string; value: boolean } | undefined>(
      checkTx.objectStore(STORE_META).get('seeded')
    );
    await transactionDone(checkTx);

    if (existingBuckets.length === 0 && !seededFlag?.value) {
      await seedInitialData(db);
    }

    return await readAllBucketsAndItems(db);
  } finally {
    db.close();
  }
}

async function seedInitialData(db: IDBDatabase): Promise<void> {
  const { buckets, items } = buildSeedRecords();
  const tx = db.transaction([STORE_BUCKETS, STORE_ITEMS, STORE_META], 'readwrite');
  const bucketStore = tx.objectStore(STORE_BUCKETS);
  const itemStore = tx.objectStore(STORE_ITEMS);
  const metaStore = tx.objectStore(STORE_META);

  for (const bucket of buckets) {
    bucketStore.put(bucket);
  }
  for (const item of items) {
    itemStore.put(item);
  }
  metaStore.put({ key: 'seeded', value: true });

  await transactionDone(tx);
}

async function readAllBucketsAndItems(db: IDBDatabase): Promise<{ buckets: Bucket[]; items: StorageItem[] }> {
  const tx = db.transaction([STORE_BUCKETS, STORE_ITEMS], 'readonly');
  const buckets = await requestToPromise<Bucket[]>(tx.objectStore(STORE_BUCKETS).getAll());
  const items = await requestToPromise<StorageItem[]>(tx.objectStore(STORE_ITEMS).getAll());
  await transactionDone(tx);

  buckets.sort((a, b) => a.createdAt - b.createdAt);
  return { buckets, items };
}

export async function createBucketInDb(name: string): Promise<Bucket> {
  const db = await openDatabase();
  try {
    const bucket: Bucket = {
      id: generateId('bkt'),
      name: name.trim(),
      createdAt: Date.now(),
    };
    const tx = db.transaction([STORE_BUCKETS, STORE_META], 'readwrite');
    tx.objectStore(STORE_BUCKETS).put(bucket);
    tx.objectStore(STORE_META).put({ key: 'seeded', value: true });
    await transactionDone(tx);
    return bucket;
  } finally {
    db.close();
  }
}

export async function deleteBucketInDb(bucketId: string, allItems: StorageItem[]): Promise<void> {
  const db = await openDatabase();
  try {
    const itemsToDelete = allItems.filter((item) => item.bucketId === bucketId);
    const tx = db.transaction([STORE_BUCKETS, STORE_ITEMS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_BUCKETS).delete(bucketId);

    const itemStore = tx.objectStore(STORE_ITEMS);
    const blobStore = tx.objectStore(STORE_BLOBS);

    for (const item of itemsToDelete) {
      itemStore.delete(item.id);
      if (item.type === 'file') {
        blobStore.delete(item.id);
      }
    }

    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function createFolderInDb(
  bucketId: string,
  parentId: string | null,
  name: string
): Promise<StorageItem> {
  const db = await openDatabase();
  try {
    const folder: StorageItem = {
      id: generateId('fld'),
      bucketId,
      parentId,
      type: 'folder',
      name: name.trim(),
      size: 0,
      mimeType: 'inode/directory',
      extension: '',
      createdAt: Date.now(),
    };
    const tx = db.transaction([STORE_ITEMS], 'readwrite');
    tx.objectStore(STORE_ITEMS).put(folder);
    await transactionDone(tx);
    return folder;
  } finally {
    db.close();
  }
}

export interface FileUploadEntry {
  file: File;
  resolvedName: string;
  extension: string;
}

export async function uploadFilesInDb(
  bucketId: string,
  parentId: string | null,
  entries: FileUploadEntry[]
): Promise<StorageItem[]> {
  const db = await openDatabase();
  try {
    const now = Date.now();
    const createdItems: StorageItem[] = [];
    const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
    const itemStore = tx.objectStore(STORE_ITEMS);
    const blobStore = tx.objectStore(STORE_BLOBS);

    entries.forEach((entry, index) => {
      const id = generateId('fil');
      const item: StorageItem = {
        id,
        bucketId,
        parentId,
        type: 'file',
        name: entry.resolvedName,
        size: entry.file.size,
        mimeType: entry.file.type || 'application/octet-stream',
        extension: entry.extension,
        createdAt: now + index,
      };
      createdItems.push(item);
      itemStore.put(item);
      blobStore.put({ id, blob: entry.file });
    });

    await transactionDone(tx);
    return createdItems;
  } finally {
    db.close();
  }
}

export async function getFileBlobFromDb(itemId: string): Promise<Blob | null> {
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_BLOBS], 'readonly');
    const record = await requestToPromise<{ id: string; blob: Blob } | undefined>(
      tx.objectStore(STORE_BLOBS).get(itemId)
    );
    await transactionDone(tx);
    return record?.blob ?? null;
  } finally {
    db.close();
  }
}

export async function deleteItemInDb(itemId: string, allItems: StorageItem[]): Promise<string[]> {
  const db = await openDatabase();
  try {
    const idsToDelete = getDescendantIds(itemId, allItems);
    const itemMap = new Map(allItems.map((i) => [i.id, i]));
    const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
    const itemStore = tx.objectStore(STORE_ITEMS);
    const blobStore = tx.objectStore(STORE_BLOBS);

    for (const id of idsToDelete) {
      itemStore.delete(id);
      const item = itemMap.get(id);
      if (item?.type === 'file') {
        blobStore.delete(id);
      }
    }

    await transactionDone(tx);
    return idsToDelete;
  } finally {
    db.close();
  }
}

export async function resetDefaultStorageInDb(): Promise<{ buckets: Bucket[]; items: StorageItem[] }> {
  const db = await openDatabase();
  try {
    const clearTx = db.transaction([STORE_BUCKETS, STORE_ITEMS, STORE_BLOBS, STORE_META], 'readwrite');
    clearTx.objectStore(STORE_BUCKETS).clear();
    clearTx.objectStore(STORE_ITEMS).clear();
    clearTx.objectStore(STORE_BLOBS).clear();
    clearTx.objectStore(STORE_META).clear();
    await transactionDone(clearTx);

    await seedInitialData(db);
    return await readAllBucketsAndItems(db);
  } finally {
    db.close();
  }
}

export async function cacheBlobInIdb(itemId: string, blob: Blob): Promise<void> {
  try {
    const db = await openDatabase();
    try {
      const tx = db.transaction([STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_BLOBS).put({ id: itemId, blob });
      await transactionDone(tx);
    } finally {
      db.close();
    }
  } catch {
    // Cache failure should not block cloud upload/download
  }
}

export async function getCachedBlobFromIdb(itemId: string): Promise<Blob | null> {
  try {
    return await getFileBlobFromDb(itemId);
  } catch {
    return null;
  }
}

export async function deleteCachedBlobsInIdb(itemIds: string[]): Promise<void> {
  if (itemIds.length === 0) return;
  try {
    const db = await openDatabase();
    try {
      const tx = db.transaction([STORE_BLOBS], 'readwrite');
      const store = tx.objectStore(STORE_BLOBS);
      for (const id of itemIds) {
        store.delete(id);
      }
      await transactionDone(tx);
    } finally {
      db.close();
    }
  } catch {
    // Non-fatal cache cleanup
  }
}

export async function clearCachedBlobsInIdb(): Promise<void> {
  try {
    const db = await openDatabase();
    try {
      const tx = db.transaction([STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_BLOBS).clear();
      await transactionDone(tx);
    } finally {
      db.close();
    }
  } catch {
    // Non-fatal cache cleanup
  }
}

