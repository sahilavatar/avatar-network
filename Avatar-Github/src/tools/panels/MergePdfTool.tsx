import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Download, X } from 'lucide-react';
import type { ToolPanelProps } from '../registry';
import { downloadBytes } from '../registry';
import { mergePdfs, pageCountOf } from '../pdfTools';
import { DropZone, ErrorNote, errorText, primaryButton } from './ToolUi';

interface Item {
  key: string;
  name: string;
  bytes: ArrayBuffer;
  pages: number;
}

const MergePdfTool: React.FC<ToolPanelProps> = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (files: File[]) => {
    setError(null);
    const added: Item[] = [];
    for (const f of files) {
      try {
        const bytes = await f.arrayBuffer();
        added.push({ key: `${f.name}-${f.size}-${Math.random()}`, name: f.name, bytes, pages: await pageCountOf(bytes, f.name) });
      } catch (err) {
        setError(errorText(err));
      }
    }
    setItems((prev) => [...prev, ...added]);
  };

  const move = (i: number, by: number) =>
    setItems((prev) => {
      const next = [...prev];
      const [it] = next.splice(i, 1);
      next.splice(i + by, 0, it);
      return next;
    });

  const merge = async () => {
    setError(null);
    setBusy(true);
    try {
      // pdf-lib detaches buffers it reads; give it copies so the list stays usable
      const out = await mergePdfs(items.map((it) => ({ name: it.name, bytes: it.bytes.slice(0) })));
      downloadBytes('merged.pdf', out, 'application/pdf');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const total = items.reduce((s, it) => s + it.pages, 0);

  return (
    <div className="space-y-4">
      <DropZone
        accept=".pdf,application/pdf"
        multiple
        label={items.length ? 'Add more PDFs' : 'Choose PDFs'}
        hint="Add two or more PDFs, then put them in order. Files stay on this device."
        onFiles={add}
      />
      {items.length > 0 && (
        <ol className="space-y-1.5" aria-label="PDFs in merge order">
          {items.map((it, i) => (
            <li key={it.key} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm">
              <span className="w-5 text-xs text-slate-400 tabular-nums">{i + 1}.</span>
              <span className="flex-1 min-w-0 truncate text-slate-800 dark:text-slate-200">{it.name}</span>
              <span className="text-xs text-slate-500 shrink-0">
                {it.pages} page{it.pages === 1 ? '' : 's'}
              </span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 rounded text-slate-500 disabled:opacity-30 cursor-pointer" aria-label={`Move ${it.name} up`}>
                <ArrowUp className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} className="p-1 rounded text-slate-500 disabled:opacity-30 cursor-pointer" aria-label={`Move ${it.name} down`}>
                <ArrowDown className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => setItems((prev) => prev.filter((x) => x.key !== it.key))} className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer" aria-label={`Remove ${it.name}`}>
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <ErrorNote message={error} />
      <button type="button" className={primaryButton} disabled={items.length < 2 || busy} onClick={merge}>
        <Download className="w-4 h-4" />
        {busy ? 'Merging…' : items.length < 2 ? 'Merge and download' : `Merge ${items.length} PDFs (${total} pages) and download`}
      </button>
    </div>
  );
};

export default MergePdfTool;
