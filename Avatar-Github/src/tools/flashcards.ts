/**
 * Notes → flashcards, without the model: every card is copied from the student's own notes, so a card
 * can't state something the notes don't. Three kinds, best first:
 *   definition  "Osmosis: movement of water…", "Osmosis is the movement of water…", "…is called osmosis"
 *   list        a heading or "Three types of rock:" followed by short bullets
 *   cloze       an important sentence with its key term, number or name blanked out
 * Reviews use a Leitner schedule: a known card waits longer each time, a missed one comes back today.
 */

export type CardKind = 'definition' | 'list' | 'cloze' | 'custom';

export interface Card {
  id: string;
  front: string;
  back: string;
  kind: CardKind;
  // Where it came from: file name, plus the heading it was under when there was one
  source?: string;
  // Leitner box 0–5 and when it's next due (ms since epoch)
  box: number;
  due: number;
}

export interface Deck {
  id: string;
  name: string;
  createdAt: number;
  cards: Card[];
}

export interface NoteDoc {
  title: string;
  text: string;
}

export interface Extraction {
  cards: Card[];
  // Set when the notes gave few cards: why, and what helps
  hint?: string;
}

const MAX_CARDS = 150;
const MAX_BACK = 280;
export const BLANK = '_____';

const STOP = new Set(
  'a an the and or but if of to in on at by for with from as into onto than then that this these those it its they them their there here he she we you i me my our your his her is are was were be been being has have had do does did not no so very also just only more most some any all each every such can could will would should may might must which who whom whose what when where why how one two if because since although though while after before during unless until whereas once either neither per'.split(
    ' '
  )
);
// Words a definition's subject can't start with ("It is…", "This means…")
const BAD_SUBJECT = /^(if|when|because|since|although|while|after|before|during|in|on|at|for|to|as|with|by|from|under|over|unless|it|this|that|these|those|there|here|they|he|she|we|you|i|one|each|which|what|who|how|why|when|where|another|other|some|many|most|all|both|such|example|e\.g|i\.e|note|answer|question)\b/i;
// "Term: …" labels that aren't terms
const LABELS = new Set(
  'note notes example examples e.g eg date name page answer answers question questions q a figure fig source sources homework hw due chapter student students learner learners teachers misconception unit lesson topic topics class teacher period aim objective objectives summary key reminder tip warning important see ref reference references todo period quiz test exam reading'.split(
    ' '
  )
);
// Adjectives and fillers that make "X is …" a description, not a definition ("Water is important…")
const WEAK_PREDICATE = /^(important|very|not|also|used|really|essential|key|useful|good|bad|hard|easy|common|found|made|needed|located|on|in|at|about|because|due|why|how|what|when|where|similar|different|like|true|false|correct|wrong)\b/i;

