import { Database, LogIn, LogOut, Plus, RotateCcw, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Bucket, BucketStats } from '../types/storage';
import { formatBytes } from '../utils/storageLogic';

interface SidebarProps {
  buckets: Bucket[];
  activeBucketId: string | null;
  stats: BucketStats;
  user: User | null;
  authReady: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectBucket: (bucketId: string) => void;
  onOpenCreateBucket: () => void;
  onRequestResetDefault: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  buckets,
  activeBucketId,
  stats,
  user,
  authReady,
  mobileOpen,
  onCloseMobile,
  onSelectBucket,
  onOpenCreateBucket,
  onRequestResetDefault,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex h-full w-[260px] flex-col bg-white border-r border-slate-200">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
              <Database className="h-4 w-4" aria-hidden="true" />
            </div>
            <h1 className="text-[17px] font-bold tracking-tight text-slate-900 truncate">
              Bucket Storage
            </h1>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            aria-label="Tutup panel bucket"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCreateBucket}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Buat bucket</span>
        </button>
      </div>

      <div className="px-3 pb-2">
        <p className="px-2 text-xs font-medium text-slate-400">Daftar Bucket</p>
      </div>

      <nav aria-label="Daftar bucket" className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
        {buckets.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-500">
            Belum ada bucket di cloud.
          </div>
        ) : (
          buckets.map((bucket) => {
            const isActive = bucket.id === activeBucketId;
            const count = stats.itemCounts[bucket.id] ?? 0;

            return (
              <button
                key={bucket.id}
                type="button"
                onClick={() => {
                  onSelectBucket(bucket.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`group w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] cursor-pointer ${
                  isActive
                    ? 'bg-[#E6F4F1] text-[#115E59] font-semibold'
                    : 'text-slate-700 font-medium hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Database
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#0F766E]' : 'text-slate-400 group-hover:text-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{bucket.name}</span>
                </span>
                <span
                  className={`shrink-0 text-xs tabular-nums font-mono ${
                    isActive ? 'text-[#115E59] font-semibold' : 'text-slate-400'
                  }`}
                  aria-label={`${count} item`}
                >
                  {count}
                </span>
              </button>
            );
          })
        )}
      </nav>

      <footer className="border-t border-slate-200 px-4 py-3.5 bg-white space-y-2.5">
        {authReady && (
          <div className="pb-2.5 border-b border-slate-100">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {user.displayName || 'Akun Google'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Keluar dari akun Google"
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-colors cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                <span>Masuk dengan Google</span>
              </button>
            )}
          </div>
        )}

        <p className="text-xs leading-relaxed text-slate-600 tabular-nums">
          Total terpakai:{' '}
          <span className="font-semibold text-slate-900">{formatBytes(stats.totalBytes)}</span>{' '}
          di <span className="font-semibold text-slate-900">{stats.bucketCount}</span> bucket
        </p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onRequestResetDefault}
            title="Kembalikan 5 bucket dan folder bawaan universitas"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset Default</span>
          </button>
        </div>
      </footer>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarBody}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full shadow-xl">{sidebarBody}</aside>
        </div>
      )}
    </>
  );
}
