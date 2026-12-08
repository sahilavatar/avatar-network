import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Delete, MessageCircleQuestion } from 'lucide-react';
import { calculate, CONSTANTS, type AngleMode, type CalcResult } from '../calculator';
import { errorText, ErrorNote, primaryButton, secondaryButton } from './ToolUi';
import type { ToolPanelProps } from '../registry';

interface HistoryItem {
  expr: string;
  decimal: string;
  exact?: string;
  value: number;
  mode: AngleMode;
}

const HISTORY_KEY = 'avatar_calc_history_v1';
const MODE_KEY = 'avatar_calc_mode_v1';
const MAX_HISTORY = 20;

const load = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or storage full: history just isn't kept
  }
};

// [label, text inserted, accessible name]
type Key = [string, string, string?];
const FUNCTION_KEYS: Key[] = [
  ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['sin⁻¹', 'asin(', 'inverse sine'], ['cos⁻¹', 'acos(', 'inverse cosine'], ['tan⁻¹', 'atan(', 'inverse tangent'],
  ['log', 'log(', 'log base 10'], ['ln', 'ln(', 'natural log'], ['√', '√(', 'square root'], ['x²', '²', 'squared'], ['xʸ', '^', 'to the power'], ['n!', '!', 'factorial'],
  ['nCr', 'nCr(', 'combinations'], ['nPr', 'nPr(', 'permutations'], ['(', '('], [')', ')'], ['π', 'π', 'pi'], ['e', 'e', "Euler's number"]
];
const NUMBER_KEYS: Key[] = [
  ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷', 'divide'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×', 'times'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−', 'minus'],
  ['0', '0'], ['.', '.', 'point'], ['Ans', 'ans', 'previous answer'], ['+', '+', 'plus']
];
const TRIG = /\b(a?(sin|cos|tan))\b/;

const keyClass =
  'h-10 rounded-xl text-sm font-medium cursor-pointer transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500';
const fnKey = `${keyClass} bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800`;
const numKey = `${keyClass} bg-white dark:bg-slate-900 ring-1 ring-slate-200 dark:ring-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-base`;

