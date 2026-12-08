/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { INITIAL_PASSAGES, INITIAL_SOURCES } from '../data/curriculumData';
import { BLANK, BOX_DAYS, type Card, type Deck, dueCount, extractCards, newCard, review, toAnkiCsv, toQuizletText, tidy } from './flashcards';

const fixture = (name: string) => ({ title: name, text: readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8') });
const pairs = (cards: Card[]) => cards.map((c) => [c.front, c.back]);
const flat = (s: string) =>
  s
    .toLowerCase()
    .replace(/\*\*|__/g, '')
    .replace(/[•]/g, '')
    .replace(/\s+/g, ' ');

/** Every card can be found in its notes: the answer, the list items, or the cloze sentence with its answer put back */
function assertGrounded(cards: Card[], source: string) {
  const src = flat(tidy(source).join(' '));
  for (const c of cards) {
    if (c.kind === 'cloze') expect(src).toContain(flat(c.front.replace(BLANK, c.back)).replace(/^./, (x) => x.toLowerCase()));
    else if (c.kind === 'list') for (const item of c.back.split('\n')) expect(src).toContain(flat(item.replace(/^•\s*/, '')));
    else expect(src).toContain(flat(c.back.replace(/…$/, '')));
  }
}

describe('extractCards on student notes', () => {
  test('tidy biology notes: definitions, a reversed definition, a list and cloze cards', () => {
    const doc = fixture('biology-notes.md');
    const { cards, hint } = extractCards([doc]);
    expect(hint).toBeUndefined();
    expect(pairs(cards)).toEqual([
      ['Nucleus', "Contains the cell's DNA and controls its activities"],
      ['Mitochondria', 'Site of aerobic respiration, which releases energy as ATP'],
      ['Ribosomes', 'Make proteins by joining amino acids'],
      ['Cell membrane', 'Controls what enters and leaves the cell'],
      ['What is diffusion?', 'The net movement of particles from an area of higher concentration to an area of lower concentration'],
      ['What is osmosis?', 'The diffusion of water molecules across a partially permeable membrane'],
      ['The process by which plants use light energy to make glucose — what is this called?', 'Photosynthesis'],
      ['Factors that affect the rate of diffusion — name all 4', '• temperature\n• concentration gradient\n• surface area\n• distance'],
      [`In animal cells, ${BLANK} can cause a cell to burst if too much water enters.`, 'osmosis'],
      [`Root hair cells take in mineral ions by ${BLANK} because the soil has a lower concentration.`, 'active transport'],
      [`Human body temperature is about ${BLANK}, which is the optimum for most enzymes.`, '37 °C']
    ]);
    expect(cards[0].source).toBe('biology-notes.md › Cell organelles');
    assertGrounded(cards, doc.text);
  });

  test('history notes in paragraphs: dates, names, a definition and a numbered list', () => {
    const doc = fixture('history-notes.txt');
    const { cards } = extractCards([doc]);
    const fronts = cards.map((c) => c.front);
    expect(fronts).toContain(`The French Revolution began in ${BLANK} when the Estates-General met at Versailles.`);
    expect(fronts).toContain(`The ${BLANK} was adopted in August 1789.`);
    expect(fronts).toContain(`Maximilien Robespierre led the ${BLANK} during the Terror.`);
    expect(cards.find((c) => c.front === 'What is the Reign of Terror?')?.back).toStartWith('The period from 1793 to 1794');
    expect(cards.find((c) => c.kind === 'list')?.back.split('\n')).toHaveLength(4);
    // The same year is blanked at most twice
    expect(cards.filter((c) => c.back === '1789')).toHaveLength(2);
    assertGrounded(cards, doc.text);
  });

  test('messy PDF text: rejoins wrapped lines, skips tables and noise, and says few cards came out', () => {
    const doc = fixture('chemistry-pdf.txt');
    const { cards, hint } = extractCards([doc]);
    expect(pairs(cards)).toEqual([
      ['What is an isotope?', 'An atom of the same element with a different number of neutrons'],
      ['Relative atomic mass (Ar)', 'The weighted mean mass of an atom of an element compared with 1/12 of the mass of a carbon-12 atom'],
      ['What is the Avogadro constant?', '6.02 × 10²³ per mole'],
      ['Electronegativity', 'The power of an atom to attract the pair of electrons in a covalent bond']
    ]);
    expect(hint).toContain('Only a few cards');
    assertGrounded(cards, doc.text);
  });

  test('skips reminders, vague statements, labels and equations', () => {
    const { cards } = extractCards([
      {
        title: 'n',
        text: [
          'Note: learn these for the quiz on Friday',
          'Homework: read pages 4 to 9 tonight please',
          'It is important to revise this.',
          'Water is important for all living things.',
          'If the lines are parallel, the system has no solutions at all.',
          'The ideal gas law PV = nRT combines three gas laws into one equation.',
          'Exam weighting covers Unit 3 (Forces: 18-22%) and other units.'
        ].join('\n')
      }
    ]);
    expect(cards).toEqual([]);
  });

  test('nothing usable gives no cards and a tip', () => {
    const { cards, hint } = extractCards([{ title: 'x', text: '| 1 | 2 |\n@@ ## 12 34\n\nok' }]);
    expect(cards).toEqual([]);
    expect(hint).toContain('Term: meaning');
  });

  test('the same notes twice do not double the cards, and big notes are capped', () => {
    const doc = fixture('biology-notes.md');
    expect(extractCards([doc, doc]).cards).toHaveLength(11);
    const many = Array.from({ length: 400 }, (_, i) => `Term${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}: the meaning of this term number ${i}`).join('\n');
    expect(extractCards([{ title: 'big', text: many }]).cards).toHaveLength(150);
  });

  test('built-in textbook passages: every card is grounded, and extraction is fast', () => {
    const t = performance.now();
    let total = 0;
    for (const subject of new Set(INITIAL_PASSAGES.map((p) => p.subject))) {
      const docs = INITIAL_SOURCES.filter((s) => s.subject === subject)
        .map((s) => ({ title: s.shortTitle, text: INITIAL_PASSAGES.filter((p) => p.srcId === s.id).map((p) => p.text).join('\n\n') }))
        .filter((d) => d.text);
      const { cards } = extractCards(docs);
      total += cards.length;
      assertGrounded(cards, docs.map((d) => d.text).join('\n'));
      for (const c of cards) {
        expect(c.front.length).toBeGreaterThan(2);
        expect(c.back.length).toBeLessThanOrEqual(281);
        if (c.kind === 'cloze') expect(c.front).toContain(BLANK);
      }
    }
    expect(total).toBeGreaterThan(20);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('review schedule', () => {
  const now = new Date(2026, 11, 8, 15, 30).getTime();
  const day = 86_400_000;
  const midnight = new Date(2026, 11, 8).getTime();

  test('knowing a card moves it up a box and spaces it out; missing it brings it back now', () => {
    let c = newCard('Q', 'A', 'custom', undefined, now);
    expect(c.box).toBe(0);
    c = review(c, true, now);
    expect([c.box, c.due]).toEqual([1, midnight + BOX_DAYS[1] * day]);
    c = review(c, true, now);
    expect([c.box, c.due]).toEqual([2, midnight + 2 * day]);
    c = review(c, false, now);
    expect([c.box, c.due]).toEqual([0, now]);
    for (let i = 0; i < 10; i++) c = review(c, true, now);
    expect(c.box).toBe(BOX_DAYS.length - 1);
  });

  test('due count', () => {
    const deck: Deck = { id: 'd', name: 'D', createdAt: now, cards: [newCard('a', 'b', 'custom', undefined, now), review(newCard('c', 'd', 'custom', undefined, now), true, now)] };
    expect(dueCount(deck, now)).toBe(1);
    expect(dueCount(deck, now + 2 * day)).toBe(2);
  });
});

describe('export', () => {
  const deck: Deck = {
    id: 'd',
    name: 'D',
    createdAt: 0,
    cards: [newCard('Say "hi"', 'line one\nline two'), newCard('Tab\there', 'x')]
  };
  test('Anki CSV quotes fields and turns line breaks into <br>', () => {
    expect(toAnkiCsv(deck)).toBe('"Say ""hi""","line one<br>line two"\n"Tab\there","x"\n');
  });
  test('Quizlet text is tab-separated, one card per line', () => {
    expect(toQuizletText(deck)).toBe('Say "hi"\tline one; line two\nTab here\tx');
  });
});
