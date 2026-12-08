/**
 * Parses page selections like "1-3, 5, 8-" into zero-based page indices, in the order given.
 * Throws an Error with a message fit to show when the selection is invalid.
 */
export function parsePageRanges(input: string, pageCount: number): number[] {
  const parts = input.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error('Enter the pages to keep, for example 1-3, 5.');
  const pages: number[] = [];
  for (const part of parts) {
    const m = part.match(/^(\d+)?\s*(?:(-)\s*(\d+)?)?$/);
    if (!m || (!m[1] && !m[3])) throw new Error(`"${part}" isn't a page or range. Use forms like 4, 2-6 or 8-.`);
    const start = m[1] ? Number(m[1]) : 1;
    const end = m[2] ? (m[3] ? Number(m[3]) : pageCount) : start;
    if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
      throw new Error(`"${part}" is outside this PDF, which has ${pageCount} page${pageCount === 1 ? '' : 's'}.`);
    }
    if (start > end) throw new Error(`"${part}" runs backwards. Write it as ${end}-${start}.`);
    for (let p = start; p <= end; p++) pages.push(p - 1);
  }
  return pages;
}
