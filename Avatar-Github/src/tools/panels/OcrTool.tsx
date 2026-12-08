import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, NotebookPen, X } from 'lucide-react';
import type { ToolPanelProps } from '../registry';
import { baseName, downloadBytes } from '../registry';
import { disposeOcr, joinResults, recognize, type OcrPageResult } from '../ocr';
import { DropZone, ErrorNote, Progress, errorText, primaryButton, secondaryButton } from './ToolUi';

const OcrTool: React.FC<ToolPanelProps> = ({ onAddToNotebook, avatarName }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<{ fraction: number; message: string } | null>(null);
  const [results, setResults] = useState<OcrPageResult[] | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [added, setAdded] = useState(false);

  // Free the engine's memory when the tool closes
  useEffect(() => () => void disposeOcr(), []);

  const run = async () => {
    setError(null);
    setResults(null);
    setAdded(false);
    setBusy({ fraction: 0, message: 'Starting…' });
    try {
      const r = await recognize(files, setBusy);
      setResults(r);
      setText(joinResults(r));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const confidence = results?.length ? Math.round(results.reduce((s, r) => s + r.confidence, 0) / results.length) : null;
  const name = files.length === 1 ? baseName(files[0].name) : 'scanned-notes';

  return (
    <div className="space-y-4">
      {!results && (
        <>
          <DropZone
            accept="image/*,.pdf,application/pdf"
            multiple
            label={files.length ? 'Add more files' : 'Choose photos or scanned PDFs'}
            hint="PNG, JPEG or WebP photos, or scanned PDFs. English text. The first use downloads the recognition engine (~5 MB)."
            onFiles={(f) => setFiles((prev) => [...prev, ...f])}
          />
          {files.length > 0 && (
            <ul className="space-y-1" aria-label="Files to read">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <span className="flex-1 min-w-0 truncate">{f.name}</span>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                    className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label={`Remove ${f.name}`}
                    disabled={!!busy}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {busy ? (
            <Progress {...busy} />
          ) : (
            <button type="button" className={primaryButton} disabled={files.length === 0} onClick={run}>
              Read text
            </button>
          )}
        </>
      )}

      <ErrorNote message={error} />

      {results && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {results.length} page{results.length === 1 ? '' : 's'} read · edit the text below if anything is off
            </span>
            {confidence !== null && <span className={confidence < 60 ? 'text-amber-600 dark:text-amber-400' : ''}>Confidence {confidence}%</span>}
          </div>
          {confidence !== null && confidence < 60 && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Some of this may be misread. Sharper, well-lit, straight-on photos give better results.
            </p>
          )}
          <label htmlFor="ocr-text" className="sr-only">
            Recognised text
          </label>
          <textarea
            id="ocr-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm leading-6 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-accent-500"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButton}
              disabled={!text.trim() || added}
              onClick={() => {
                onAddToNotebook(`${name}.txt`, text);
                setAdded(true);
              }}
            >
              {added ? <Check className="w-4 h-4" /> : <NotebookPen className="w-4 h-4" />}
              {added ? `Added to ${avatarName}'s notebook` : `Add to ${avatarName}'s notebook`}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={async () => {
                await navigator.clipboard?.writeText(text).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className={secondaryButton} onClick={() => downloadBytes(`${name}.txt`, text, 'text/plain')}>
              <Download className="w-4 h-4" />
              Download .txt
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                setResults(null);
                setFiles([]);
                setText('');
              }}
            >
              Start over
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default OcrTool;
