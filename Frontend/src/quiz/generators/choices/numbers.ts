import { keyboardForm } from '../../../utils/mathText';
import { readExpression, valueOf, variablesOf } from '../../expression';
import { splitFigures } from '../../figures';
import { text } from '../physics/tools';
import { fr, piTimes, rootOf } from '../tools';

/** The value of a formula in LaTeX without letters, or null. */
export function numberOf(latex: string): number | null {
  const read = readExpression(keyboardForm(`$${latex}$`, true));
  if (!read || variablesOf(read).length) return null;
  const value = valueOf(read, () => NaN);
  return Number.isFinite(value) ? value : null;
}

const isClose = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-30);

/** Splits `15\,\mathrm{m/s}` into its number and its unit. */
export function splitUnit(latex: string): [string, string] {
  const unit = /(?:\\,)?\\mathrm\{.*\}$|\^\\circ$/.exec(latex)?.[0] ?? '';
  return [latex.slice(0, latex.length - unit.length), unit];
}

/** What the answers of a quiz have in common, so that a wrong choice can look like one of them. */
export interface Profile {
  isPositive: boolean;
  isWhole: boolean;
  /** No answer is larger than 1, as for a sine or a probability. */
  isPart: boolean;
  least: number;
  most: number;
}

export function profileOf(values: number[]): Profile {
  const sizes = values.map(Math.abs).filter(Boolean);
  return {
    isPositive: values.every((value) => value >= 0),
    isWhole: values.every(Number.isInteger),
    isPart: sizes.every((size) => size <= 1 + 1e-9) && !values.every(Number.isInteger),
    least: Math.min(...sizes),
    most: Math.max(...sizes),
  };
}

function asFraction(value: number, largest: number) {
  for (let below = 1; below <= largest; below += 1) {
    const top = value * below;
    if (Math.abs(top - Math.round(top)) < 1e-9 * Math.max(1, Math.abs(top)) && Math.abs(top) < 1e7) return fr(Math.round(top), below);
  }
  return null;
}

/** Writes a value as the quizzes write theirs, or gives null when it has no short exact form. */
export function written(value: number, like: string, isQuantity: boolean): string | null {
  if (!Number.isFinite(value)) return null;
  if (like.includes('\\pi')) {
    const part = asFraction(value / Math.PI, 200);
    if (!part) return null;
    if (!isQuantity || like.includes('\\frac')) return piTimes(part.n, part.d);
    const shown = text(part);
    return shown === '1' ? '\\pi' : shown === '-1' ? '-\\pi' : `${shown}\\pi`;
  }
  if (isQuantity && (Number(value.toPrecision(5)) === Number(value.toPrecision(12)) || Math.abs(value) >= 1e5)) {
    return Number(value.toPrecision(4)) === Number(value.toPrecision(12)) || Number.isInteger(value) ? text(value) : null;
  }
  if (!isQuantity && like.includes('.')) return Number(value.toFixed(4)) === Number(value.toPrecision(12)) ? text(value) : null;
  const part = asFraction(value, isQuantity ? 60 : 2000);
  // A quantity with an odd fraction or a root stands out beside a decimal number.
  if (part) return isQuantity && part.d !== 3 && !like.includes('\\frac') ? null : `${part}`;
  if (isQuantity && !like.includes('\\sqrt')) return null;
  const square = asFraction(value * value, 400);
  return square && square.n < 1e6 ? `${value < 0 ? '-' : ''}${rootOf(square)}` : null;
}

const NUMBER = /\\frac\{(\d+)\}\{(\d+)\}|(?:(\d+(?:\.\d+)?)(?:\\times)?)?10\^\{(-?\d+)\}|\d+(?:\.\d+)?/g;

/** The numbers of a question, without the ones that come twice and without the signs. */
export function numbersIn(question: string): number[] {
  const { text: words, figures } = splitFigures(question);
  const plain = [words, ...figures.map((mark) => mark.replace(/^\[figure:\S+|\]/g, ''))].join(' ')
    .replace(/\\mathrm\{[^}]*\}|\\frac\{\d*\\pi\}\{\d+\}|\d*\\pi/g, ' ').replace(/(?<=[a-zA-Z}])\^\{?\d\}?/g, ' ').replace(/(?<=[a-zA-Z])_\d/g, ' ').replace(/\d+(?:\.\d+)?\^\\circ/g, ' ');
  const found = [...plain.matchAll(NUMBER)].map(([all, top, bottom, front, power]) =>
    power !== undefined ? Number(front ?? 1) * 10 ** Number(power) : top ? Number(top) / Number(bottom) : Number(all));
  return [...new Set(found)].filter((value) => value && value !== 1);
}

