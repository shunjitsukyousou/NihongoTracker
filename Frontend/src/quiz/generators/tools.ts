/** What the generators use to choose numbers and to write them in LaTeX. */

export class Dice {
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** A whole number from `low` to `high`, with both. */
  int(low: number, high: number) {
    return low + Math.floor(this.random() * (high - low + 1));
  }

  /** The same without 0 and without the numbers in `not`. */
  other(low: number, high: number, ...not: number[]) {
    for (;;) {
      const value = this.int(low, high);
      if (value && !not.includes(value)) return value;
    }
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)];
  }

  sign() {
    return this.random() < 0.5 ? -1 : 1;
  }

  is(chance = 0.5) {
    return this.random() < chance;
  }

  shuffled<T>(items: readonly T[]): T[] {
    const mixed = [...items];
    for (let last = mixed.length - 1; last > 0; last -= 1) {
      const other = this.int(0, last);
      [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
    }
    return mixed;
  }

  /** Different whole numbers, from small to large. */
  several(count: number, low: number, high: number) {
    const all = Array.from({ length: high - low + 1 }, (_, place) => low + place);
    return this.shuffled(all).slice(0, count).sort((a, b) => a - b);
  }
}

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** A fraction in lowest terms, with the sign above. */
export class Fraction {
  readonly n: number;
  readonly d: number;

  constructor(n: number, d = 1) {
    const divisor = (gcd(n, d) || 1) * (d < 0 ? -1 : 1);
    this.n = n / divisor || 0;
    this.d = d / divisor;
  }

  plus(other: Fraction | number) {
    const b = asFraction(other);
    return new Fraction(this.n * b.d + b.n * this.d, this.d * b.d);
  }

  minus(other: Fraction | number) {
    return this.plus(asFraction(other).times(-1));
  }

  times(other: Fraction | number) {
    const b = asFraction(other);
    return new Fraction(this.n * b.n, this.d * b.d);
  }

  over(other: Fraction | number) {
    const b = asFraction(other);
    return new Fraction(this.n * b.d, this.d * b.n);
  }

  get value() {
    return this.n / this.d;
  }

  toString() {
    if (this.d === 1) return `${this.n}`;
    return `${this.n < 0 ? '-' : ''}\\frac{${Math.abs(this.n)}}{${this.d}}`;
  }
}

export type Real = Fraction | number;
const asFraction = (value: Real) => (typeof value === 'number' ? new Fraction(value) : value);
export const fr = (n: number, d = 1) => new Fraction(n, d);

/** A number with its sign, for the middle of a sum: "+3" or "-3". */
export const signed = (value: Real) => `${asFraction(value).n < 0 ? '' : '+'}${value}`;

/** A negative number in brackets, for a product. */
export const bracketed = (value: Real) => (asFraction(value).n < 0 ? `\\left(${value}\\right)` : `${value}`);

/** A number before a letter: "x", "-x", or "3x". Zero gives an empty text. */
export function term(factor: Real, letters: string) {
  const { n, d } = asFraction(factor);
  if (!n) return '';
  if (!letters) return `${factor}`;
  if (d === 1 && Math.abs(n) === 1) return `${n < 0 ? '-' : ''}${letters}`;
  return `${factor}${letters}`;
}

/** Terms with their signs, without the ones that are zero: "2x-3". */
export function sum(...terms: [Real, string][]) {
  const texts = terms.map(([factor, letters]) => term(factor, letters)).filter(Boolean);
  return texts.map((text, place) => (place && !text.startsWith('-') ? `+${text}` : text)).join('') || '0';
}

/** A polynomial by its factors from the highest power down: [1, 5, 6] is x^2+5x+6. */
export const poly = (factors: Real[], letter = 'x') =>
  sum(...factors.map((factor, place): [Real, string] => {
    const power = factors.length - 1 - place;
    return [factor, power > 1 ? `${letter}^{${power}}` : power ? letter : ''];
  }));

/** The largest square in a whole number, as its root, and what is left: 18 is [3, 2]. */
export function squareParts(value: number): [number, number] {
  let root = 1;
  for (let next = 2; next * next <= value; next += 1) if (value % (next * next) === 0) root = next;
  return [root, value / (root * root)];
}

export const isSquare = (value: number) => value >= 0 && Number.isInteger(Math.sqrt(value));

/** `factor` times the root of `value`, simplified: surd(1, 18) is 3\sqrt{2}. */
export function surd(factor: Real, value: number) {
  const [root, rest] = squareParts(value);
  const { n, d } = asFraction(factor).times(root);
  if (!n || !value) return '0';
  if (rest === 1) return `${fr(n, d)}`;
  const top = `${Math.abs(n) === 1 ? '' : Math.abs(n)}\\sqrt{${rest}}`;
  return `${n < 0 ? '-' : ''}${d === 1 ? top : `\\frac{${top}}{${d}}`}`;
}

export const root = (value: number) => surd(1, value);
/** The root of n/d with a whole denominator. */
export const rootOf = (value: Real) => {
  const { n, d } = asFraction(value);
  return surd(fr(1, d), n * d);
};

/** A sum of roots with fractions before them: [[1/2, 1], [1/2, 3]] is \frac{1+\sqrt{3}}{2}. */
export function sumOfRoots(terms: [Fraction, number][]) {
  const all = new Map<number, Fraction>();
  for (const [factor, inside] of terms) all.set(inside, (all.get(inside) ?? fr(0)).plus(factor));
  const kept = [...all].filter(([, factor]) => factor.n).sort(([a], [b]) => a - b);
  if (!kept.length) return '0';
  const below = kept.reduce((most, [, factor]) => (most * factor.d) / gcd(most, factor.d), 1);
  const top = sum(...kept.map(([inside, factor]): [Fraction, string] => [factor.times(below), inside === 1 ? '' : `\\sqrt{${inside}}`]));
  return below === 1 ? top : `\\frac{${top}}{${below}}`;
}

export const point = (...values: (Real | string)[]) => `(${values.join(',')})`;

/** A multiple of pi: angle(3, 4) is \frac{3\pi}{4}. */
export function piTimes(n: number, d = 1) {
  const { n: top, d: below } = fr(n, d);
  if (!top) return '0';
  const pi = `${Math.abs(top) === 1 ? '' : Math.abs(top)}\\pi`;
  return `${top < 0 ? '-' : ''}${below === 1 ? pi : `\\frac{${pi}}{${below}}`}`;
}

export const INF = '+\\infty';
export const open = (low: Real | string, high: Real | string) => `\\left(${low},${high}\\right)`;
export const closed = (low: Real | string, high: Real | string) => `\\left[${low},${high}\\right]`;
/** An interval with a choice for each end. */
export const interval = (low: Real | string, high: Real | string, hasLow: boolean, hasHigh: boolean) =>
  `\\left${hasLow ? '[' : '('}${low},${high}\\right${hasHigh ? ']' : ')'}`;
export const above = (low: Real, hasLow = false) => interval(low, INF, hasLow, false);
export const below = (high: Real, hasHigh = false) => interval('-\\infty', high, false, hasHigh);
/** All real numbers without some, which are from small to large. */
export const without = (...values: Real[]) =>
  ['-\\infty', ...values].map((low, place) => open(low, values[place] ?? INF)).join('\\cup');

export const cube = (inner: string) => `\\sqrt[3]{${inner}}`;

/** Three numbers with a² + b² = c². */
export const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]] as const;
