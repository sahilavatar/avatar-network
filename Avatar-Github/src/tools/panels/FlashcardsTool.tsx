import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, ClipboardCopy, Download, Layers, MessageCircleQuestion, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  BLANK,
  type Card,
  type Deck,
  dueCount,
  extractCards,
  isDue,
  loadDecks,
  masteredCount,
  newCard,
  type NoteDoc,
  review,
  saveDecks,
  toAnkiCsv,
  toQuizletText
} from '../flashcards';
import { extractTextFromPdf } from '../../services/pdfExtractor';
import { stripPdfBoilerplate } from '../../services/textCleanup';
import { baseName, downloadBytes, type ToolPanelProps } from '../registry';
import { DropZone, ErrorNote, errorText, primaryButton, secondaryButton } from './ToolUi';

type View = { name: 'home' } | { name: 'deck'; id: string; hint?: string } | { name: 'study'; id: string };

const SESSION_SIZE = 20;
const field =
  'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-accent-500';
const sectionTitle = 'text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400';

/** Shows a cloze front with its blank drawn as a line, or with the answer filled in and highlighted */
const Cloze: React.FC<{ text: string; answer?: string }> = ({ text, answer }) => {
  const [before, after] = text.split(BLANK);
  if (after === undefined) return <>{text}</>;
  return (
    <>
      {before}
      {answer ? (
        <mark className="rounded px-1 bg-accent-100 dark:bg-accent-900/60 text-accent-900 dark:text-accent-100">{answer}</mark>
      ) : (
        <span aria-label="blank" className="inline-block w-16 border-b-2 border-slate-400 align-baseline mx-0.5" />
      )}
      {after}
    </>
  );
};

const FlashcardsTool: React.FC<ToolPanelProps> = ({ avatarName, notebook = [], onAskAvatar }) => {
  const [decks, setDecks] = useState<Deck[]>(() => loadDecks());
  const [view, setViewState] = useState<View>(() => ({ name: 'home' }));
  const [error, setError] = useState<string | null>(null);
  // A message belongs to the screen it was shown on
  const setView = (next: View) => {
    setError(null);
    setViewState(next);
  };
  const [storageWarned, setStorageWarned] = useState(false);

  const commit = useCallback(
    (next: Deck[]) => {
      setDecks(next);
      if (!saveDecks(next) && !storageWarned) {
        setStorageWarned(true);
        setError('Your browser is not letting this page save, so these cards last for this visit only.');
      }
    },
    [storageWarned]
  );
  const updateDeck = useCallback(
    (id: string, change: (d: Deck) => Deck) =>
      setDecks((prev) => {
        const next = prev.map((d) => (d.id === id ? change(d) : d));
        if (!saveDecks(next)) setError('Your browser is not letting this page save, so these cards last for this visit only.');
        return next;
      }),
    []
  );

  const deck = view.name !== 'home' ? decks.find((d) => d.id === view.id) : undefined;

  return (
    <div className="space-y-4">
      <ErrorNote message={error} />
      {view.name === 'home' || !deck ? (
        <Home
          avatarName={avatarName}
          notebook={notebook}
          decks={decks}
          onCreate={(d, hint) => {
            commit([d, ...decks]);
            setView({ name: 'deck', id: d.id, hint });
          }}
          onOpen={(id) => setView({ name: 'deck', id })}
          onStudy={(id) => setView({ name: 'study', id })}
          onDelete={(id) => commit(decks.filter((d) => d.id !== id))}
          onError={setError}
        />
      ) : view.name === 'deck' ? (
        <DeckView
          deck={deck}
          hint={view.hint}
          onBack={() => setView({ name: 'home' })}
          onStudy={() => setView({ name: 'study', id: deck.id })}
          onChange={(change) => updateDeck(deck.id, change)}
          onError={setError}
        />
      ) : (
        <Study
          deck={deck}
          avatarName={avatarName}
          onAskAvatar={onAskAvatar}
          onReview={(card) => updateDeck(deck.id, (d) => ({ ...d, cards: d.cards.map((c) => (c.id === card.id ? card : c)) }))}
          onDone={() => setView({ name: 'deck', id: deck.id })}
        />
      )}
    </div>
  );
};

// ---- Pick notes and make a deck ----