/** A number of the question with its power in a product. `shift` is for a counted number, as in n-1. */
interface Factor {
  value: number;
  power: number;
  shift: number;
}
interface Product {
  constant: number;
  factors: Factor[];
  value: number;
  cost: number;
}

const POWERS: [power: number, shift: number, cost: number][] = [[0, 0, 0], [1, 0, 0.1], [-1, 0, 0.2], [2, 0, 0.7], [-2, 0, 0.9]];
const COUNTED: typeof POWERS = [[1, -1, 0.9], [1, 1, 1.1]];
/** The price of a number that a formula leaves out. */
const UNUSED = 0.9;

const factorValue = ({ value, power, shift }: Factor) => (value + shift) ** power;
const productValue = (constant: number, factors: Factor[]) => factors.reduce((all, factor) => all * factorValue(factor), constant);

function products(numbers: number[], constants: [number, number][], isCounted: boolean): Product[] {
  let all: Omit<Product, 'constant' | 'value'>[] = [{ factors: [], cost: 0 }];
  for (const value of numbers) {
    const ways = isCounted && Number.isInteger(value) && value > 1 && value < 100 ? [...POWERS, ...COUNTED] : POWERS;
    all = all.flatMap(({ factors, cost }) => ways.map(([power, shift, price]) => (
      { factors: power ? [...factors, { value, power, shift }] : factors, cost: cost + price }
    )));
  }
  return all.filter(({ factors }) => factors.length).flatMap(({ factors, cost }) =>
    constants.map(([constant, price]) => ({ constant, factors, cost: cost + price, value: productValue(constant, factors) })));
}

/** A formula with the numbers of the question: one product, its root, or the sum of two. */
interface Formula {
  terms: [Product] | [Product, Product];
  sign: 1 | -1;
  isRoot: boolean;
  cost: number;
}

const unused = (numbers: number[], ...terms: Product[]) =>
  numbers.filter((value) => !terms.some(({ factors }) => factors.some((factor) => factor.value === value))).length * UNUSED;
const keyOf = (value: number) => value.toPrecision(8);

/** The simplest formulas that give `target` from the numbers of the question. */
function formulasFor(target: number, all: number[], isCounted: boolean, scales: number[]): Formula[] {
  const numbers = all.slice(0, 5);
  const constants: [number, number][] = [[1, 0], [0.5, 0.3], [2, 0.4], [4, 0.9], [0.25, 0.9], [3, 1.1], [1 / 3, 1.1], ...scales.map((scale): [number, number] => [scale, 0.6])];
  const found: Formula[] = [];
  for (const product of products(numbers, constants, isCounted)) {
    const cost = product.cost + unused(numbers, product);
    if (isClose(product.value, Math.abs(target))) found.push({ terms: [product], sign: 1, isRoot: false, cost });
    else if (isClose(product.value, target * target)) found.push({ terms: [product], sign: 1, isRoot: true, cost: cost + 0.3 });
  }
  const few = products(numbers.slice(0, 4), [[1, 0], [0.5, 0.3], [2, 0.5]], isCounted).filter(({ factors }) => factors.length <= 3);
  const byValue = new Map<string, Product>();
  for (const product of few) {
    const known = byValue.get(keyOf(product.value));
    if (!known || known.cost > product.cost) byValue.set(keyOf(product.value), product);
  }
  for (const [wanted, isRoot] of [[Math.abs(target), false], [target * target, true]] as const) {
    for (const first of byValue.values()) {
      for (const sign of [1, -1] as const) {
        const second = byValue.get(keyOf(sign * (wanted - first.value)));
        if (!second || first === second) continue;
        found.push({ terms: [first, second], sign, isRoot, cost: 0.8 + first.cost + second.cost + unused(numbers, first, second) + (isRoot ? 0.5 : 0) });
      }
    }
  }
  return found.sort((a, b) => a.cost - b.cost).slice(0, 2);
}

