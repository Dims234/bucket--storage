import type {
  BreadcrumbSegment,
  Bucket,
  BucketStats,
  SearchResultItem,
  SearchScope,
  SeedBucketDefinition,
  StorageItem,
} from '../types/storage';

export const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.jpg', '.jpeg', '.png'] as const;

export const SEED_BUCKETS: SeedBucketDefinition[] = [
  {
    name: 'bucket-akademik',
    folders: ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai'],
  },
  {
    name: 'bucket-dosen',
    folders: ['Data_Dosen', 'RPS', 'Materi_Pengajaran'],
  },
  {
    name: 'bucket-materi',
    folders: ['Modul_Kuliah', 'Slide_Presentasi'],
  },
  {
    name: 'bucket-administrasi',
    folders: ['Surat_Masuk', 'Surat_Keluar', 'SK_Rektor'],
  },
  {
    name: 'bucket-arsip',
    folders: ['Arsip_2025', 'Arsip_2026'],
  },
];

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates S3-style bucket name:
 * - 3 to 63 characters
 * - lowercase letters, digits, hyphens only
 * - must start and end with alphanumeric character
 * - no consecutive hyphens
 * - unique among existing buckets
 */
export function validateBucketName(rawName: string, existingBucketNames: string[]): ValidationResult {
  const name = rawName.trim();
  if (!name) {
    return { valid: false, error: 'Nama bucket tidak boleh kosong.' };
  }
  if (name.length < 3 || name.length > 63) {
    return { valid: false, error: 'Nama bucket harus terdiri dari 3 hingga 63 karakter.' };
  }
  if (!/^[a-z0-9-]+$/.test(name)) {
    return {
      valid: false,
      error: 'Gunakan hanya huruf kecil (a-z), angka (0-9), dan tanda hubung (-).',
    };
  }
  if (!/^[a-z0-9].*[a-z0-9]$/.test(name)) {
    return {
      valid: false,
      error: 'Nama bucket harus diawali dan diakhiri huruf kecil atau angka.',
    };
  }
  if (name.includes('--')) {
    return { valid: false, error: 'Nama bucket tidak boleh mengandung tanda hubung ganda (--).' };
  }
  const lowerExisting = existingBucketNames.map((n) => n.toLowerCase());
  if (lowerExisting.includes(name.toLowerCase())) {
    return { valid: false, error: `Bucket "${name}" sudah ada.` };
  }
  return { valid: true };
}

export function validateFolderName(rawName: string, existingSiblingNames: string[]): ValidationResult {
  const name = rawName.trim();
  if (!name) {
    return { valid: false, error: 'Nama folder tidak boleh kosong.' };
  }
  if (name.length > 100) {
    return { valid: false, error: 'Nama folder maksimal 100 karakter.' };
  }
  if (/[/\\<>:"|?*]/.test(name)) {
    return { valid: false, error: 'Nama folder tidak boleh mengandung karakter / \\ < > : " | ? *.' };
  }
  if (name === '.' || name === '..') {
    return { valid: false, error: 'Nama folder tidak valid.' };
  }
  const exists = existingSiblingNames.some((sibling) => sibling.toLowerCase() === name.toLowerCase());
  if (exists) {
    return { valid: false, error: `Folder "${name}" sudah ada di lokasi ini.` };
  }
  return { valid: true };
}

export function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) return '';
  return filename.slice(lastDot).toLowerCase();
}

export function isAllowedFile(filename: string): boolean {
  const ext = getFileExtension(filename);
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext);
}