const BULLET = /^\s*(?:[-*•▪◦‣●○■□➢➤→]|\d{1,2}[.)]|[a-z][.)]|\([a-z0-9]{1,2}\))\s+/i;
const HEADING_MD = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) =>
  s
    .replace(/\*\*|__/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
const stripEnd = (s: string) => s.replace(/[\s.;,:]+$/, '');
// "Diffusion" → "diffusion" mid-question, but "Reign of Terror", "DNA" and "Newton's law" keep their capitals
const naturalCase = (t: string) => {
  const [first, ...rest] = words(t);
  if (/^\p{Lu}\p{Ll}+$/u.test(first) && rest.every((w) => !/\p{Lu}/u.test(w))) return t.charAt(0).toLowerCase() + t.slice(1);
  return t;
};
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function trimBack(s: string): string {
  const t = clean(s);
  if (t.length <= MAX_BACK) return cap(t);
  // Cut at the last sentence or clause end that fits
  const cut = t.slice(0, MAX_BACK);
  const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
  return cap(at > 80 ? cut.slice(0, at + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`);
}

// Mostly letters, not OCR noise or a table row of numbers
const readable = (s: string) => {
  const letters = (s.match(/[a-z]/gi) || []).length;
  return letters >= 4 && letters / s.replace(/\s/g, '').length >= 0.6;
};

const isTerm = (t: string, maxWords = 5) => {
  const w = words(t);
  if (w.length === 0 || w.length > maxWords || t.length > 48) return false;
  if (!/^[\p{L}(]/u.test(t) || /[.?!]$/.test(t) || /\d{3,}/.test(t)) return false;
  if (LABELS.has(key(t)) || LABELS.has(key(w[w.length - 1]))) return false;
  if (BAD_SUBJECT.test(t) || w.every((x) => STOP.has(x.toLowerCase()))) return false;
  return true;
};

const looksLikeHeading = (line: string, next?: string) => {
  const t = line.trim();
  if (HEADING_MD.test(t)) return true;
  const w = words(t);
  if (w.length === 0 || w.length > 8 || /[.,;!?]$/.test(t) || BULLET.test(t) || !/^[\p{L}\d]/u.test(t)) return false;
  // ALL CAPS, Title Case, or "Unit 3 – Cells" followed by content
  const titleish = w.filter((x) => /^[\p{Lu}\d]/u.test(x) || STOP.has(x.toLowerCase())).length === w.length;
  return (titleish || t === t.toUpperCase()) && !!next && next.trim().length > 0;
};

/** Line-level cleanup: joins words hyphenated across lines and lines a PDF wrapped mid-sentence */
export function tidy(text: string): string[] {
  const raw = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .split('\n')
    .map((l) => l.trim());
  const out: string[] = [];
  for (const line of raw) {
    const prev = out[out.length - 1];
    // A wrapped line: previous has no ending punctuation, isn't a heading/bullet start, and this one starts lowercase
    if (prev && line && /^\p{Ll}/u.test(line) && !/[.:;!?]$/.test(prev) && !BULLET.test(line) && !HEADING_MD.test(prev)) {
      out[out.length - 1] = `${prev} ${line}`;
    } else out.push(line);
  }
  return out;
}

const sentences = (s: string) =>
  s
    .replace(/\b(e\.g|i\.e|etc|vs|approx|Dr|Mr|Mrs|Ms|St|No|Fig|[A-Z])\./g, (m) => m.replace('.', '§'))
    .replace(/\b(e\.g|i\.e|etc|vs|approx|fig|no)\./gi, (m) => m.replace('.', '§'))
    .split(/(?<=[.!?])\s+(?=[\p{Lu}\d"(])/u)
    .map((x) => x.replace(/§/g, '.').trim())
    .filter(Boolean);

interface Draft {
  front: string;
  back: string;
  kind: CardKind;
  source?: string;
  score: number;
  order: number;
  // The term a definition teaches, so cloze cards can reuse it
  term?: string;
}

/** "Term: meaning", "Term – meaning", "**Term** - meaning" */
function colonDefinition(line: string): { term: string; meaning: string } | null {
  const m = line.match(/^\s*(?:\*\*|__)?([^:–—]{1,48}?)(?:\*\*|__)?\s*(?::|–|—|\s-\s)\s*(.+)$/);
  if (!m) return null;
  const term = clean(m[1]).replace(/^\((.*)\)$/, '$1');
  const meaning = clean(m[2]);
  if (!isTerm(term) || words(meaning).length < 3 || !readable(meaning)) return null;
  // "DNA replication is semiconservative: each…" is a sentence with a colon, not a term
  if (/\b(is|are|was|were|has|have|had|can|will|does|do)\b/i.test(term) || /[=<>≠≤≥]/.test(term)) return null;
  // "Example: …", times like "10:30", ratios
  if (/^\d/.test(meaning) && words(meaning).length < 4) return null;
  return { term, meaning };
}

/** "Osmosis is the movement of…", "Enzymes are proteins that…", "X refers to …", "X is defined as …" */
function sentenceDefinition(s: string): { term: string; article?: string; verb: string; meaning: string; strong: boolean } | null {
  const m = s.match(/^(?:(The|An|A)\s+)?([\p{L}][\p{L}\d'’()\-/ ]{1,46}?)\s+(is|are|refers to|refer to|means|is defined as|are defined as|is known as|are known as)\s+(.+?)[.!]?$/u);
  if (!m) return null;
  const [, article, rawTerm, verb, rest] = m;
  const term = clean(rawTerm);
  // A value ("6.02 × 10²³ per mole") is a fine answer even though it's mostly digits
  // "is organized around…", "is located in…" describe; "is calculated as…", "is given by…" still define
  const participle = /^\p{L}+ed\b/u.test(rest) && !/^(calculated|given|measured|expressed|defined|known|equal)\b/i.test(rest);
  if (/[=<>≠≤≥]/.test(term) || participle) return null;
  if (!isTerm(term, 4) || words(rest).length < 4 || WEAK_PREDICATE.test(rest) || !(readable(rest) || /\d/.test(rest))) return null;
  // Capitalized mid-sentence words beyond the first suggest a name in a longer clause ("In 1776 Congress is…")
  if (/\d/.test(term)) return null;
  const strong = /^(a|an|the|one of|any|defined|known|the process|a process|a type|a kind|a form|a group|a set)\b/i.test(rest) || /refer|mean|defined|known/.test(verb);
  return { term, article: article?.toLowerCase(), verb, meaning: rest, strong };
}

/** "The process by which plants make food is called photosynthesis." → reversed card */
function calledDefinition(s: string): { description: string; term: string } | null {
  const m = s.match(/^(.{20,200}?)\s+(?:is|are)\s+(?:called|known as|termed)\s+(?:the\s+|an?\s+)?([\p{L}][\p{L}\d'’\- ]{1,40}?)[.!]?$/u);
  if (!m || !isTerm(m[2], 4)) return null;
  return { description: clean(m[1]), term: clean(m[2]) };
}

// The blank for a cloze card: a bold term, a term defined elsewhere, a number with context, or a proper name
function clozeAnswers(s: string, terms: string[]): { answer: string; score: number }[] {
  const out: { answer: string; score: number }[] = [];
  const bold = s.match(/\*\*([^*]{2,40})\*\*|__([^_]{2,40})__/);
  if (bold) out.push({ answer: clean(bold[1] ?? bold[2]), score: 3 });
  const plain = clean(s);
  const lower = plain.toLowerCase();
  // Defined term, but not when the sentence starts with it (that's the definition itself)
  const t = terms
    .filter((x) => x.length >= 4 && lower.indexOf(x.toLowerCase()) > 0)
    .sort((a, b) => b.length - a.length)[0];
  const tm = t && plain.match(new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
  if (tm) out.push({ answer: tm[0], score: 2.6 });
  // Years, percentages and measured quantities ("in 1789", "78%", "37 °C", "6.02 × 10²³")
  const num = plain.match(/(?<![\d.\-–])\b(1[0-9]{3}|20[0-9]{2})\b(?![-–]\d)|(?<![\d.\-–])\b\d+(?:\.\d+)?\s?(?:%|°C|°F|K|km|kg|mg|g|m|cm|mm|nm|mL|L|mol|J|kJ|N|Pa|kPa|atm|V|W|Hz|s|ms|years?|million|billion)(?![\p{L}])/u);
  if (num) out.push({ answer: num[0].trim(), score: 2.1 });
  // A capitalized name of two or more words not at the start ("Treaty of Versailles", "Calvin Cycle")
  // Whole names only: not one that starts the sentence (a half-blanked "Kinetic _____")
  for (const m of plain.matchAll(/(?<![\p{L}'’-])(\p{Lu}[\p{L}'’-]+(?:(?:\s+(?:of|the|and|de|von|du|la))*\s+\p{Lu}[\p{L}'’-]+)+)/gu)) {
    // "The Declaration of…" → "Declaration of…"
    const lead = m[1].match(/^(?:(?:The|A|An|In|On|At|By)\s+)(?:(?:the|of|and)\s+)?/)?.[0] ?? '';
    const name = m[1].slice(lead.length);
    const at = m.index + lead.length;
    if (!/\s/.test(name)) continue;
    const before = plain.slice(0, at).trimEnd();
    const prevWord = before.match(/[\p{L}'’-]+$/u)?.[0] ?? '';
    if (at === 0 || (!lead && /^\p{Lu}/u.test(prevWord) && !/^(The|A|An|In|On|At|By|Of|For|To|From|During|After|Before)$/.test(prevWord))) continue;
    // Cut short ("Charles" before "V") or an abbreviation
    if (/^\s*\p{Lu}/u.test(plain.slice(at + name.length)) || /\b(No|St|Dr|Mr|Mrs|Ms|Fig|Vol|Ch|Pt)$/.test(name)) continue;
    out.push({ answer: name, score: 1.6 });
    break;
  }
  return out;
}

let seq = 0;
const newId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function newCard(front: string, back: string, kind: CardKind = 'custom', source?: string, now = Date.now()): Card {
  return { id: newId(), front: front.trim(), back: back.trim(), kind, source, box: 0, due: now };
}

/** Builds study cards from notes. Pure and synchronous; a few ms for a typical set of notes. */
export function extractCards(docs: NoteDoc[], now = Date.now()): Extraction {
  const drafts: Draft[] = [];
  let order = 0;
  const prose: { text: string; source?: string; order: number }[] = [];

  for (const doc of docs) {
    const lines = tidy(doc.text);
    let heading: string | undefined;
    const where = () => (heading ? `${doc.title} › ${heading}` : doc.title);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const md = line.match(HEADING_MD);
      // A heading or "Three types of rock:" followed by short bullets → list card
      const intro = md?.[1] ?? (looksLikeHeading(line, lines[i + 1]) || /^[^.]{3,60}:$/.test(line) ? line.replace(/:$/, '') : null);
      if (intro) {
        const items: string[] = [];
        let j = i + 1;
        while (j < lines.length && lines[j] && BULLET.test(lines[j])) items.push(lines[j++].replace(BULLET, ''));
        const defs = items.filter((x) => colonDefinition(x)).length;
        const short = items.every((x) => words(x).length <= 14);
        if (items.length >= 2 && items.length <= 8 && short && defs < items.length / 2 && readable(intro)) {
          const title = stripEnd(clean(intro));
          drafts.push({
            front: `${title} — name all ${items.length}`,
            back: items.map((x) => `• ${stripEnd(clean(x))}`).join('\n'),
            kind: 'list',
            source: where(),
            score: 2.4,
            order: order++
          });
        }
        if (md || looksLikeHeading(line, lines[i + 1])) {
          heading = stripEnd(clean(intro)).slice(0, 60);
          continue;
        }
        if (/:$/.test(line)) continue;
      }

      const body = line.replace(BULLET, '');
      const colon = colonDefinition(body);
      if (colon) {
        drafts.push({ front: colon.term, back: trimBack(colon.meaning), kind: 'definition', source: where(), score: 3, order: order++, term: colon.term });
        continue;
      }
      for (const s of sentences(body)) {
        if (!readable(s)) continue;
        const called = calledDefinition(clean(s));
        if (called) {
          drafts.push({ front: `${cap(called.description)} — what is this called?`, back: cap(called.term), kind: 'definition', source: where(), score: 2.9, order: order++, term: called.term });
          continue;
        }
        const def = sentenceDefinition(clean(s));
        if (def) {
          const q = /^(are|refer to|are defined as|are known as)$/.test(def.verb) ? 'What are' : 'What is';
          drafts.push({ front: `${q} ${def.article ? `${def.article} ${def.term}` : naturalCase(def.term)}?`, back: trimBack(def.meaning), kind: 'definition', source: where(), score: def.strong ? 2.8 : 2.2, order: order++, term: def.term });
          continue;
        }
        prose.push({ text: s, source: where(), order: order++ });
      }
    }
  }

  // Cloze cards from the remaining sentences, preferring ones that use a term the notes define
  const terms = drafts.map((d) => d.term).filter((t): t is string => !!t);
  const blankedTerms = new Map<string, number>();
  for (const p of prose) {
    const n = words(p.text).length;
    if (n < 7 || n > 32) continue;
    if (/:$/.test(p.text)) continue;
    const found = clozeAnswers(p.text, terms).find((c) => {
      const k = key(c.answer);
      return k && !STOP.has(k) && (blankedTerms.get(k) ?? 0) < 2;
    });
    if (!found) continue;
    const k = key(found.answer);
    const plain = clean(p.text);
    const idx = plain.toLowerCase().indexOf(found.answer.toLowerCase());
    // A label ("Unit 3 (Forces: 18%)") isn't the fact
    if (idx < 0 || plain.charAt(idx + found.answer.length) === ':') continue;
    blankedTerms.set(k, (blankedTerms.get(k) ?? 0) + 1);
    const front = `${plain.slice(0, idx)}${BLANK}${plain.slice(idx + found.answer.length)}`;
    drafts.push({ front: cap(front), back: found.answer, kind: 'cloze', source: p.source, score: found.score, order: p.order });
  }

  // De-duplicate (overlapping chunks, repeated definitions) keeping the better card
  const best = new Map<string, Draft>();
  for (const d of drafts) {
    const k = key(d.kind === 'definition' ? (d.term ?? d.front) : d.front);
    const prev = best.get(k);
    if (!prev || d.score > prev.score) best.set(k, d);
  }
  let kept = [...best.values()];
  if (kept.length > MAX_CARDS) {
    const cutoff = [...kept].sort((a, b) => b.score - a.score)[MAX_CARDS - 1].score;
    kept = kept.filter((d) => d.score >= cutoff).sort((a, b) => b.score - a.score).slice(0, MAX_CARDS);
  }
  kept.sort((a, b) => a.order - b.order);
  const cards = kept.map((d) => newCard(d.front, d.back, d.kind, d.source, now));

  const hint =
    cards.length === 0
      ? "Couldn't find definitions or key facts to make cards from. Notes work best with terms written as “Term: meaning” or “Term is …”, headings with bullet lists, or bold key words. You can also add cards yourself."
      : cards.length < 5
        ? 'Only a few cards came out of these notes. Writing terms as “Term: meaning” or bolding key words gives more; you can also add cards yourself.'
        : undefined;
  return { cards, hint };
}

// ---- Review schedule (Leitner) ----

const DAY = 86_400_000;
// Days until a card in each box is due again
export const BOX_DAYS = [0, 1, 2, 4, 8, 16];

export function review(card: Card, knewIt: boolean, now = Date.now()): Card {
  const box = knewIt ? Math.min(BOX_DAYS.length - 1, card.box + 1) : 0;
  // A known card comes back at the start of its due day; a missed one stays due now
  return { ...card, box, due: knewIt ? startOfDay(now) + BOX_DAYS[box] * DAY : now };
}

const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const isDue = (c: Card, now = Date.now()) => c.due <= now;
export const dueCount = (deck: Deck, now = Date.now()) => deck.cards.filter((c) => isDue(c, now)).length;
export const masteredCount = (deck: Deck) => deck.cards.filter((c) => c.box >= 3).length;

// ---- Export ----

const csvField = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** CSV for Anki (File › Import): front,back per row; line breaks become <br> since Anki reads fields as HTML */
export const toAnkiCsv = (deck: Deck) =>
  deck.cards.map((c) => [c.front, c.back].map((x) => csvField(x.replace(/\n/g, '<br>'))).join(',')).join('\n') + '\n';

/** Quizlet's import box: term and definition split by a tab, one card per line */
export const toQuizletText = (deck: Deck) =>
  deck.cards.map((c) => [c.front, c.back].map((x) => x.replace(/\t/g, ' ').replace(/\n+/g, '; ')).join('\t')).join('\n');

// ---- Storage (per device) ----

const STORE_KEY = 'avatar_flashcards_v1';

export function loadDecks(): Deck[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const decks = raw ? (JSON.parse(raw) as Deck[]) : [];
    return Array.isArray(decks) ? decks.filter((d) => d && Array.isArray(d.cards)) : [];
  } catch {
    return [];
  }
}

/** Returns false when the browser won't store them (private mode, storage full) */
export function saveDecks(decks: Deck[]): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(decks));
    return true;
  } catch {
    return false;
  }
}
