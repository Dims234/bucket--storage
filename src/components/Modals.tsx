import { useEffect, useState } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, FileText, X } from 'lucide-react';
import type { StorageItem } from '../types/storage';
import { formatBytes, formatDate } from '../utils/storageLogic';

interface NamePromptModalProps {
  open: boolean;
  title: string;
  label: string;
  placeholder: string;
  helperText: string;
  submitLabel: string;
  validate: (name: string) => string | undefined;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void> | void;
}

export function NamePromptModal({
  open,
  title,
  label,
  placeholder,
  helperText,
  submitLabel,
  validate,
  onClose,
  onSubmit,
}: NamePromptModalProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setValue('');
      setError(undefined);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validate(value);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-prompt-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="modal-prompt-title" className="text-base font-bold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="prompt-name-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              {label}
            </label>
            <input
              id="prompt-name-input"
              type="text"
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(undefined);
              }}
              placeholder={placeholder}
              className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                error
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                  : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#0F766E]/20'
              }`}
            />
            {error ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                {error}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">{helperText}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = true,
  onClose,
  onConfirm,
}: ConfirmModalProps) {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) setLoading(false);
  }, [open]);

  if (!open) return null;

  const handleConfirm = async () => {
    setLoading(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-confirm-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl p-5 space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
              danger ? 'bg-red-50 text-red-600' : 'bg-[#E6F4F1] text-[#0F766E]'
            }`}
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 id="modal-confirm-title" className="text-base font-bold text-slate-900">
              {title}
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">{description}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0F766E] hover:bg-[#115E59]'
            }`}
          >
            {loading ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface FilePreviewModalProps {
  item: StorageItem | null;
  blobUrl: string | null;
  loading: boolean;
  onClose: () => void;
  onDownload: (item: StorageItem) => void;
}

export function FilePreviewModal({
  item,
  blobUrl,
  loading,
  onClose,
  onDownload,
}: FilePreviewModalProps) {
  if (!item) return null;

  const ext = item.extension.toLowerCase();
  const isImage = ext === '.jpg' || ext === '.jpeg' || ext === '.png';
  const isPdf = ext === '.pdf';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-preview-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="modal-preview-title" className="text-base font-bold text-slate-900 truncate">
              {item.name}
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span className="font-mono uppercase">{ext.replace('.', '') || 'FILE'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatBytes(item.size)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDate(item.createdAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(item)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unduh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup preview"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#F8FAFC] p-5 flex items-center justify-center min-h-[320px]">
          {loading ? (
            <p className="text-sm text-slate-500">Memuat pratinjau file dari IndexedDB...</p>
          ) : !blobUrl ? (
            <p className="text-sm text-red-600">Data file tidak ditemukan di penyimpanan lokal.</p>
          ) : isImage ? (
            <img
              src={blobUrl}
              alt={item.name}
              className="max-h-[68vh] max-w-full rounded-lg border border-slate-200 bg-white object-contain"
            />
          ) : isPdf ? (
            <iframe
              src={blobUrl}
              title={`Preview PDF ${item.name}`}
              className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center">
              {ext === '.xlsx' ? (
                <FileSpreadsheet className="mx-auto h-12 w-12 text-teal-700" aria-hidden="true" />
              ) : (
                <FileText className="mx-auto h-12 w-12 text-sky-600" aria-hidden="true" />
              )}
              <h3 className="mt-4 text-sm font-semibold text-slate-900 break-all">{item.name}</h3>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                Pratinjau langsung hanya tersedia untuk gambar (JPG/PNG) dan dokumen PDF. Unduh file
                untuk membukanya di aplikasi perkantoran.
              </p>
              <button
                type="button"
                onClick={() => onDownload(item)}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Unduh File ({formatBytes(item.size)})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SignInPromptModalProps {
  open: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void> | void;
}

export function SignInPromptModal({ open, onClose, onSignIn }: SignInPromptModalProps) {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) setLoading(false);
  }, [open]);

  if (!open) return null;

  const handleSignIn = async () => {
    setLoading(true);
    try {
      await onSignIn();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-signin-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="modal-signin-title" className="text-base font-bold text-slate-900">
              Masuk untuk Menyimpan ke Cloud
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Siapa pun dapat melihat, preview, dan mengunduh dokumen. Untuk membuat bucket,
              folder, mengunggah, atau menghapus data di cloud, silakan masuk dengan akun Google.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog masuk"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Nanti saja
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleSignIn}
            className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Menghubungkan...' : 'Masuk dengan Google'}
          </button>
        </div>
      </div>
    </div>
  );
}

