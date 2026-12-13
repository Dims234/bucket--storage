import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEED_BUCKETS,
  buildBreadcrumbs,
  buildCurrentPathString,
  computeBucketStats,
  formatBytes,
  getDescendantIds,
  getFolderChildren,
  getItemFullPath,
  isAllowedFile,
  reassembleBase64ChunksToBytes,
  resolveUniqueFileName,
  searchStorageItems,
  splitBytesToBase64Chunks,
  validateBucketName,
  validateFolderName,
} from './storageLogic';
import type { Bucket, StorageItem } from '../types/storage';

test('SEED_BUCKETS defines the 5 university buckets and expected folders', () => {
  assert.equal(SEED_BUCKETS.length, 5);
  assert.deepEqual(
    SEED_BUCKETS.map((b) => b.name),
    ['bucket-akademik', 'bucket-dosen', 'bucket-materi', 'bucket-administrasi', 'bucket-arsip']
  );
  assert.deepEqual(SEED_BUCKETS[0].folders, [
    'Data_Mahasiswa',
    'Data_Nilai',
    'Kartu_Rencana_Studi',
    'Transkrip_Nilai',
  ]);
});

test('validateBucketName enforces lowercase, numbers, hyphens, length, and uniqueness', () => {
  assert.equal(validateBucketName('bucket-penelitian', ['bucket-akademik']).valid, true);
  assert.equal(validateBucketName('ab', []).valid, false);
  assert.equal(validateBucketName('Bucket-Upper', []).valid, false);
  assert.equal(validateBucketName('bucket space', []).valid, false);
  assert.equal(validateBucketName('-leading', []).valid, false);
  assert.equal(validateBucketName('trailing-', []).valid, false);
  assert.equal(validateBucketName('double--dash', []).valid, false);
  assert.equal(validateBucketName('bucket-akademik', ['bucket-akademik']).valid, false);
});

test('validateFolderName enforces non-empty, valid characters, and sibling uniqueness', () => {
  assert.equal(validateFolderName('Semester_Ganjil', ['Data_Nilai']).valid, true);
  assert.equal(validateFolderName('   ', []).valid, false);
  assert.equal(validateFolderName('invalid/slash', []).valid, false);
  assert.equal(validateFolderName('data_nilai', ['Data_Nilai']).valid, false);
});

test('isAllowedFile allows only PDF, DOCX, XLSX, JPG, JPEG, PNG', () => {
  assert.equal(isAllowedFile('Transkrip.PDF'), true);
  assert.equal(isAllowedFile('Silabus.docx'), true);
  assert.equal(isAllowedFile('Nilai.xlsx'), true);
  assert.equal(isAllowedFile('KTM.jpg'), true);
  assert.equal(isAllowedFile('Foto.jpeg'), true);
  assert.equal(isAllowedFile('Logo.png'), true);
  assert.equal(isAllowedFile('malware.exe'), false);
  assert.equal(isAllowedFile('notes.txt'), false);
  assert.equal(isAllowedFile('noext'), false);
});

test('resolveUniqueFileName appends counter on duplicate file names', () => {
  assert.equal(resolveUniqueFileName('KRS.pdf', ['Nilai.xlsx']), 'KRS.pdf');
  assert.equal(resolveUniqueFileName('KRS.pdf', ['KRS.pdf']), 'KRS (1).pdf');
  assert.equal(resolveUniqueFileName('KRS.pdf', ['krs.pdf', 'KRS (1).pdf']), 'KRS (2).pdf');
});

test('formatBytes formats B, KB, MB, and GB accurately', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(25 * 1024), '25 KB');
  assert.equal(formatBytes(2.4 * 1024 * 1024), '2.40 MB');
  assert.equal(formatBytes(15 * 1024 * 1024), '15.0 MB');
});

test('breadcrumbs, paths, descendants, search, and stats work across nested folders', () => {
  const buckets: Bucket[] = [
    { id: 'b1', name: 'bucket-akademik', createdAt: 1000 },
    { id: 'b2', name: 'bucket-dosen', createdAt: 1001 },
  ];
  const items: StorageItem[] = [
    {
      id: 'f1',
      bucketId: 'b1',
      parentId: null,
      type: 'folder',
      name: 'Data_Mahasiswa',
      size: 0,
      mimeType: '',
      extension: '',
      createdAt: 1000,
    },
    {
      id: 'f2',
      bucketId: 'b1',
      parentId: 'f1',
      type: 'folder',
      name: 'Angkatan_2025',
      size: 0,
      mimeType: '',
      extension: '',
      createdAt: 1001,
    },
    {
      id: 'file1',
      bucketId: 'b1',
      parentId: 'f2',
      type: 'file',
      name: 'Daftar_Mahasiswa.xlsx',
      size: 2048,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extension: '.xlsx',
      createdAt: 1002,
    },
    {
      id: 'f3',
      bucketId: 'b2',
      parentId: null,
      type: 'folder',
      name: 'RPS',
      size: 0,
      mimeType: '',
      extension: '',
      createdAt: 1003,
    },
  ];

  const crumbs = buildBreadcrumbs(buckets[0], 'f2', items);
  assert.deepEqual(crumbs, [
    { id: null, label: 'bucket-akademik' },
    { id: 'f1', label: 'Data_Mahasiswa' },
    { id: 'f2', label: 'Angkatan_2025' },
  ]);
  assert.equal(buildCurrentPathString(crumbs), 'bucket-akademik/Data_Mahasiswa/Angkatan_2025');

  const bucketMap = new Map(buckets.map((b) => [b.id, b]));
  const itemMap = new Map(items.map((i) => [i.id, i]));
  assert.equal(
    getItemFullPath(items[2], bucketMap, itemMap),
    'bucket-akademik/Data_Mahasiswa/Angkatan_2025/Daftar_Mahasiswa.xlsx'
  );

  assert.deepEqual(getDescendantIds('f1', items).sort(), ['f1', 'f2', 'file1'].sort());
  assert.equal(getFolderChildren('b1', 'f1', items).length, 1);

  const searchCurrent = searchStorageItems('mahasiswa', 'current', 'b2', items, buckets);
  assert.equal(searchCurrent.length, 0);

  const searchAll = searchStorageItems('mahasiswa', 'all', 'b2', items, buckets);
  assert.equal(searchAll.length, 2);
  assert.equal(searchAll[0].fullPath, 'bucket-akademik/Data_Mahasiswa');

  const stats = computeBucketStats(buckets, items);
  assert.equal(stats.bucketCount, 2);
  assert.equal(stats.totalBytes, 2048);
  assert.equal(stats.itemCounts['b1'], 3);
  assert.equal(stats.itemCounts['b2'], 1);
});

test('splitBytesToBase64Chunks and reassembleBase64ChunksToBytes round-trip binary payloads cleanly', () => {
  const original = new Uint8Array(1000);
  for (let i = 0; i < original.length; i += 1) {
    original[i] = (i * 31 + 7) % 256;
  }

  const chunks = splitBytesToBase64Chunks(original, 256);
  assert.equal(chunks.length, 4);

  const reassembled = reassembleBase64ChunksToBytes(chunks);
  assert.deepEqual(reassembled, original);
});