/** What somebody does wrong in a product: the constant, a square, a division, or a number that is left out. */
function slipsOf({ constant, factors }: Product): number[] {
  const others = constant === 0.5 ? [1, 2] : constant === 2 ? [1, 0.5] : constant === 1 ? [0.5, 2] : [1, constant * 10, constant / 10];
  const changed = (place: number, power: number, shift = 0) =>
    productValue(constant, factors.map((factor, at) => (at === place ? { ...factor, power, shift } : factor)));
  const by = (wanted: (factor: Factor) => boolean, change: (place: number, factor: Factor) => number) =>
    factors.flatMap((factor, place) => (wanted(factor) ? [change(place, factor)] : []));
  return [
    ...by(({ shift }) => shift !== 0, (place) => changed(place, 1)),
    ...by(({ shift }) => shift !== 0, (place, { shift }) => changed(place, 1, -shift)),
    ...by(({ power }) => Math.abs(power) === 2, (place, { power }) => changed(place, power / 2)),
    ...others.slice(0, 1).map((other) => productValue(other, factors)),
    ...(factors.length > 1 ? by(({ power }) => Math.abs(power) === 1, (place, { power }) => changed(place, -power)) : []),
    ...others.slice(1).map((other) => productValue(other, factors)),
    ...(factors.length > 1 ? by(({ shift }) => !shift, (place) => changed(place, 0)) : []),
    ...by(({ power, shift }) => power === 1 && !shift, (place) => changed(place, 2)),
  ];
}

function slipsOfFormula({ terms: [first, second], sign, isRoot }: Formula): number[] {
  const total = (a: number, b: number) => a + sign * b;
  const values = second
    ? [first.value - sign * second.value, ...slipsOf(second).slice(0, 3).map((value) => total(first.value, value)),
      ...slipsOf(first).slice(0, 3).map((value) => total(value, second.value)), first.value, second.value]
    : slipsOf(first);
  return isRoot ? [...values.slice(0, 3).map((value) => Math.sqrt(Math.abs(value))), first.value + (second ? sign * second.value : 0), ...values.slice(3).map((value) => Math.sqrt(Math.abs(value)))] : values;
}

/** What the numbers of a question give when the right answer is 0. */
const ofZero = (numbers: number[]) => [...numbers, ...numbers.slice(1).flatMap((value) => [numbers[0] * value, Math.abs(numbers[0] - value), numbers[0] + value]), ...numbers.map((value) => value / 2)];

/**
 * The wrong values that somebody gets from the numbers of a question, the likely ones first. They come
 * from the formula that gives the right value, with one step of it done wrong.
 */
export function wrongValues(target: number, question: string, note: string, profile: Profile, isQuantity: boolean): number[] {
  const hasPi = isQuantity && /\\pi/.test(question + note);
  const scales = [...(isQuantity ? [0.01, 100, 0.001, 1000] : []), ...(hasPi ? [Math.PI, 2 * Math.PI, 1 / Math.PI] : [])];
  const asked = numbersIn(question);
  // With one number in the question, the rule has the other one, as the 273 of a temperature.
  const numbers = asked.length < 2 ? [...new Set([...asked, ...numbersIn(note)])].slice(0, 4) : asked;
  const slips = target ? formulasFor(target, numbers, !isQuantity, scales).flatMap((formula) => slipsOfFormula(formula).map((value) => (target < 0 ? -value : value))) : [];
  const near = Number.isInteger(target) && Math.abs(target) < 20
    ? [target + 1, target - 1, target + 2, target - 2, target * 2, target / 2, target + 3]
    : [target * 2, target / 2, target * 4, target / 4, target * 3, target / 3, target * 1.5];
  const all = [...(profile.isPositive ? [] : [-target]), ...slips, ...(target ? [] : ofZero(numbers)), ...near];
  const isLikely = (value: number) => {
    const size = Math.abs(value);
    if (profile.isPositive && value < 0) return false;
    if (profile.isPart && size > 1 + 1e-9) return false;
    if (!size) return !profile.isPositive;
    return size <= Math.max(profile.most * 5, 10 * Math.abs(target)) && size >= Math.min(profile.least / 5, Math.abs(target) / 20 || Infinity);
  };
  const isOdd = (value: number) => profile.isWhole && !Number.isInteger(Number(value.toPrecision(10)));
  const likely = all.filter(isLikely);
  return [...likely.filter((value) => !isOdd(value)), ...likely.filter(isOdd)];
}
