/**
 * Scientific calculator engine on math.js: safe expression parsing (no eval), degrees or radians,
 * exact fractions and simplified square roots beside the decimal, and common science constants.
 */
import { all, create, type MathJsInstance } from 'mathjs';

export type AngleMode = 'deg' | 'rad';

export interface CalcResult {
  // Decimal answer, up to 12 significant digits
  decimal: string;
  // Exact form when it differs from the decimal: "5/6", "2√2", "-3√5/2"
  exact?: string;
  // Raw numeric value, for Ans and memory
  value: number;
}

export interface Constant {
  key: string;
  label: string;
  value: number;
  description: string;
}

/** Science constants, CODATA 2018 exact or recommended values */
export const CONSTANTS: Constant[] = [
  { key: 'g', label: 'g', value: 9.80665, description: 'Standard gravity, m/s²' },
  { key: 'c', label: 'c', value: 299_792_458, description: 'Speed of light, m/s' },
  { key: 'NA', label: 'Nₐ', value: 6.022_140_76e23, description: 'Avogadro constant, 1/mol' },
  { key: 'h', label: 'h', value: 6.626_070_15e-34, description: 'Planck constant, J·s' },
  { key: 'R', label: 'R', value: 8.314_462_618, description: 'Gas constant, J/(mol·K)' },
  { key: 'kB', label: 'k', value: 1.380_649e-23, description: 'Boltzmann constant, J/K' },
  { key: 'qe', label: 'e⁻', value: 1.602_176_634e-19, description: 'Elementary charge, C' }
];

let decimalMath: MathJsInstance | null = null;
let fractionMath: MathJsInstance | null = null;

const math = () => (decimalMath ??= create(all, { number: 'number', precision: 64 }));
// Evaluates with exact fractions; fails (and is skipped) on anything irrational, such as sqrt(2)
const fracMath = () => (fractionMath ??= create(all, { number: 'Fraction' }));

/** Calculator-style input to math.js syntax: × ÷ − √ π ² ³, log = base 10, ln = natural log */
export function normalize(expr: string): string {
  return expr
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9.]+|pi|e|ans)/gi, 'sqrt($1)')
    .replace(/\bln\s*\(/g, '__ln__(')
    .replace(/\blog\s*\(/g, 'log10(')
    .replace(/__ln__\(/g, 'log(')
    .replace(/\bans\b/gi, 'ans');
}

function angleScope(mode: AngleMode) {
  const m = math();
  if (mode === 'rad') return {};
  const toRad = (x: number) => (x * Math.PI) / 180;
  const toDeg = (x: number) => (x * 180) / Math.PI;
  // Snap values like sin(180°) = 1.2e-16 to the exact 0 students expect
  const clean = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);
  return {
    sin: (x: number) => clean(m.sin(toRad(x)) as number),
    cos: (x: number) => clean(m.cos(toRad(x)) as number),
    tan: (x: number) => {
      if (Math.abs(((x % 180) + 180) % 180 - 90) < 1e-9) throw new Error('tan is undefined at 90° + any multiple of 180°');
      return clean(m.tan(toRad(x)) as number);
    },
    asin: (x: number) => toDeg(m.asin(x) as number),
    acos: (x: number) => toDeg(m.acos(x) as number),
    atan: (x: number) => toDeg(m.atan(x) as number)
  };
}

const baseScope = (ans: number) => ({
  ans,
  nCr: (n: number, k: number) => math().combinations(n, k),
  nPr: (n: number, k: number) => math().permutations(n, k),
  ...Object.fromEntries(CONSTANTS.map((c) => [c.key, c.value]))
});

/** "2√2" for √8, "3√5/2" etc.: the exact form of a decimal whose square is a whole or simple fraction */
export function surdForm(x: number): string | undefined {
  if (!Number.isFinite(x) || x === 0 || Number.isInteger(x)) return undefined;
  const sign = x < 0 ? '-' : '';
  const sq = x * x;
  for (const den of [1, 4, 9, 16, 25, 36]) {
    const n = Math.round(sq * den);
    if (n > 1e9 || Math.abs(n / den - sq) > 1e-9 * Math.max(1, sq)) continue;
    // x = √n / √den with √den an integer
    let out = 1;
    let inner = n;
    for (let f = 2; f * f <= inner; f++) while (inner % (f * f) === 0) {
      inner /= f * f;
      out *= f;
    }
    if (inner === 1) return undefined; // rational; the fraction path covers it
    const d = Math.sqrt(den);
    const g = gcd(out, d);
    const [num, dd] = [out / g, d / g];
    return `${sign}${num === 1 ? '' : num}√${inner}${dd === 1 ? '' : `/${dd}`}`;
  }
  return undefined;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Evaluates a calculator expression. Throws an Error with a readable message on bad input. */
export function calculate(expr: string, mode: AngleMode = 'deg', ans = 0): CalcResult {
  const src = normalize(expr.trim());
  if (!src) throw new Error('Type an expression, for example 2 + 3 × 4');
  let value: number;
  try {
    const raw = math().evaluate(src, { ...baseScope(ans), ...angleScope(mode) });
    value = typeof raw === 'number' ? raw : typeof raw?.valueOf() === 'number' ? (raw.valueOf() as number) : NaN;
    if (raw && typeof raw === 'object' && 're' in raw && raw.im !== 0) throw new Error('The answer is a complex number, which this calculator does not show');
  } catch (err) {
    throw new Error(friendly(err));
  }
  if (!Number.isFinite(value)) throw new Error(Number.isNaN(value) ? "That doesn't give a number" : 'The answer is too large (or divides by zero)');

  const decimal = math().format(value, { precision: 12 });
  let exact: string | undefined;
  // Exact fraction only for plain arithmetic (numbers, + − × ÷ ^ ! and brackets, and a whole-number Ans)
  const plain = !/[a-z]/i.test(src.replace(/\bans\b/g, '')) && (!/\bans\b/.test(src) || Number.isInteger(ans));
  if (plain) {
    try {
      const f = fracMath().evaluate(src, { ans: fracMath().fraction(ans) });
      const s = fracMath().format(f, { fraction: 'ratio' });
      if (s.includes('/') && !s.endsWith('/1') && s !== decimal) exact = s;
    } catch {
      // Not representable as a fraction
    }
  }
  exact ??= surdForm(value);
  return { decimal, exact, value };
}

function friendly(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/Undefined symbol/i.test(msg)) return `Unknown name: ${msg.replace(/.*Undefined symbol\s*/i, '')}`;
  if (/Unexpected end|Parenthesis \) expected/i.test(msg)) return 'The expression is incomplete; check the brackets';
  if (/Unexpected/i.test(msg)) return "Couldn't read that expression";
  if (/tan is undefined|complex/i.test(msg)) return msg;
  return msg;
}
