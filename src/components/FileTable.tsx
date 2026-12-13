import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  SearchX,
  Trash2,
} from 'lucide-react';
import type { SearchResultItem, SearchScope, StorageItem } from '../types/storage';
import { formatBytes, formatDate } from '../utils/storageLogic';

interface FileTableProps {
  hasBucket: boolean;
  isSignedIn: boolean;
  items: StorageItem[];
  searchQuery: string;
  searchScope: SearchScope;
  searchResults: SearchResultItem[];
  onOpenFolder: (folderId: string) => void;
  onNavigateSearchResult: (item: StorageItem) => void;
  onPreviewFile: (item: StorageItem) => void;
  onDownloadFile: (item: StorageItem) => void;
  onRequestDeleteItem: (item: StorageItem) => void;
  onCreateFirstBucket: () => void;
  onInitializeDefaultBuckets: () => void;
  onSignIn: () => void;
}

function getItemIcon(item: StorageItem) {
  if (item.type === 'folder') {
    return <Folder className="h-5 w-5 text-[#0F766E] shrink-0" aria-hidden="true" />;
  }
  const ext = item.extension.toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg' || ext === '.png') {
    return <ImageIcon className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />;
  }
  if (ext === '.xlsx') {
    return <FileSpreadsheet className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />;
  }
  if (ext === '.pdf') {
    return <FileText className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />;
  }
  return <FileText className="h-5 w-5 text-sky-600 shrink-0" aria-hidden="true" />;
}