const Home: React.FC<{
  avatarName: string;
  notebook: NoteDoc[];
  decks: Deck[];
  onCreate: (deck: Deck, hint?: string) => void;
  onOpen: (id: string) => void;
  onStudy: (id: string) => void;
  onDelete: (id: string) => void;
  onError: (msg: string | null) => void;
}> = ({ avatarName, notebook, decks, onCreate, onOpen, onStudy, onDelete, onError }) => {
  const [files, setFiles] = useState<NoteDoc[]>([]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(notebook.map((d) => d.title)));
  const [pasted, setPasted] = useState('');
  const [showPaste, setShowPaste] = useState(notebook.length === 0);
  const [reading, setReading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const all = [...notebook, ...files];
  const chosen = all.filter((d) => picked.has(d.title));
  const docs = pasted.trim() ? [...chosen, { title: 'Pasted notes', text: pasted }] : chosen;

  const addFiles = async (list: File[]) => {
    onError(null);
    setReading(true);
    const added: NoteDoc[] = [];
    for (const file of list) {
      try {
        const isPdf = /\.pdf$/i.test(file.name) || file.type.includes('pdf');
        const text = isPdf ? stripPdfBoilerplate(await extractTextFromPdf(file)) : await file.text();
        if (text.trim().length < 20) onError(`Couldn't find readable text in ${file.name}. For photos or scans, use Scan to text first.`);
        else added.push({ title: file.name, text });
      } catch (err) {
        onError(`Couldn't read ${file.name}: ${errorText(err)}`);
      }
    }
    setReading(false);
    setFiles((prev) => [...prev.filter((p) => !added.some((a) => a.title === p.title)), ...added]);
    setPicked((prev) => new Set([...prev, ...added.map((a) => a.title)]));
  };

  const make = () => {
    onError(null);
    const { cards, hint } = extractCards(docs);
    if (cards.length === 0) return onError(hint ?? "Couldn't make cards from these notes.");
    const name = docs.length === 1 ? baseName(docs[0].title) : `${avatarName}'s notes`;
    onCreate({ id: `deck-${Date.now().toString(36)}`, name, createdAt: Date.now(), cards }, hint);
  };

  const now = Date.now();
  return (
    <>
      <section className="space-y-2">
        <h3 className={sectionTitle}>Make cards from</h3>
        {all.length > 0 && (
          <ul className="rounded-xl ring-1 ring-slate-200 dark:ring-slate-700 divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
            {all.map((d) => (
              <li key={d.title}>
                <label className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <input
                    type="checkbox"
                    className="accent-accent-600 w-4 h-4"
                    checked={picked.has(d.title)}
                    onChange={(e) =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(d.title);
                        else next.delete(d.title);
                        return next;
                      })
                    }
                  />
                  <span className="truncate text-slate-800 dark:text-slate-200">{d.title}</span>
                  <span className="ml-auto shrink-0 text-xs text-slate-400">{notebook.includes(d) ? `${avatarName}'s notebook` : 'Added here'}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <DropZone
          accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf"
          multiple
          label={reading ? 'Reading…' : all.length ? 'Add another file' : 'Choose notes'}
          hint="Text, Markdown or PDF with selectable text. For photos of notes, use Scan to text first."
          onFiles={addFiles}
        />
        {showPaste ? (
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={5}
            placeholder={'Or paste notes here, for example:\nOsmosis: the movement of water across a membrane\nMitochondria are the site of respiration.'}
            aria-label="Paste notes"
            className={field}
          />
        ) : (
          <button type="button" onClick={() => setShowPaste(true)} className="text-sm font-medium text-accent-700 dark:text-accent-300 hover:underline cursor-pointer">
            Or paste notes
          </button>
        )}
        <div className="flex items-center gap-3">
          <button type="button" onClick={make} disabled={docs.length === 0 || reading} className={primaryButton}>
            <Layers className="w-4 h-4" />
            Make flashcards
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400">Cards are copied from your notes, never made up.</span>
        </div>
      </section>

      {decks.length > 0 && (
        <section className="space-y-2">
          <h3 className={sectionTitle}>Your decks</h3>
          <ul className="space-y-2">
            {decks.map((d) => {
              const due = dueCount(d, now);
              return (
                <li key={d.id} className="flex items-center gap-3 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700 px-3 py-2.5">
                  <button type="button" onClick={() => onOpen(d.id)} className="min-w-0 flex-1 text-left cursor-pointer">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{d.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {d.cards.length} cards · {due} due · {masteredCount(d)} learned
                    </span>
                  </button>
                  {due > 0 && (
                    <button type="button" onClick={() => onStudy(d.id)} className={primaryButton}>
                      Study
                    </button>
                  )}
                  {confirmDelete === d.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(d.id);
                        setConfirmDelete(null);
                      }}
                      className="text-xs font-semibold text-rose-600 dark:text-rose-400 px-2 py-1 cursor-pointer"
                    >
                      Delete?
                    </button>
                  ) : (
                    <button type="button" aria-label={`Delete ${d.name}`} onClick={() => setConfirmDelete(d.id)} className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
};

// ---- A deck: stats, export, edit cards ----

const DeckView: React.FC<{
  deck: Deck;
  hint?: string;
  onBack: () => void;
  onStudy: () => void;
  onChange: (change: (d: Deck) => Deck) => void;
  onError: (msg: string | null) => void;
}> = ({ deck, hint, onBack, onStudy, onChange, onError }) => {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ front: '', back: '' });
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const due = dueCount(deck);

  const startEdit = (c: Card) => {
    setEditing(c.id);
    setDraft({ front: c.front, back: c.back });
  };
  const saveEdit = () => {
    if (!draft.front.trim() || !draft.back.trim()) return;
    onChange((d) => ({ ...d, cards: d.cards.map((c) => (c.id === editing ? { ...c, front: draft.front.trim(), back: draft.back.trim() } : c)) }));
    setEditing(null);
  };
  const addCard = () => {
    if (!draft.front.trim() || !draft.back.trim()) return;
    onChange((d) => ({ ...d, cards: [...d.cards, newCard(draft.front, draft.back)] }));
    setDraft({ front: '', back: '' });
  };
  const copyQuizlet = async () => {
    try {
      await navigator.clipboard.writeText(toQuizletText(deck));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError("Couldn't copy. Use Download for Anki instead, or allow clipboard access.");
    }
  };
  const editor = (onSave: () => void, onCancel: () => void, saveLabel: string) => (
    <div className="space-y-2 p-3">
      <textarea value={draft.front} onChange={(e) => setDraft((d) => ({ ...d, front: e.target.value }))} rows={2} placeholder="Front: question or term" aria-label="Card front" className={field} />
      <textarea value={draft.back} onChange={(e) => setDraft((d) => ({ ...d, back: e.target.value }))} rows={2} placeholder="Back: answer" aria-label="Card back" className={field} />
      <div className="flex gap-2">
        <button type="button" onClick={onSave} disabled={!draft.front.trim() || !draft.back.trim()} className={primaryButton}>
          <Check className="w-4 h-4" />
          {saveLabel}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Back to decks" className="p-2 -ml-2 rounded-lg text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <input
          value={deck.name}
          onChange={(e) => onChange((d) => ({ ...d, name: e.target.value }))}
          aria-label="Deck name"
          className="flex-1 min-w-0 bg-transparent text-lg font-semibold text-slate-900 dark:text-white rounded-lg px-1 focus:outline-none focus:ring-2 focus:ring-accent-500"
        />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {deck.cards.length} cards · {due} due now · {masteredCount(deck)} learned
      </p>
      {hint && <p className="text-sm rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 px-3 py-2">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onStudy} disabled={deck.cards.length === 0} className={primaryButton}>
          {due > 0 ? `Study ${Math.min(due, SESSION_SIZE)} cards` : 'Practise again'}
        </button>
        <button type="button" onClick={() => downloadBytes(`${deck.name || 'flashcards'}.csv`, toAnkiCsv(deck), 'text/csv')} className={secondaryButton}>
          <Download className="w-4 h-4" />
          Download for Anki
        </button>
        <button type="button" onClick={copyQuizlet} className={secondaryButton}>
          {copied ? <Check className="w-4 h-4" /> : <ClipboardCopy className="w-4 h-4" />}
          {copied ? 'Copied — paste into Quizlet’s Import' : 'Copy for Quizlet'}
        </button>
      </div>

      <ul className="rounded-xl ring-1 ring-slate-200 dark:ring-slate-700 divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
        {deck.cards.map((c) =>
          editing === c.id ? (
            <li key={c.id}>{editor(saveEdit, () => setEditing(null), 'Save')}</li>
          ) : (
            <li key={c.id} className="group flex items-start gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-900 dark:text-slate-100">
                  <Cloze text={c.front} />
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 whitespace-pre-line">{c.back}</p>
              </div>
              <button type="button" aria-label="Edit card" onClick={() => startEdit(c)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete card"
                onClick={() => onChange((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== c.id) }))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          )
        )}
        <li>
          {adding ? (
            editor(addCard, () => setAdding(false), 'Add card')
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setDraft({ front: '', back: '' });
                setAdding(true);
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-accent-700 dark:text-accent-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add a card
            </button>
          )}
        </li>
      </ul>
    </>
  );
};

// ---- Study session ----

const Study: React.FC<{
  deck: Deck;
  avatarName: string;
  onAskAvatar?: (q: string) => void;
  onReview: (card: Card) => void;
  onDone: () => void;
}> = ({ deck, avatarName, onAskAvatar, onReview, onDone }) => {
  // Fixed when the session starts: due cards first (or all, to practise again), at most SESSION_SIZE
  const [initial] = useState<string[]>(() => {
    const due = deck.cards.filter((c) => isDue(c));
    return (due.length ? due : deck.cards).slice(0, SESSION_SIZE).map((c) => c.id);
  });
  const [queue, setQueue] = useState(initial);
  const total = initial.length;
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const [missed, setMissed] = useState<Set<string>>(() => new Set());
  const card = deck.cards.find((c) => c.id === queue[0]);
  const doneCount = total - new Set(queue).size;

  const grade = useCallback(
    (knewIt: boolean) => {
      if (!card || !flipped) return;
      onReview(review(card, knewIt));
      if (knewIt) {
        if (!missed.has(card.id)) setKnown((k) => k + 1);
        setQueue((q) => q.slice(1));
      } else {
        setMissed((m) => new Set(m).add(card.id));
        // Comes back at the end of this session
        setQueue((q) => [...q.slice(1), card.id]);
      }
      setFlipped(false);
    },
    [card, flipped, missed, onReview]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.key === ' ' || e.key === 'Enter') && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && (e.key === '1' || e.key === 'ArrowLeft')) grade(false);
      else if (flipped && (e.key === '2' || e.key === 'ArrowRight')) grade(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipped, grade]);

  if (!card) {
    return (
      <div className="text-center space-y-3 py-6">
        <p className="text-3xl" aria-hidden>
          🎉
        </p>
        <p className="text-lg font-semibold text-slate-900 dark:text-white">Session done</p>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {known} of {total} known first time{missed.size ? `; ${missed.size} will come back sooner` : ''}.
        </p>
        <button type="button" onClick={onDone} className={primaryButton}>
          Back to the deck
        </button>
      </div>
    );
  }

  const isCloze = card.kind === 'cloze';
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onDone} aria-label="End session" className="p-2 -ml-2 rounded-lg text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneCount}>
          <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${(doneCount / Math.max(1, total)) * 100}%` }} />
        </div>
        <span className="text-xs tabular-nums text-slate-500">
          {doneCount}/{total}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? 'Card answer; click to see the question' : 'Card question; click to see the answer'}
        className="w-full min-h-[12rem] rounded-3xl bg-gradient-to-br from-white to-slate-50 dark:from-slate-800 dark:to-slate-900 ring-1 ring-slate-200 dark:ring-slate-700 shadow-sm px-6 py-8 flex flex-col items-center justify-center gap-3 text-center cursor-pointer"
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{flipped ? 'Answer' : card.kind === 'list' ? 'Name them all' : isCloze ? 'Fill the blank' : 'Question'}</span>
        <span aria-live="polite" className={`text-slate-900 dark:text-white whitespace-pre-line ${flipped && !isCloze ? 'text-base text-left' : 'text-lg font-medium'}`}>
          {flipped ? isCloze ? <Cloze text={card.front} answer={card.back} /> : card.back : <Cloze text={card.front} />}
        </span>
        {flipped && !isCloze && <span className="text-sm text-slate-500 dark:text-slate-400"><Cloze text={card.front} /></span>}
        {flipped && card.source && <span className="text-xs text-slate-400">From {card.source}</span>}
      </button>

      {flipped ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => grade(false)} className={`${secondaryButton} py-3`}>
            <RotateCcw className="w-4 h-4" />
            Again <kbd className="hidden sm:inline text-[10px] text-slate-400 ml-1">1</kbd>
          </button>
          <button type="button" onClick={() => grade(true)} className={`${primaryButton} py-3`}>
            <Check className="w-4 h-4" />
            Got it <kbd className="hidden sm:inline text-[10px] text-white/70 ml-1">2</kbd>
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setFlipped(true)} className={`${primaryButton} w-full py-3`}>
          Show answer <kbd className="hidden sm:inline text-[10px] text-white/70 ml-1">Space</kbd>
        </button>
      )}

      {flipped && onAskAvatar && (
        <button
          type="button"
          onClick={() =>
            onAskAvatar(
              isCloze
                ? `Help me understand this from my notes: "${card.front.replace(BLANK, card.back)}"`
                : `Help me understand this flashcard from my notes. Question: ${card.front.replace(/ — name all \d+$/, '')}. Answer: ${card.back.replace(/\n/g, '; ')}`
            )
          }
          className="mx-auto flex items-center gap-1.5 text-sm font-medium text-accent-700 dark:text-accent-300 hover:underline cursor-pointer"
        >
          <MessageCircleQuestion className="w-4 h-4" />
          Explain with {avatarName}
        </button>
      )}
    </div>
  );
};

export default FlashcardsTool;
