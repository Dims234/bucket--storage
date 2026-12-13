import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Dropzone } from './components/Dropzone';
import { FileTable } from './components/FileTable';
import { HeaderBar } from './components/HeaderBar';
import {
  ConfirmModal,
  FilePreviewModal,
  NamePromptModal,
  SignInPromptModal,
} from './components/Modals';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import {
  createCloudBucket,
  createCloudFolder,
  deleteCloudBucket,
  deleteCloudItem,
  fetchCloudFileBlob,
  initializeDefaultBucketsInCloud,
  resetDefaultInCloud,
  subscribeCloudBuckets,
  subscribeCloudItems,
  uploadFilesToCloud,
} from './services/cloudStorage';
import { auth, googleProvider, testConnection } from './services/firebase';
import type { FileUploadEntry } from './services/indexedDb';
import type { Bucket, SearchScope, StorageItem, ToastMessage } from './types/storage';
import {
  ALLOWED_EXTENSIONS,
  MAX_CLOUD_FILE_BYTES,
  buildBreadcrumbs,
  buildCurrentPathString,
  computeBucketStats,
  formatBytes,
  getFileExtension,
  getFolderChildren,
  isAllowedFile,
  resolveUniqueFileName,
  searchStorageItems,
  validateBucketName,
  validateFolderName,
} from './utils/storageLogic';