export function FileTable({
  hasBucket,
  isSignedIn,
  items,
  searchQuery,
  searchScope,
  searchResults,
  onOpenFolder,
  onNavigateSearchResult,
  onPreviewFile,
  onDownloadFile,
  onRequestDeleteItem,
  onCreateFirstBucket,
  onInitializeDefaultBuckets,
  onSignIn,
}: FileTableProps) {
  const isSearching = searchQuery.trim().length > 0;

  if (!hasBucket && !(isSearching && searchScope === 'all')) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <FolderOpen className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-700">
          {isSignedIn
            ? 'Belum ada bucket di penyimpanan cloud.'
            : 'Belum ada bucket di cloud. Masuk dengan akun Google untuk memuat 5 bucket default universitas.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={onInitializeDefaultBuckets}
                className="inline-flex items-center rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                Muat 5 Bucket Default
              </button>
              <button
                type="button"
                onClick={onCreateFirstBucket}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Buat bucket pertama
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
            >
              Masuk dengan Google
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isSearching) {
    if (searchResults.length === 0) {
      return (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <SearchX className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-700">
            Tidak ada file atau folder yang cocok dengan &ldquo;{searchQuery.trim()}&rdquo;
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Coba kata kunci lain atau ubah cakupan pencarian ke{' '}
            {searchScope === 'current' ? 'Semua Bucket' : 'Bucket ini'}.
          </p>
        </div>
      );
    }

    return (
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 flex items-center justify-between text-xs text-slate-600">
          <span>
            Hasil pencarian untuk <strong className="text-slate-900">&ldquo;{searchQuery.trim()}&rdquo;</strong>{' '}
            ({searchScope === 'all' ? 'Semua Bucket' : 'Bucket saat ini'})
          </span>
          <span className="tabular-nums font-medium">{searchResults.length} ditemukan</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-white">
                <th className="py-3 pl-3.5 sm:pl-5 pr-2 sm:pr-3">Nama &amp; Lokasi Path</th>
                <th className="py-3 px-2 sm:px-3 sm:w-28 text-right">Ukuran</th>
                <th className="py-3 px-3 w-44 hidden md:table-cell">Tanggal Unggah</th>
                <th className="py-3 pl-2 sm:pl-3 pr-3.5 sm:pr-5 sm:w-44 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {searchResults.map(({ item, fullPath }) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 pl-3.5 sm:pl-5 pr-2 sm:pr-3 max-w-[170px] sm:max-w-none">
                    <div className="flex items-start gap-2.5 sm:gap-3">
                      <div className="mt-0.5">{getItemIcon(item)}</div>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            item.type === 'folder'
                              ? onNavigateSearchResult(item)
                              : onPreviewFile(item)
                          }
                          className="font-medium text-slate-900 hover:text-[#0F766E] hover:underline text-left break-all cursor-pointer"
                        >
                          {item.name}
                        </button>
                        <div className="mt-0.5 flex items-center flex-wrap gap-1.5 text-xs text-slate-500 font-mono break-all">
                          <span>{fullPath}</span>
                          {item.type === 'folder' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onNavigateSearchResult(item)}
                                className="font-sans text-[#0F766E] hover:underline font-medium cursor-pointer"
                              >
                                Buka folder
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2 sm:px-3 text-right text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {item.type === 'folder' ? '—' : formatBytes(item.size)}
                  </td>
                  <td className="py-3 px-3 text-xs tabular-nums text-slate-500 whitespace-nowrap hidden md:table-cell">
                    {formatDate(item.createdAt)}
                  </td>
                  <td className="py-3 pl-2 sm:pl-3 pr-3.5 sm:pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1 sm:gap-1.5">
                      {item.type === 'folder' ? (
                        <button
                          type="button"
                          onClick={() => onNavigateSearchResult(item)}
                          aria-label={`Buka folder ${item.name}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <FolderOpen className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                          <span>Buka</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onPreviewFile(item)}
                            aria-label={`Preview ${item.name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                            <span className="hidden sm:inline">Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadFile(item)}
                            aria-label={`Unduh ${item.name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                            <span className="hidden sm:inline">Unduh</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onRequestDeleteItem(item)}
                        aria-label={`Hapus ${item.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        data-testid="empty-folder-state"
        className="rounded-xl border border-slate-200 bg-white px-6 py-20 text-center"
      >
        <p className="text-sm text-slate-500">
          Folder ini kosong. Unggah file atau buat folder baru.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/70">
              <th className="py-3 pl-3.5 sm:pl-5 pr-2 sm:pr-3">Nama</th>
              <th className="py-3 px-2 sm:px-3 sm:w-28 text-right">Ukuran</th>
              <th className="py-3 px-3 w-44 hidden md:table-cell">Tanggal Unggah</th>
              <th className="py-3 pl-2 sm:pl-3 pr-3.5 sm:pr-5 sm:w-48 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="py-3 pl-3.5 sm:pl-5 pr-2 sm:pr-3 max-w-[165px] sm:max-w-none">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    {getItemIcon(item)}
                    <button
                      type="button"
                      onClick={() =>
                        item.type === 'folder' ? onOpenFolder(item.id) : onPreviewFile(item)
                      }
                      className="font-medium text-slate-900 hover:text-[#0F766E] hover:underline text-left truncate cursor-pointer"
                    >
                      {item.name}
                    </button>
                  </div>
                </td>
                <td className="py-3 px-2 sm:px-3 text-right text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                  {item.type === 'folder' ? '—' : formatBytes(item.size)}
                </td>
                <td className="py-3 px-3 text-xs tabular-nums text-slate-500 whitespace-nowrap hidden md:table-cell">
                  {formatDate(item.createdAt)}
                </td>
                <td className="py-3 pl-2 sm:pl-3 pr-3.5 sm:pr-5 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1 sm:gap-1.5">
                    {item.type === 'folder' ? (
                      <button
                        type="button"
                        onClick={() => onOpenFolder(item.id)}
                        aria-label={`Buka folder ${item.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <FolderOpen className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                        <span>Buka</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onPreviewFile(item)}
                          aria-label={`Preview ${item.name}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                          <span className="hidden sm:inline">Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadFile(item)}
                          aria-label={`Unduh ${item.name}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                          <span className="hidden sm:inline">Unduh</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onRequestDeleteItem(item)}
                      aria-label={`Hapus ${item.name}`}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Hapus</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
