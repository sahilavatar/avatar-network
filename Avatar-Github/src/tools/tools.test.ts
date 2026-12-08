/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { parsePageRanges } from './pageRanges';
import { extractPages, mergePdfs, pageCountOf, splitToZip } from './pdfTools';

async function pdf(pages: number, width = 200): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([width + i, 300]);
  return doc.save();
}
const widths = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((p) => p.getWidth());

describe('parsePageRanges', () => {
  test('pages, ranges and open-ended ranges, in the order given', () => {
    expect(parsePageRanges('1-3, 5', 10)).toEqual([0, 1, 2, 4]);
    expect(parsePageRanges('8-', 10)).toEqual([7, 8, 9]);
    expect(parsePageRanges('-2', 10)).toEqual([0, 1]);
    expect(parsePageRanges('4, 1', 5)).toEqual([3, 0]);
  });
  test('rejects selections it cannot honour, with a readable message', () => {
    expect(() => parsePageRanges('', 5)).toThrow('Enter the pages');
    expect(() => parsePageRanges('7', 5)).toThrow('has 5 pages');
    expect(() => parsePageRanges('4-2', 5)).toThrow('runs backwards');
    expect(() => parsePageRanges('a-b', 5)).toThrow("isn't a page or range");
  });
});

describe('PDF tools', () => {
  test('merge keeps every page, in file order', async () => {
    const out = await mergePdfs([{ name: 'a.pdf', bytes: await pdf(2, 100) }, { name: 'b.pdf', bytes: await pdf(3, 500) }]);
    expect(await widths(out)).toEqual([100, 101, 500, 501, 502]);
  });
  test('merge needs at least two files', async () => {
    await expect(mergePdfs([{ name: 'a.pdf', bytes: await pdf(1) }])).rejects.toThrow('at least two');
  });
  test('extract keeps only the chosen pages, in the chosen order', async () => {
    const out = await extractPages(await pdf(5, 100), [4, 0]);
    expect(await widths(out)).toEqual([104, 100]);
  });
  test('split puts every page in its own PDF inside one zip', async () => {
    const files = unzipSync(await splitToZip(await pdf(3, 100), 'notes'));
    expect(Object.keys(files).sort()).toEqual(['notes-1.pdf', 'notes-2.pdf', 'notes-3.pdf']);
    expect(await pageCountOf(files['notes-2.pdf'])).toBe(1);
  });
  test('a non-PDF gives a readable error', async () => {
    await expect(pageCountOf(new TextEncoder().encode('hello'), 'notes.txt')).rejects.toThrow("notes.txt couldn't be read as a PDF");
  });
});
