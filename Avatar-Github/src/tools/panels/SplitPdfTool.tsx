import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import type { ToolPanelProps } from '../registry';
import { baseName, downloadBytes } from '../registry';
import { extractPages, pageCountOf, splitToZip } from '../pdfTools';
import { parsePageRanges } from '../pageRanges';
import { DropZone, ErrorNote, errorText, primaryButton, secondaryButton } from './ToolUi';

const SplitPdfTool: React.FC<ToolPanelProps> = () => {
  const [file, setFile] = useState<{ name: string; bytes: ArrayBuffer; pages: number } | null>(null);
  const [mode, setMode] = useState<'keep' | 'every'>('keep');
  const [ranges, setRanges] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async ([f]: File[]) => {
    setError(null);
    try {
      const bytes = await f.arrayBuffer();
      setFile({ name: f.name, bytes, pages: await pageCountOf(bytes, f.name) });
      setRanges('');
    } catch (err) {
      setError(errorText(err));
    }
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const name = baseName(file.name);
      if (mode === 'every') {
        downloadBytes(`${name}-pages.zip`, await splitToZip(file.bytes.slice(0), name), 'application/zip');
      } else {
        const pages = parsePageRanges(ranges, file.pages);
        downloadBytes(`${name}-selected.pdf`, await extractPages(file.bytes.slice(0), pages, file.name), 'application/pdf');
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <DropZone accept=".pdf,application/pdf" label="Choose a PDF" hint="One PDF at a time. It stays on this device." onFiles={choose} />
        <ErrorNote message={error} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm">
        <span className="flex-1 min-w-0 truncate text-slate-800 dark:text-slate-200">{file.name}</span>
        <span className="text-xs text-slate-500">
          {file.pages} page{file.pages === 1 ? '' : 's'}
        </span>
        <button type="button" onClick={() => setFile(null)} className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer" aria-label={`Remove ${file.name}`}>
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800" role="radiogroup" aria-label="How to split">
        {(
          [
            ['keep', 'Keep some pages'],
            ['every', 'Every page separately']
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={mode === id}
            onClick={() => setMode(id)}
            className={`py-1.5 rounded-lg text-sm cursor-pointer ${mode === id ? 'bg-white dark:bg-slate-700 shadow-sm font-medium text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'keep' ? (
        <div>
          <label htmlFor="page-ranges" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            Pages to keep, in order (for example 1-3, 5, 8-)
          </label>
          <input
            id="page-ranges"
            value={ranges}
            onChange={(e) => setRanges(e.target.value)}
            placeholder={`1-${Math.min(3, file.pages)}`}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-accent-500"
          />
        </div>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Saves {file.pages} single-page PDFs in one .zip file.
        </p>
      )}

      <ErrorNote message={error} />
      <div className="flex gap-2">
        <button type="button" className={primaryButton} disabled={busy || (mode === 'keep' && !ranges.trim())} onClick={run}>
          <Download className="w-4 h-4" />
          {busy ? 'Working…' : mode === 'keep' ? 'Download selected pages' : 'Download all pages (.zip)'}
        </button>
        <button type="button" className={secondaryButton} onClick={() => setFile(null)}>
          Choose another PDF
        </button>
      </div>
    </div>
  );
};

export default SplitPdfTool;
