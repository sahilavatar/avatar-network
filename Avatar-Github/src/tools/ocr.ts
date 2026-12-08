/**
 * Text recognition (OCR) for photos and scanned PDFs, in the browser with Tesseract (WebAssembly).
 * The engine and the English language data (~4 MB) download from jsDelivr on first use and are
 * cached by the browser. Scanned PDF pages are rendered to images with pdf.js first.
 */
import type { Worker as TesseractWorker } from 'tesseract.js';
import { loadPdfJs } from '../services/pdfExtractor';

export interface OcrProgress {
  // 0–1 across the whole job
  fraction: number;
  message: string;
}

export interface OcrPageResult {
  label: string;
  text: string;
  // Tesseract's mean word confidence, 0–100
  confidence: number;
}

let workerPromise: Promise<TesseractWorker> | null = null;
let reportTo: ((p: { status: string; progress: number }) => void) | null = null;

function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker, OEM }) =>
      // LSTM-only engine: smaller language data and better accuracy than the legacy engine
      createWorker('eng', OEM.LSTM_ONLY, { logger: (m: { status: string; progress: number }) => reportTo?.(m) })
    );
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

/** Releases the OCR engine's memory (it is recreated on the next use) */
export async function disposeOcr() {
  const w = workerPromise;
  workerPromise = null;
  await (await w?.catch(() => null))?.terminate();
}

const isPdf = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');

/** Renders each PDF page at about 200 dpi, which Tesseract reads well */
async function pdfPages(file: File): Promise<{ label: string; image: HTMLCanvasElement }[]> {
  const pdfjs = await loadPdfJs();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) } as any).promise;
  const out: { label: string; image: HTMLCanvasElement }[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const viewport = page.getViewport({ scale: 200 / 72 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport, canvas } as any).promise;
    out.push({ label: `${file.name}, page ${n}`, image: canvas });
  }
  return out;
}

/** Recognises text in images (PNG, JPEG, WebP…) and scanned PDFs, one result per image or page */
export async function recognize(files: File[], onProgress: (p: OcrProgress) => void): Promise<OcrPageResult[]> {
  onProgress({ fraction: 0, message: 'Preparing pages…' });
  const jobs: { label: string; image: File | HTMLCanvasElement }[] = [];
  for (const f of files) {
    if (isPdf(f)) jobs.push(...(await pdfPages(f)));
    else if (f.type.startsWith('image/')) jobs.push({ label: f.name, image: f });
    else throw new Error(`${f.name} isn't an image or a PDF.`);
  }
  if (jobs.length === 0) throw new Error('Add an image or a scanned PDF.');

  let current = 0;
  reportTo = ({ status, progress }) => {
    if (status === 'recognizing text') {
      onProgress({ fraction: (current + progress) / jobs.length, message: `Reading ${jobs[current].label}…` });
    } else if (/loading|initializ/.test(status)) {
      onProgress({ fraction: 0, message: 'Loading the text-recognition engine (first time only)…' });
    }
  };
  try {
    const worker = await getWorker();
    const results: OcrPageResult[] = [];
    for (current = 0; current < jobs.length; current++) {
      const { data } = await worker.recognize(jobs[current].image);
      results.push({ label: jobs[current].label, text: data.text.trim(), confidence: Math.round(data.confidence) });
    }
    onProgress({ fraction: 1, message: 'Done' });
    return results;
  } finally {
    reportTo = null;
  }
}

/** Joins page results into one text, with a heading per page when there is more than one */
export function joinResults(results: OcrPageResult[]): string {
  if (results.length === 1) return results[0].text;
  return results.map((r) => `## ${r.label}\n\n${r.text || '(no text found)'}`).join('\n\n');
}
