import { ChevronRight, FolderPlus, Menu, Search, Trash2, Upload, X } from 'lucide-react';
import type { BreadcrumbSegment, Bucket, SearchScope } from '../types/storage';

interface HeaderBarProps {
  activeBucket: Bucket | undefined;
  breadcrumbs: BreadcrumbSegment[];
  searchQuery: string;
  searchScope: SearchScope;
  onOpenMobileSidebar: () => void;
  onNavigateBreadcrumb: (folderId: string | null) => void;
  onSearchChange: (value: string) => void;
  onSearchScopeChange: (scope: SearchScope) => void;
  onOpenNewFolder: () => void;
  onTriggerUpload: () => void;
  onRequestDeleteBucket: () => void;
}

export function HeaderBar({
  activeBucket,
  breadcrumbs,
  searchQuery,
  searchScope,
  onOpenMobileSidebar,
  onNavigateBreadcrumb,
  onSearchChange,
  onSearchScopeChange,
  onOpenNewFolder,
  onTriggerUpload,
  onRequestDeleteBucket,
}: HeaderBarProps) {
  const hasBucket = Boolean(activeBucket);

  return (
    <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        {/* Left: Mobile toggle + Interactive Breadcrumbs */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            aria-label="Buka daftar bucket"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {hasBucket ? (
            <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 min-w-0">
              {breadcrumbs.map((segment, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return (
                  <div key={segment.id ?? 'root'} className="flex items-center gap-1 min-w-0">
                    {index > 0 && (
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigateBreadcrumb(segment.id)}
                      className={`rounded-md px-1.5 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] truncate max-w-[180px] sm:max-w-[240px] cursor-pointer ${
                        isLast
                          ? 'font-bold text-[#115E59] bg-[#E6F4F1]/60'
                          : 'font-bold text-[#0F766E] hover:bg-[#E6F4F1] hover:text-[#115E59]'
                      }`}
                    >
                      {segment.label}
                    </button>
                  </div>
                );
              })}
            </nav>
          ) : (
            <span className="text-sm font-semibold text-slate-500">
              Tidak ada bucket terpilih
            </span>
          )}
        </div>

        {/* Right: Search + Scope + Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto min-w-0">
            <div className="relative flex-1 min-w-[150px] sm:w-44 xl:w-48">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Cari nama..."
                aria-label="Cari nama file atau folder"
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Cakupan pencarian"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => onSearchScopeChange('current')}
                aria-pressed={searchScope === 'current'}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  searchScope === 'current'
                    ? 'bg-white text-[#115E59] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bucket ini
              </button>
              <button
                type="button"
                onClick={() => onSearchScopeChange('all')}
                aria-pressed={searchScope === 'all'}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  searchScope === 'all'
                    ? 'bg-white text-[#115E59] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Bucket
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            <button
              type="button"
              disabled={!hasBucket}
              onClick={onOpenNewFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:border-slate-400 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Folder baru</span>
            </button>

            <button
              type="button"
              disabled={!hasBucket}
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Unggah file</span>
            </button>

            <button
              type="button"
              disabled={!hasBucket}
              onClick={onRequestDeleteBucket}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 hover:border-red-300 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Hapus bucket</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
