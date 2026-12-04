import { FileText, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../utils/bharatai-logic';
import type { UploadedFileRecord } from '../types/chat';

interface LibraryViewProps {
  files: UploadedFileRecord[];
  onDeleteFile: (id: string) => Promise<void>;
  onUploadFiles: (files: FileList) => Promise<void>;
}

export function LibraryView({ files, onDeleteFile, onUploadFiles }: LibraryViewProps) {
  return (
    <div className="flex-1 overflow-y-auto p-6 bg-white dark:bg-[#050B24]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Library & Files
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Uploaded documents, spreadsheets, and images processed for your chats.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#087BFF] hover:bg-[#0669d9] text-white text-sm font-medium cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>Upload File</span>
            <input
              type="file"
              multiple
              accept=".pdf,.txt,.docx,.csv,.xlsx,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void onUploadFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </label>
        </div>

        {files.length === 0 ? (
          <div className="p-10 rounded-xl border border-dashed border-slate-300 dark:border-white/15 text-center space-y-3">
            <FileText className="w-8 h-8 mx-auto text-[#087BFF]" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No uploaded files yet
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Supported formats: PDF, TXT, DOCX, CSV, XLSX, PNG, JPG, WEBP (up to 10 MB per file).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
            {files.map((file) => (
              <div
                key={file.id}
                className="p-4 bg-white dark:bg-[#0B1437] flex items-start justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-medium text-sm text-slate-900 dark:text-white truncate">
                    {file.fileName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {file.mimeType} · {formatBytes(file.sizeBytes)} · {file.processingStatus}
                  </p>
                  {file.extractedPreview && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-1">
                      {file.extractedPreview}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteFile(file.id)}
                  aria-label={`Delete ${file.fileName}`}
                  className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
