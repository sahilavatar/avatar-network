/** PDF merge and split, entirely in the browser with pdf-lib; split-to-pages is zipped with fflate */
import { PDFDocument } from 'pdf-lib';
import { zipSync } from 'fflate';

async function open(bytes: ArrayBuffer | Uint8Array, name: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(/encrypt/i.test(msg) ? `${name} is password-protected, so it can't be changed here.` : `${name} couldn't be read as a PDF.`);
  }
}

export async function pageCountOf(bytes: ArrayBuffer | Uint8Array, name = 'This file'): Promise<number> {
  return (await open(bytes, name)).getPageCount();
}

/** Joins PDFs in the order given */
export async function mergePdfs(files: { name: string; bytes: ArrayBuffer | Uint8Array }[]): Promise<Uint8Array> {
  if (files.length < 2) throw new Error('Add at least two PDFs to merge.');
  const out = await PDFDocument.create();
  for (const f of files) {
    const src = await open(f.bytes, f.name);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

/** A new PDF with only the given zero-based pages, in that order */
export async function extractPages(bytes: ArrayBuffer | Uint8Array, indices: number[], name = 'This file'): Promise<Uint8Array> {
  const src = await open(bytes, name);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

/** Every page as its own PDF, in one zip: name-1.pdf, name-2.pdf, … */
export async function splitToZip(bytes: ArrayBuffer | Uint8Array, baseName: string): Promise<Uint8Array> {
  const src = await open(bytes, baseName);
  const files: Record<string, Uint8Array> = {};
  for (const i of src.getPageIndices()) {
    const one = await PDFDocument.create();
    const [page] = await one.copyPages(src, [i]);
    one.addPage(page);
    files[`${baseName}-${i + 1}.pdf`] = await one.save();
  }
  // PDFs are already compressed; store them as they are
  return zipSync(files, { level: 0 });
}