const CalculatorTool: React.FC<ToolPanelProps> = ({ avatarName, onAskAvatar }) => {
  const [expr, setExpr] = useState('');
  const [mode, setMode] = useState<AngleMode>(() => load<AngleMode>(MODE_KEY, 'deg'));
  const [result, setResult] = useState<(CalcResult & { expr: string; mode: AngleMode }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => load<HistoryItem[]>(HISTORY_KEY, []));
  const [memory, setMemory] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const ans = result?.value ?? history[0]?.value ?? 0;
  // The answer on screen belongs to what is typed now (not an older expression)
  const current = result && result.expr === expr && result.mode === mode ? result : null;

  useEffect(() => input.current?.focus(), []);
  useEffect(() => save(MODE_KEY, mode), [mode]);

  // Quiet answer preview while typing; errors only show after =
  const preview = useMemo(() => {
    if (!expr.trim()) return null;
    try {
      return calculate(expr, mode, ans).decimal;
    } catch {
      return null;
    }
  }, [expr, mode, ans]);

  const insert = (text: string) => {
    const el = input.current;
    const start = el?.selectionStart ?? expr.length;
    const end = el?.selectionEnd ?? expr.length;
    const next = expr.slice(0, start) + text + expr.slice(end);
    setExpr(next);
    setError(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + text.length, start + text.length);
    });
  };

  const backspace = () => {
    const el = input.current;
    const start = el?.selectionStart ?? expr.length;
    const end = el?.selectionEnd ?? expr.length;
    const from = start === end ? Math.max(0, start - 1) : start;
    setExpr(expr.slice(0, from) + expr.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(from, from);
    });
  };

  const evaluate = () => {
    if (!expr.trim() && result) return;
    try {
      const r = calculate(expr, mode, ans);
      setResult({ ...r, expr, mode });
      setError(null);
      const item: HistoryItem = { expr, decimal: r.decimal, exact: r.exact, value: r.value, mode };
      setHistory((h) => {
        const next = [item, ...h.filter((x) => x.expr !== expr || x.mode !== mode)].slice(0, MAX_HISTORY);
        save(HISTORY_KEY, next);
        return next;
      });
    } catch (err) {
      setError(errorText(err));
    }
  };

  const clearAll = () => {
    setExpr('');
    setResult(null);
    setError(null);
    input.current?.focus();
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.exact ? `${result.decimal} (${result.exact})` : result.decimal);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Couldn't copy; select the answer and copy it instead");
    }
  };

  const explain = () => {
    if (!result || !onAskAvatar) return;
    const angle = TRIG.test(result.expr) ? ` (angles in ${result.mode === 'deg' ? 'degrees' : 'radians'})` : '';
    const answer = result.exact ? `${result.exact}, about ${result.decimal}` : result.decimal;
    onAskAvatar(`Explain step by step how to work out ${result.expr}${angle}. My calculator says ${answer}.`);
  };

  return (
    <div className="space-y-4">
      {/* Display */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 ring-1 ring-slate-200 dark:ring-slate-700 p-3 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div role="radiogroup" aria-label="Angle unit" className="inline-flex rounded-lg bg-white dark:bg-slate-900 ring-1 ring-slate-200 dark:ring-slate-700 p-0.5 text-xs font-semibold">
            {(['deg', 'rad'] as AngleMode[]).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${mode === m ? 'bg-accent-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}
              >
                {m === 'deg' ? 'Deg' : 'Rad'}
              </button>
            ))}
          </div>
          {memory !== null && <span className="text-xs font-semibold text-accent-700 dark:text-accent-300" title={`Memory: ${memory}`}>M</span>}
        </div>
        <input
          ref={input}
          value={expr}
          onChange={(e) => {
            setExpr(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || (e.key === '=' && !e.shiftKey)) {
              e.preventDefault();
              evaluate();
            } else if (e.key === 'ArrowUp' && history[0] && !expr) {
              e.preventDefault();
              setExpr(history[0].expr);
            }
          }}
          inputMode="decimal"
          spellCheck={false}
          autoComplete="off"
          aria-label="Expression"
          placeholder="2 + 3 × 4"
          className="w-full bg-transparent text-right text-xl font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600 outline-none"
        />
        <div aria-live="polite" className="text-right min-h-[2.25rem]">
          {current ? (
            <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white break-all">
              = {current.decimal}
              {current.exact && <span className="ml-2 text-base font-medium text-accent-700 dark:text-accent-300">= {current.exact}</span>}
            </p>
          ) : (
            preview && <p className="text-lg tabular-nums text-slate-400 dark:text-slate-500 break-all">{preview}</p>
          )}
        </div>
      </div>
      <ErrorNote message={error} />

      {/* Keypad */}
      <div className="grid sm:grid-cols-[1.5fr_1fr] gap-3">
        <div className="grid grid-cols-6 gap-1.5">
          {FUNCTION_KEYS.map(([label, text, name]) => (
            <button key={label} type="button" aria-label={name} onClick={() => insert(text)} className={fnKey}>
              {label}
            </button>
          ))}
          {CONSTANTS.map((c) => (
            <button key={c.key} type="button" title={`${c.description} = ${c.value}`} aria-label={c.description} onClick={() => insert(c.key)} className={`${fnKey} italic`}>
              {c.label}
            </button>
          ))}
          <button type="button" onClick={() => setMemory((m) => (m ?? 0) + (result?.value ?? 0))} disabled={!result} title="Add the answer to memory" className={`${fnKey} disabled:opacity-40`}>
            M+
          </button>
          <button type="button" onClick={() => memory !== null && insert(String(memory))} disabled={memory === null} title="Recall memory" className={`${fnKey} disabled:opacity-40`}>
            MR
          </button>
          <button type="button" onClick={() => setMemory(null)} disabled={memory === null} title="Clear memory" className={`${fnKey} disabled:opacity-40`}>
            MC
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {NUMBER_KEYS.map(([label, text, name]) => (
            <button key={label} type="button" aria-label={name} onClick={() => insert(text)} className={numKey}>
              {label}
            </button>
          ))}
          <button type="button" onClick={clearAll} className={`${numKey} text-rose-600 dark:text-rose-400`}>
            C
          </button>
          <button type="button" aria-label="Delete" onClick={backspace} className={`${numKey} flex items-center justify-center`}>
            <Delete className="w-4 h-4" />
          </button>
          <button type="button" onClick={evaluate} className={`${keyClass} col-span-2 bg-accent-600 hover:bg-accent-700 text-white text-lg font-semibold`}>
            =
          </button>
        </div>
      </div>

      {/* Answer actions */}
      {current && (
        <div className="flex flex-wrap gap-2">
          {onAskAvatar && (
            <button type="button" onClick={explain} className={primaryButton}>
              <MessageCircleQuestion className="w-4 h-4" />
              Explain with {avatarName}
            </button>
          )}
          <button type="button" onClick={copy} className={secondaryButton}>
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy answer'}
          </button>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">History</h3>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                save(HISTORY_KEY, []);
              }}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <ul className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700">
            {history.map((h, i) => (
              <li key={`${h.expr}-${h.mode}-${i}`}>
                <button
                  type="button"
                  onClick={() => {
                    setExpr(h.expr);
                    setMode(h.mode);
                    setError(null);
                    input.current?.focus();
                  }}
                  title="Use this expression again"
                  className="w-full flex items-baseline justify-between gap-3 px-3 py-1.5 text-sm text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                    {h.expr}
                    {TRIG.test(h.expr) && <span className="ml-1.5 text-[10px] uppercase text-slate-400">{h.mode}</span>}
                  </span>
                  <span className="tabular-nums font-medium text-slate-900 dark:text-slate-100 shrink-0">
                    {h.exact ?? h.decimal}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Type or tap. Enter gives the answer, ↑ brings back the last one. log is base 10 and ln is the natural log.
      </p>
    </div>
  );
};

export default CalculatorTool;
