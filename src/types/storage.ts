export type ItemType = 'folder' | 'file';

export interface Bucket {
  id: string;
  name: string;
  createdAt: number;
  ownerId?: string;
}

export interface StorageItem {
  id: string;
  bucketId: string;
  parentId: string | null;
  type: ItemType;
  name: string;
  size: number;
  mimeType: string;
  extension: string;
  createdAt: number;
  chunkCount?: number;
  ownerId?: string;
}

export type SearchScope = 'current' | 'all';

export interface BreadcrumbSegment {
  id: string | null; // null represents the bucket root
  label: string;
}

export interface SearchResultItem {
  item: StorageItem;
  bucketName: string;
  fullPath: string;
}

export interface BucketStats {
  itemCounts: Record<string, number>;
  totalBytes: number;
  bucketCount: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface SeedBucketDefinition {
  name: string;
  folders: string[];
}