type ConfirmAction =
  | { type: 'delete-bucket'; bucket: Bucket }
  | { type: 'delete-item'; item: StorageItem }
  | { type: 'reset-default' }
  | null;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [items, setItems] = useState<StorageItem[]>([]);
  const [bucketsLoaded, setBucketsLoaded] = useState(false);
  const [itemsLoaded, setItemsLoaded] = useState(false);

  const [activeBucketId, setActiveBucketId] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('current');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Modals
  const [createBucketOpen, setCreateBucketOpen] = useState(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);

  // File Preview
  const [previewItem, setPreviewItem] = useState<StorageItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const seedAttemptedRef = useRef(false);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Boot check & Auth listener
  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Subscribe to Firestore real-time collections once auth state is ready
  useEffect(() => {
    if (!authReady) return;

    const unsubBuckets = subscribeCloudBuckets(
      (cloudBuckets) => {
        setBuckets(cloudBuckets);
        setBucketsLoaded(true);
        setActiveBucketId((prev) => {
          if (prev && cloudBuckets.some((b) => b.id === prev)) return prev;
          return cloudBuckets[0]?.id ?? null;
        });
      },
      (err) => {
        setBucketsLoaded(true);
        pushToast({
          type: 'error',
          title: 'Gagal memuat daftar bucket cloud',
          description: err.message,
        });
      }
    );

    const unsubItems = subscribeCloudItems(
      (cloudItems) => {
        setItems(cloudItems);
        setItemsLoaded(true);
      },
      (err) => {
        setItemsLoaded(true);
        pushToast({
          type: 'error',
          title: 'Gagal memuat file & folder cloud',
          description: err.message,
        });
      }
    );

    return () => {
      unsubBuckets();
      unsubItems();
    };
  }, [authReady, pushToast]);

  // Guarded one-time seed after verified Google sign-in if cloud is still empty
  useEffect(() => {
    if (!authReady || !bucketsLoaded || !user || seedAttemptedRef.current) return;
    if (buckets.length > 0) {
      seedAttemptedRef.current = true;
      return;
    }
    seedAttemptedRef.current = true;
    void initializeDefaultBucketsInCloud(user.uid).catch((err) => {
      pushToast({
        type: 'error',
        title: 'Gagal menginisialisasi bucket default',
        description: err instanceof Error ? err.message : 'Periksa koneksi Firebase Anda.',
      });
    });
  }, [authReady, bucketsLoaded, buckets.length, user, pushToast]);

  // Clean up object URL when preview closes or changes
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Escape key closes active modal/drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewItem) {
        setPreviewItem(null);
        setPreviewUrl(null);
      } else if (confirmAction) {
        setConfirmAction(null);
      } else if (signInPromptOpen) {
        setSignInPromptOpen(false);
      } else if (createFolderOpen) {
        setCreateFolderOpen(false);
      } else if (createBucketOpen) {
        setCreateBucketOpen(false);
      } else if (mobileSidebarOpen) {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    previewItem,
    confirmAction,
    signInPromptOpen,
    createFolderOpen,
    createBucketOpen,
    mobileSidebarOpen,
  ]);

  const loading = !authReady || !bucketsLoaded || !itemsLoaded;

  const activeBucket = useMemo(
    () => buckets.find((b) => b.id === activeBucketId),
    [buckets, activeBucketId]
  );

  const stats = useMemo(() => computeBucketStats(buckets, items), [buckets, items]);

  const breadcrumbs = useMemo(
    () => buildBreadcrumbs(activeBucket, currentFolderId, items),
    [activeBucket, currentFolderId, items]
  );

  const currentPath = useMemo(() => buildCurrentPathString(breadcrumbs), [breadcrumbs]);

  const currentFolderItems = useMemo(() => {
    if (!activeBucketId) return [];
    return getFolderChildren(activeBucketId, currentFolderId, items);
  }, [activeBucketId, currentFolderId, items]);

  const searchResults = useMemo(
    () => searchStorageItems(searchQuery, searchScope, activeBucketId, items, buckets),
    [searchQuery, searchScope, activeBucketId, items, buckets]
  );

  const handleSignIn = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      pushToast({
        type: 'success',
        title: 'Berhasil masuk',
        description: `Terhubung sebagai ${result.user.email ?? 'Pengguna Google'}.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal masuk dengan Google',
        description: err instanceof Error ? err.message : 'Popup login dibatalkan atau diblokir.',
      });
    }
  }, [pushToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      pushToast({
        type: 'info',
        title: 'Keluar dari akun',
        description: 'Mode baca cloud tetap aktif.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal keluar',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat logout.',
      });
    }
  }, [pushToast]);

  const requireSignedIn = useCallback((): User | null => {
    if (!user) {
      setSignInPromptOpen(true);
      return null;
    }
    return user;
  }, [user]);

  const handleSelectBucket = (bucketId: string) => {
    setActiveBucketId(bucketId);
    setCurrentFolderId(null);
    setSearchQuery('');
  };

  const handleNavigateBreadcrumb = (folderId: string | null) => {
    setCurrentFolderId(folderId);
    setSearchQuery('');
  };

  const handleOpenFolder = (folderId: string) => {
    setCurrentFolderId(folderId);
    setSearchQuery('');
  };

  const handleNavigateSearchResult = (item: StorageItem) => {
    setActiveBucketId(item.bucketId);
    setCurrentFolderId(item.type === 'folder' ? item.id : item.parentId);
    setSearchQuery('');
  };

  const handleCreateBucket = async (name: string) => {
    const currentUser = requireSignedIn();
    if (!currentUser) return;
    const newId = await createCloudBucket(name, currentUser.uid);
    setActiveBucketId(newId);
    setCurrentFolderId(null);
    setSearchQuery('');
    pushToast({
      type: 'success',
      title: 'Bucket dibuat di cloud',
      description: `Bucket "${name}" kini tersinkron ke semua perangkat.`,
    });
  };

  const handleCreateFolder = async (name: string) => {
    const currentUser = requireSignedIn();
    if (!currentUser || !activeBucketId) return;
    await createCloudFolder(activeBucketId, currentFolderId, name, currentUser.uid);
    pushToast({
      type: 'success',
      title: 'Folder dibuat di cloud',
      description: `Folder "${name}" berhasil ditambahkan dan tersinkron.`,
    });
  };

  const handleFilesUpload = async (fileList: FileList | File[]) => {
    const currentUser = requireSignedIn();
    if (!currentUser) return;

    if (!activeBucketId) {
      pushToast({
        type: 'error',
        title: 'Pilih bucket terlebih dahulu',
        description: 'Buat atau pilih bucket sebelum mengunggah file.',
      });
      return;
    }

    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const existingSiblingNames = items
      .filter((i) => i.bucketId === activeBucketId && i.parentId === currentFolderId)
      .map((i) => i.name);

    const validEntries: FileUploadEntry[] = [];
    const rejectedFormat: string[] = [];
    const rejectedSize: string[] = [];

    for (const file of incoming) {
      if (!isAllowedFile(file.name)) {
        rejectedFormat.push(file.name);
        continue;
      }
      if (file.size > MAX_CLOUD_FILE_BYTES) {
        rejectedSize.push(`${file.name} (${formatBytes(file.size)})`);
        continue;
      }
      const resolvedName = resolveUniqueFileName(file.name, existingSiblingNames);
      existingSiblingNames.push(resolvedName);
      validEntries.push({
        file,
        resolvedName,
        extension: getFileExtension(file.name),
      });
    }

    if (rejectedFormat.length > 0) {
      pushToast({
        type: 'error',
        title: 'Format file tidak didukung',
        description: `File ditolak (${rejectedFormat.join(', ')}). Format yang diizinkan: ${ALLOWED_EXTENSIONS.join(', ')}.`,
      });
    }

    if (rejectedSize.length > 0) {
      pushToast({
        type: 'error',
        title: 'Ukuran file melebihi batas cloud',
        description: `Maksimal 5 MB per file (${rejectedSize.join(', ')}).`,
      });
    }

    if (validEntries.length === 0) return;

    try {
      await uploadFilesToCloud(activeBucketId, currentFolderId, validEntries, currentUser.uid);
      pushToast({
        type: 'success',
        title: `${validEntries.length} file berhasil diunggah ke cloud`,
        description: `Disimpan ke ${currentPath || activeBucket?.name}/`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal mengunggah file ke cloud',
        description:
          err instanceof Error
            ? err.message
            : 'Pastikan Anda pemilik bucket ini atau masuk dengan akun admin.',
      });
    }
  };

  const handlePreviewFile = async (item: StorageItem) => {
    setPreviewItem(item);
    setPreviewLoading(true);
    setPreviewUrl(null);
    try {
      const blob = await fetchCloudFileBlob(item);
      if (blob) {
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      }
    } catch {
      pushToast({
        type: 'error',
        title: 'Gagal memuat preview',
        description: `Tidak dapat membaca file "${item.name}" dari cloud.`,
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadFile = async (item: StorageItem) => {
    try {
      const blob = await fetchCloudFileBlob(item);
      if (!blob) {
        pushToast({
          type: 'error',
          title: 'File tidak ditemukan',
          description: `Data untuk "${item.name}" tidak tersedia di cloud.`,
        });
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      pushToast({
        type: 'error',
        title: 'Gagal mengunduh file',
        description: `Terjadi kesalahan saat mengunduh "${item.name}".`,
      });
    }
  };

  const handleInitializeDefaultBuckets = async () => {
    const currentUser = requireSignedIn();
    if (!currentUser) return;
    try {
      const seeded = await initializeDefaultBucketsInCloud(currentUser.uid);
      pushToast({
        type: seeded ? 'success' : 'info',
        title: seeded ? '5 bucket default dibuat' : 'Bucket sudah tersedia',
        description: seeded
          ? 'Struktur awal universitas telah disimpan ke cloud.'
          : 'Data cloud sudah diinisialisasi sebelumnya.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal memuat bucket default',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  };

  const handleExecuteConfirm = async () => {
    if (!confirmAction) return;
    const currentUser = requireSignedIn();
    if (!currentUser) return;

    try {
      if (confirmAction.type === 'delete-bucket') {
        const target = confirmAction.bucket;
        await deleteCloudBucket(target.id, items);
        if (activeBucketId === target.id) {
          const nextBucket = buckets.find((b) => b.id !== target.id);
          setActiveBucketId(nextBucket?.id ?? null);
          setCurrentFolderId(null);
        }
        pushToast({
          type: 'info',
          title: 'Bucket dihapus',
          description: `Bucket "${target.name}" beserta seluruh isinya telah dihapus dari cloud.`,
        });
        return;
      }

      if (confirmAction.type === 'delete-item') {
        const target = confirmAction.item;
        const deletedIds = await deleteCloudItem(target.id, items);
        if (currentFolderId && deletedIds.includes(currentFolderId)) {
          setCurrentFolderId(target.parentId);
        }
        pushToast({
          type: 'info',
          title: target.type === 'folder' ? 'Folder dihapus' : 'File dihapus',
          description: `"${target.name}" telah dihapus dari cloud.`,
        });
        return;
      }

      if (confirmAction.type === 'reset-default') {
        await resetDefaultInCloud(buckets, items, currentUser.uid);
        setCurrentFolderId(null);
        setSearchQuery('');
        pushToast({
          type: 'success',
          title: 'Data dikembalikan ke default',
          description: '5 bucket universitas dan struktur folder awal telah dipulihkan di cloud.',
        });
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Aksi ditolak atau gagal',
        description:
          err instanceof Error
            ? err.message
            : 'Pastikan Anda adalah pemilik item atau admin.',
      });
    }
  };

  const existingSiblingFolderNames = useMemo(() => {
    if (!activeBucketId) return [];
    return items
      .filter((i) => i.bucketId === activeBucketId && i.parentId === currentFolderId)
      .map((i) => i.name);
  }, [items, activeBucketId, currentFolderId]);

  const confirmModalCopy = useMemo(() => {
    if (!confirmAction) return null;
    if (confirmAction.type === 'delete-bucket') {
      const itemCount = stats.itemCounts[confirmAction.bucket.id] ?? 0;
      return {
        title: `Hapus bucket "${confirmAction.bucket.name}"?`,
        description:
          itemCount > 0
            ? `Bucket ini berisi ${itemCount} item (folder/file). Seluruh isi bucket akan dihapus permanen dari cloud.`
            : 'Bucket kosong ini akan dihapus permanen dari cloud.',
        confirmLabel: 'Ya, Hapus Bucket',
        danger: true,
      };
    }
    if (confirmAction.type === 'delete-item') {
      const isFolder = confirmAction.item.type === 'folder';
      return {
        title: `Hapus ${isFolder ? 'folder' : 'file'} "${confirmAction.item.name}"?`,
        description: isFolder
          ? 'Seluruh sub-folder dan file di dalam folder ini juga akan ikut dihapus permanen dari cloud.'
          : 'File ini akan dihapus permanen dari penyimpanan cloud.',
        confirmLabel: isFolder ? 'Ya, Hapus Folder' : 'Ya, Hapus File',
        danger: true,
      };
    }
    return {
      title: 'Kembalikan ke Struktur Default?',
      description:
        'Semua bucket, folder, dan file di cloud akan dihapus dan digantikan oleh 5 bucket awal institusi universitas.',
      confirmLabel: 'Reset Default',
      danger: true,
    };
  }, [confirmAction, stats.itemCounts]);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900 overflow-x-hidden">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ALLOWED_EXTENSIONS.join(',')}
        className="hidden"
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files) {
            void handleFilesUpload(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <Sidebar
        buckets={buckets}
        activeBucketId={activeBucketId}
        stats={stats}
        user={user}
        authReady={authReady}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectBucket={handleSelectBucket}
        onOpenCreateBucket={() => {
          if (requireSignedIn()) setCreateBucketOpen(true);
        }}
        onRequestResetDefault={() => {
          if (requireSignedIn()) setConfirmAction({ type: 'reset-default' });
        }}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <HeaderBar
          activeBucket={activeBucket}
          breadcrumbs={breadcrumbs}
          searchQuery={searchQuery}
          searchScope={searchScope}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onNavigateBreadcrumb={handleNavigateBreadcrumb}
          onSearchChange={setSearchQuery}
          onSearchScopeChange={setSearchScope}
          onOpenNewFolder={() => {
            if (requireSignedIn()) setCreateFolderOpen(true);
          }}
          onTriggerUpload={() => {
            if (requireSignedIn()) fileInputRef.current?.click();
          }}
          onRequestDeleteBucket={() => {
            if (activeBucket && requireSignedIn()) {
              setConfirmAction({ type: 'delete-bucket', bucket: activeBucket });
            }
          }}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1400px] w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="h-20 rounded-xl border border-slate-200 bg-white animate-pulse" />
              <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
            </div>
          ) : (
            <>
              <Dropzone
                currentPath={currentPath}
                disabled={!activeBucket}
                onFilesDropped={(files) => {
                  if (requireSignedIn()) {
                    void handleFilesUpload(files);
                  }
                }}
                onClickUpload={() => {
                  if (requireSignedIn()) fileInputRef.current?.click();
                }}
              />

              <FileTable
                hasBucket={Boolean(activeBucket)}
                isSignedIn={Boolean(user)}
                items={currentFolderItems}
                searchQuery={searchQuery}
                searchScope={searchScope}
                searchResults={searchResults}
                onOpenFolder={handleOpenFolder}
                onNavigateSearchResult={handleNavigateSearchResult}
                onPreviewFile={handlePreviewFile}
                onDownloadFile={handleDownloadFile}
                onRequestDeleteItem={(item) => {
                  if (requireSignedIn()) {
                    setConfirmAction({ type: 'delete-item', item });
                  }
                }}
                onCreateFirstBucket={() => {
                  if (requireSignedIn()) setCreateBucketOpen(true);
                }}
                onInitializeDefaultBuckets={handleInitializeDefaultBuckets}
                onSignIn={handleSignIn}
              />
            </>
          )}
        </main>
      </div>

      <NamePromptModal
        open={createBucketOpen}
        title="Buat Bucket Baru"
        label="Nama Bucket"
        placeholder="contoh: bucket-penelitian"
        helperText="Gunakan huruf kecil (a-z), angka (0-9), dan tanda hubung (-), minimal 3 karakter."
        submitLabel="Buat Bucket"
        validate={(name) => validateBucketName(name, buckets.map((b) => b.name)).error}
        onClose={() => setCreateBucketOpen(false)}
        onSubmit={handleCreateBucket}
      />

      <NamePromptModal
        open={createFolderOpen}
        title="Buat Folder Baru"
        label="Nama Folder"
        placeholder="contoh: Semester_Ganjil_2026"
        helperText={`Folder akan dibuat di dalam ${currentPath || activeBucket?.name || 'bucket'}/`}
        submitLabel="Buat Folder"
        validate={(name) => validateFolderName(name, existingSiblingFolderNames).error}
        onClose={() => setCreateFolderOpen(false)}
        onSubmit={handleCreateFolder}
      />

      <ConfirmModal
        open={Boolean(confirmAction && confirmModalCopy)}
        title={confirmModalCopy?.title ?? ''}
        description={confirmModalCopy?.description ?? ''}
        confirmLabel={confirmModalCopy?.confirmLabel ?? 'Konfirmasi'}
        danger={confirmModalCopy?.danger ?? true}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleExecuteConfirm}
      />

      <FilePreviewModal
        item={previewItem}
        blobUrl={previewUrl}
        loading={previewLoading}
        onClose={() => {
          setPreviewItem(null);
          setPreviewUrl(null);
        }}
        onDownload={handleDownloadFile}
      />

      <SignInPromptModal
        open={signInPromptOpen}
        onClose={() => setSignInPromptOpen(false)}
        onSignIn={handleSignIn}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
