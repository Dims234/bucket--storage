import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

interface DropzoneProps {
  currentPath: string;
  disabled: boolean;
  onFilesDropped: (files: FileList | File[]) => void;
  onClickUpload: () => void;
}

export function Dropzone({
  currentPath,
  disabled,
  onFilesDropped,
  onClickUpload,
}: DropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDropped(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-testid="upload-dropzone"
      className={`rounded-xl border-2 border-dashed transition-colors px-5 py-5 ${
        disabled
          ? 'border-slate-200 bg-slate-100/60 opacity-60'
          : isDragging
          ? 'border-[#0F766E] bg-[#E6F4F1]/70'
          : 'border-slate-300 bg-white hover:border-[#0F766E]/60 hover:bg-[#E6F4F1]/25'
      }`}
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <div className="flex flex-col sm:flex-row items-center gap-3 min-w-0">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
              isDragging ? 'bg-[#0F766E] text-white' : 'bg-[#E6F4F1] text-[#0F766E]'
            }`}
          >
            <UploadCloud className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800 break-words">
              Seret file ke sini untuk mengunggah ke{' '}
              <span className="font-mono font-semibold text-[#115E59]">
                {currentPath ? `${currentPath}/` : 'bucket/'}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Format didukung: .pdf, .docx, .xlsx, .jpg, .jpeg, .png (maks. 5 MB per file, bisa banyak file sekaligus)
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onClickUpload}
          className="shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#E6F4F1]/50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] whitespace-nowrap cursor-pointer"
        >
          Pilih File
        </button>
      </div>
    </div>
  );
}
