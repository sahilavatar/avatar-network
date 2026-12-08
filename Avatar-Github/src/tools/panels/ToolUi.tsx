import React, { useRef, useState } from 'react';
import { AlertTriangle, Upload } from 'lucide-react';

export const primaryButton =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold cursor-pointer';
export const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer';

/** Click or drop files here */
export const DropZone: React.FC<{ accept: string; multiple?: boolean; label: string; hint: string; onFiles: (files: File[]) => void }> = ({
  accept,
  multiple,
  label,
  hint,
  onFiles
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
      className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
        over ? 'border-accent-400 bg-accent-50/60 dark:bg-accent-950/30' : 'border-slate-200 dark:border-slate-700'
      }`}
    >
      <button type="button" onClick={() => input.current?.click()} className={secondaryButton}>
        <Upload className="w-4 h-4" />
        {label}
      </button>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        aria-label={label}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = '';
        }}
      />
    </div>
  );
};

export const ErrorNote: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <p role="alert" className="flex items-start gap-1.5 text-sm text-rose-600 dark:text-rose-400">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      {message}
    </p>
  ) : null;

export const Progress: React.FC<{ fraction: number; message: string }> = ({ fraction, message }) => (
  <div role="status" aria-live="polite">
    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
      <span className="truncate">{message}</span>
      <span className="tabular-nums shrink-0">{Math.round(fraction * 100)}%</span>
    </div>
    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
      <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${Math.round(fraction * 100)}%` }} />
    </div>
  </div>
);

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