export function resolveUniqueFileName(desiredName: string, existingSiblingNames: string[]): string {
  const existingLower = new Set(existingSiblingNames.map((n) => n.toLowerCase()));
  if (!existingLower.has(desiredName.toLowerCase())) {
    return desiredName;
  }

  const ext = getFileExtension(desiredName);
  const base = ext ? desiredName.slice(0, -ext.length) : desiredName;

  let counter = 1;
  while (counter < 10000) {
    const candidate = `${base} (${counter})${ext}`;
    if (!existingLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
  return `${base}-${Date.now()}${ext}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
  }
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatDate(timestamp: number): string {
  const d = new Date(timestamp);
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const month = months[d.getMonth()] ?? 'Jan';
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${mins}`;
}

export function buildBreadcrumbs(
  bucket: Bucket | undefined,
  currentFolderId: string | null,
  items: StorageItem[]
): BreadcrumbSegment[] {
  if (!bucket) return [];
  const segments: BreadcrumbSegment[] = [{ id: null, label: bucket.name }];
  if (!currentFolderId) return segments;

  const itemMap = new Map(items.map((item) => [item.id, item]));
  const trail: BreadcrumbSegment[] = [];
  let cursorId: string | null = currentFolderId;
  const visited = new Set<string>();

  while (cursorId) {
    if (visited.has(cursorId)) break;
    visited.add(cursorId);
    const folder = itemMap.get(cursorId);
    if (!folder || folder.bucketId !== bucket.id) break;
    trail.unshift({ id: folder.id, label: folder.name });
    cursorId = folder.parentId;
  }

  return [...segments, ...trail];
}

export function buildCurrentPathString(breadcrumbs: BreadcrumbSegment[]): string {
  if (breadcrumbs.length === 0) return '';
  return breadcrumbs.map((b) => b.label).join('/');
}

export function getItemFullPath(
  item: StorageItem,
  bucketMap: Map<string, Bucket>,
  itemMap: Map<string, StorageItem>
): string {
  const bucket = bucketMap.get(item.bucketId);
  const parts: string[] = [item.name];
  let cursorId = item.parentId;
  const visited = new Set<string>();

  while (cursorId) {
    if (visited.has(cursorId)) break;
    visited.add(cursorId);
    const parent = itemMap.get(cursorId);
    if (!parent) break;
    parts.unshift(parent.name);
    cursorId = parent.parentId;
  }

  if (bucket) {
    parts.unshift(bucket.name);
  }

  return parts.join('/');
}

export function getDescendantIds(rootId: string, items: StorageItem[]): string[] {
  const childrenByParent = new Map<string, StorageItem[]>();
  for (const item of items) {
    if (item.parentId) {
      const list = childrenByParent.get(item.parentId) ?? [];
      list.push(item);
      childrenByParent.set(item.parentId, list);
    }
  }

  const collected: string[] = [rootId];
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenByParent.get(current) ?? [];
    for (const child of children) {
      collected.push(child.id);
      if (child.type === 'folder') {
        queue.push(child.id);
      }
    }
  }
  return collected;
}

export function getFolderChildren(
  bucketId: string,
  parentId: string | null,
  items: StorageItem[]
): StorageItem[] {
  return items
    .filter((item) => item.bucketId === bucketId && item.parentId === parentId)
    .sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'folder' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
    });
}

export function searchStorageItems(
  rawQuery: string,
  scope: SearchScope,
  currentBucketId: string | null,
  items: StorageItem[],
  buckets: Bucket[]
): SearchResultItem[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const bucketMap = new Map(buckets.map((b) => [b.id, b]));
  const itemMap = new Map(items.map((i) => [i.id, i]));

  const filtered = items.filter((item) => {
    if (scope === 'current' && currentBucketId && item.bucketId !== currentBucketId) {
      return false;
    }
    return item.name.toLowerCase().includes(query);
  });

  return filtered
    .map((item) => {
      const bucket = bucketMap.get(item.bucketId);
      return {
        item,
        bucketName: bucket?.name ?? 'unknown',
        fullPath: getItemFullPath(item, bucketMap, itemMap),
      };
    })
    .sort((a, b) => {
      if (a.item.type !== b.item.type) {
        return a.item.type === 'folder' ? -1 : 1;
      }
      return a.fullPath.localeCompare(b.fullPath, 'id', { sensitivity: 'base' });
    });
}

export function computeBucketStats(buckets: Bucket[], items: StorageItem[]): BucketStats {
  const itemCounts: Record<string, number> = {};
  for (const b of buckets) {
    itemCounts[b.id] = 0;
  }

  let totalBytes = 0;
  for (const item of items) {
    if (item.bucketId in itemCounts) {
      itemCounts[item.bucketId] += 1;
    }
    if (item.type === 'file') {
      totalBytes += item.size;
    }
  }

  return {
    itemCounts,
    totalBytes,
    bucketCount: buckets.length,
  };
}

export const MAX_CLOUD_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const CHUNK_BYTE_SIZE = 240 * 1024; // 240 KB raw bytes (~320 KB base64)

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const sliceSize = 0x8000;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const slice = bytes.subarray(i, i + sliceSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function splitBytesToBase64Chunks(
  bytes: Uint8Array,
  chunkSize: number = CHUNK_BYTE_SIZE
): string[] {
  if (bytes.length === 0) {
    return [''];
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.subarray(offset, offset + chunkSize);
    chunks.push(bytesToBase64(slice));
  }
  return chunks;
}

export function reassembleBase64ChunksToBytes(chunks: string[]): Uint8Array {
  const decodedParts = chunks.map((chunk) => (chunk ? base64ToBytes(chunk) : new Uint8Array(0)));
  const totalLength = decodedParts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of decodedParts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

