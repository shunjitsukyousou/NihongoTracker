import { facts } from '../quiz';
import { fr, sum, type Dice, type Real } from '../tools';

/** What the quizzes of higher mathematics use to write their questions. */

export const IN_X = '输入 x 的表达式。';
export const IN_T = '输入 t 的表达式。';
export const EQUATION = '输入方程。';
export const DECIMAL = '输入数值，可以保留三位有效数字。';
export const ROWS = '按行依次输入各元素，用逗号隔开，例如 1, 0, 2, 3。';
export const VECTOR = '输入各分量，例如 (1, 2, 3)。';

/** Statements that need more time than a fact. */
export const claims = (name: string, title: string, rows: [string, boolean, string][], seconds = 40) => ({ ...facts(name, title, rows), seconds });

type Cell = Real | string;
export const matrix = (rows: Cell[][], kind = 'pmatrix') => `\\begin{${kind}}${rows.map((row) => row.join('&')).join('\\\\')}\\end{${kind}}`;
/** A system of linear equations for x, y, and z from its numbers. */
export const system = (rows: number[][], right: number[]) => `\\begin{cases}${rows.map((row, place) => `${sum(...row.map((value, at): [number, string] => [value, 'xyz'[at]]))}=${right[place]}`).join('\\\\')}\\end{cases}`;
export const determinant = (rows: Cell[][]) => matrix(rows, 'vmatrix');
export const column = (...values: Cell[]) => matrix(values.map((value) => [value]));
/** A matrix as an answer, with its rows one after another. */
export const entries = (rows: Cell[][]) => `(${rows.flat().join(',')})`;
export const tuple = (...values: Cell[]) => `(${values.join(',')})`;

export const integral = (low: Cell, high: Cell, inner: string, by = 'x') => `\\int_{${low}}^{${high}}${inner}\\,\\mathrm{d}${by}`;
export const limit = (to: Cell, inner: string, by = 'x') => `\\lim_{${by}\\to ${to}}${inner}`;
export const power = (letter: string, n: number) => (n === 0 ? '1' : n === 1 ? letter : `${letter}^{${n}}`);
/** e with a factor before its letter: e^{-2x}. */
export const exp = (factor: Real, letter = 'x') => {
  const { n, d } = fr(1).times(factor);
  if (!n) return '1';
  return `e^{${d === 1 && Math.abs(n) === 1 ? (n < 0 ? '-' : '') : factor}${letter}}`;
};
/** x minus a number, as a factor. */
export const from = (value: number, letter = 'x') => (value ? `(${letter}${value > 0 ? '-' : '+'}${Math.abs(value)})` : letter);

export const multiply = (a: number[][], b: number[][]) => a.map((row) => b[0].map((_, place) => row.reduce((all, value, at) => all + value * b[at][place], 0)));
export const det2 = ([[a, b], [c, d]]: number[][]) => a * d - b * c;
export const det3 = ([[a, b, c], [d, e, f], [g, h, i]]: number[][]) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
export const dot = (a: number[], b: number[]) => a.reduce((all, value, place) => all + value * b[place], 0);
export const cross = ([a, b, c]: number[], [d, e, f]: number[]) => [b * f - c * e, c * d - a * f, a * e - b * d];
export const some = (d: Dice, count: number, low = -3, high = 3) => Array.from({ length: count }, () => d.int(low, high));
/** The same without a vector of zeros. */
export const vector = (d: Dice, count: number, low = -3, high = 3): number[] => {
  const values = some(d, count, low, high);
  return values.some(Boolean) ? values : vector(d, count, low, high);
};
export const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
export const choose = (n: number, k: number) => (k < 0 || k > n ? 0 : Math.round(factorial(n) / factorial(k) / factorial(n - k)));
export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const powerMod = (a: number, n: number, m: number) => Array.from({ length: n }).reduce<number>((all) => (all * a) % m, 1 % m);
/** A decimal number without the noise of the computer. */
export const decimal = (value: number, places = 6) => Number(value.toFixed(places));
/** A fraction with pi below: \frac{9}{4\pi}. */
export const overPi = (n: number, d = 1) => {
  const value = fr(n, d);
  return value.n ? `${value.n < 0 ? '-' : ''}\\frac{${Math.abs(value.n)}}{${value.d === 1 ? '' : value.d}\\pi}` : '0';
};
/** A fraction times the square of pi. */
export const piSquared = (n: number, d: number) => {
  const value = fr(n, d);
  const top = `${value.n === 1 ? '' : value.n}\\pi^2`;
  return value.d === 1 ? top : `\\frac{${top}}{${value.d}}`;
};
