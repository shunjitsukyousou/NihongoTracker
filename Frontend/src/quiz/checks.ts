import { keyboardForm } from '../utils/mathText';
import { factorCount, isExpanded, readExpression, valueOf, variablesOf, type Expression, type Values } from './expression';

/**
 * How the answer to a generated problem is compared. A card of a deck has none, because its owner
 * can ask for one of two equal forms.
 * - `value`: an equal value or an equal equation, in any form.
 * - `expanded` and `factored`: an equal value in this form.
 * - `list`: the same values in any order, as "2, 5", "x=5 or x=2", or "±3".
 * - `tuple`: the same values in this order, as a point.
 * - `set`: the same real numbers, as an interval or as an inequality.
 */
export type Check = 'value' | 'expanded' | 'factored' | 'list' | 'tuple' | 'set';

const POWERS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** One form of the signs that a keyboard, LaTeX, and an input method have. */
const readable = (text: string) =>
  keyboardForm(
    text
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (digits) => `^${[...digits].map((digit) => POWERS.indexOf(digit)).join('')}`)
      .normalize('NFKC')
      .replace(/[−–]/g, '-')
      .replace(/[×·⋅]/g, '*')
      .replace(/÷/g, '/')
      .replace(/、/g, ',')
      .replace(/或者?/g, ' or ')
      .replace(/[且和]/g, ' and '),
    true,
  )
    .replace(/\+\s*\/?\s*-(?=\s*[\da-z(])/gi, (sign) => (/\s/.test(sign) && !sign.includes('/') ? sign : '±'))
    .trim();

const EPSILON = 1e-9;
const isClose = (a: number, b: number) => Number.isFinite(b) && Math.abs(a - b) <= EPSILON * Math.max(1, Math.abs(b));

/** Fixed places, so the same answer always has the same result. */
const PLACES = Array.from({ length: 16 }, (_, place): Values => {
  const [low, high] = [[0.15, 0.85], [1.2, 3.1], [-2.5, -0.3], [12, 20]][place % 4];
  return (name) => {
    // An index of a sequence is a whole number.
    if (name === 'n' || name === 'k') return place + 1;
    const part = (name.charCodeAt(0) * 0.618034 + name.length * 0.27 + place * 0.754878) % 1;
    return low + (high - low) * part;
  };
});

/** The values of some expressions at each place where all of them have one. */
function valuesAt(...expressions: Expression[]) {
  const rows = PLACES.map((values) => expressions.map((expression) => valueOf(expression, values)));
  return rows.filter((row) => row.every(Number.isFinite));
}

function hasSameValue(a: Expression, b: Expression) {
  const rows = valuesAt(a, b);
  return rows.length > 1 && rows.every(([left, right]) => isClose(left, right));
}

const minus = (left: Expression, right: Expression): Expression => ({ kind: '+', left, right: { kind: 'negative', of: right } });

/** The two sides of an equation, or the one expression. */
function sidesOf(text: string): Expression[] | null {
  const sides = text.split('=').map(readExpression);
  return sides.length <= 2 && sides.every((side) => side !== null) ? sides : null;
}

/** Whether a number times one equation gives the other, as 2x+2y=6 and y=3-x. */
function isSameEquation([a, b]: Expression[], [c, d]: Expression[]) {
  const rows = valuesAt(minus(a, b), minus(c, d));
  const largest = rows.reduce((best, row) => (Math.abs(row[1]) > Math.abs(best[1]) ? row : best), [0, 0]);
  if (rows.length < 2 || !largest[0] || !largest[1]) return false;
  return rows.every(([left, right]) => isClose(left * largest[1], right * largest[0]));
}

/** Takes the name off "a_5 = 12" and "f(x) = 2x". */
export const withoutName = (text: string) => text.replace(/^\s*[a-z]+(?:_?\w|_?\(\w+\)|\([a-z]\))?\s*=\s*(?=[^=]+$)/i, '');

function isSameValue(typed: string, answer: string) {
  const wanted = sidesOf(answer);
  const given = sidesOf(typed);
  if (wanted?.length === 2) {
    if (given?.length === 2) return isSameEquation(given, wanted);
    // "2x+3" is enough for "y=2x+3".
    return given?.length === 1 && wanted[0].kind === 'variable' && hasSameValue(given[0], wanted[1]);
  }
  const [left, right] = [readExpression(withoutName(typed)), readExpression(answer)];
  return left !== null && right !== null && hasSameValue(left, right);
}

function hasForm(typed: string, answer: string, isRightForm: (typed: Expression, answer: Expression) => boolean) {
  const [left, right] = [readExpression(typed), readExpression(answer)];
  return left !== null && right !== null && hasSameValue(left, right) && isRightForm(left, right);
}

/** Splits at the commas that are not in brackets. */
function parts(text: string): string[] {
  const found = [''];
  let depth = 0;
  for (const letter of text) {
    if ('([{'.includes(letter)) depth += 1;
    else if (')]}'.includes(letter)) depth -= 1;
    if (!depth && (letter === ',' || letter === ';')) found.push('');
    else found[found.length - 1] += letter;
  }
  return found.map((part) => part.trim());
}

/** The text in the brackets around all of it. */
function inside(text: string) {
  const trimmed = text.trim();
  const pair = trimmed[0] + trimmed[trimmed.length - 1];
  if (!['()', '[]', '{}', '<>'].includes(pair)) return null;
  const inner = trimmed.slice(1, -1);
  let depth = 0;
  for (const letter of inner) {
    if (letter === pair[0]) depth += 1;
    else if (letter === pair[1] && (depth -= 1) < 0) return null;
  }
  return inner;
}

const NOTHING = /^(?:none|no solutions?|empty|empty set|varnothing|emptyset|∅|无|无解|空集|没有|\{\s*\})$/i;

function tupleOf(text: string): Expression[] | null {
  const inner = inside(text);
  const values = parts(inner !== null && parts(inner).length > 1 ? inner : text).map((part) => readExpression(withoutName(part)));
  return values.every((value) => value !== null) ? values : null;
}

const isSameTuple = (a: Expression[], b: Expression[]) => a.length === b.length && a.every((value, place) => hasSameValue(value, b[place]));

function listOf(text: string): Expression[][] | null {
  if (NOTHING.test(text)) return [];
  const inner = /^\s*\{/.test(text) ? (inside(text) ?? text) : text;
  const items = parts(inner.replace(/\b(?:or|and)\b/gi, ','))
    .filter(Boolean)
    .flatMap((part) => (part.includes('±') ? [part.replace(/±/g, '+'), part.replace(/±/g, '-')] : [part]));
  const read = items.map((item) => tupleOf(withoutName(item)));
  if (!read.length || read.some((item) => item === null)) return null;
  const found: Expression[][] = [];
  for (const item of read as Expression[][]) if (!found.some((other) => isSameTuple(other, item))) found.push(item);
  return found;
}

function isSameList(typed: string, answer: string) {
  const [a, b] = [listOf(typed), listOf(answer)];
  return a !== null && b !== null && a.length === b.length && a.every((item) => b.some((other) => isSameTuple(item, other)));
}

/** A set of real numbers: which ones it has, and the places where this changes. */
interface RealSet {
  has: (value: number) => boolean;
  ends: number[];
}

const noNames: Values = () => NaN;

function endOf(text: string): number | null {
  const word = text.replace(/\s+/g, '').toLowerCase();
  if (/^\+?(?:infinity|infty|inf|oo)$/.test(word)) return Infinity;
  if (/^-(?:infinity|infty|inf|oo)$/.test(word)) return -Infinity;
  const value = readExpression(text);
  if (!value || variablesOf(value).length) return null;
  const result = valueOf(value, noNames);
  return Number.isFinite(result) ? result : null;
}

const joined = (sets: RealSet[], isAll: boolean): RealSet => ({
  has: (value) => (isAll ? sets.every((set) => set.has(value)) : sets.some((set) => set.has(value))),
  ends: sets.flatMap(({ ends }) => ends),
});

/** An interval. The brackets of "]2, 5[" are open, as some countries write them. */
function intervalOf(text: string): RealSet | null {
  if (!/^[[(\]].*[\])[]$/s.test(text)) return null;
  const between = parts(text.slice(1, -1));
  if (between.length !== 2) return null;
  const [low, high] = between.map(endOf);
  if (low === null || high === null || low > high) return null;
  const [hasLow, hasHigh] = [text.startsWith('['), text.endsWith(']')];
  return {
    has: (value) => (isClose(value, low) ? hasLow : value > low) && (isClose(value, high) ? hasHigh : value < high),
    ends: [low, high].filter(Number.isFinite),
  };
}

type Relation = '<' | '>' | '<=' | '>=' | '!=' | '=';

const holds = (relation: Relation, a: number, b: number) => {
  if (isClose(a, b)) return ['<=', '>=', '='].includes(relation);
  if (relation === '!=') return true;
  return relation === '=' ? false : relation.startsWith('<') === a < b;
};

/** An inequality such as "x<2" or "1<x<=5". */
function inequalityOf(text: string): RealSet | null {
  const pieces = text.split(/(<=|>=|!=|<|>|=)/).map((piece) => piece.trim());
  if (pieces.length !== 3 && pieces.length !== 5) return null;
  const sides = pieces.filter((_, place) => place % 2 === 0).map((side) => (/^[a-z]$/i.test(side) && side !== 'e' ? 'name' : endOf(side)));
  const relations = pieces.filter((_, place) => place % 2 === 1) as Relation[];
  if (sides.includes(null) || sides.filter((side) => side === 'name').length !== 1) return null;
  return {
    has: (value) =>
      relations.every((relation, place) => {
        const [left, right] = [sides[place], sides[place + 1]].map((side) => (side === 'name' ? value : (side as number)));
        return holds(relation, left, right);
      }),
    ends: sides.filter((side): side is number => typeof side === 'number' && Number.isFinite(side)),
  };
}

/** Reads an interval, an inequality, or some of them with "or". */
export function readSet(input: string): RealSet | null {
  const builder = /^\{\s*[a-z]\s*(?:\||:)(.*)\}$/is.exec(input.trim());
  const text = (builder ? builder[1] : input).trim();
  if (NOTHING.test(text)) return { has: () => false, ends: [] };
  if (/^(?:r|ℝ|all|all reals|all real numbers|reals|实数|实数集|全体实数)$/i.test(text)) return { has: () => true, ends: [] };
  const sets = text.split(/\s*(?:∪|\bor\b|\bcup\b|(?<=[\])[])\s*(?:cup|u)\s*(?=[[(\]]))\s*/i).map((part) => {
    const interval = intervalOf(part);
    if (interval) return interval;
    const all = part.split(/\s*(?:,|;|\band\b)\s*/i).flatMap((piece) => {
      const both = piece.includes('±') ? [piece.replace('±', ''), piece.replace('±', '-')] : [piece];
      return both.map(inequalityOf);
    });
    return all.every((set) => set !== null) ? joined(all, true) : null;
  });
  return sets.every((set) => set !== null) ? joined(sets, false) : null;
}

function isSameSet(typed: string, answer: string) {
  const [a, b] = [readSet(typed), readSet(answer)];
  if (!a || !b) return false;
  const ends = [...new Set([...a.ends, ...b.ends, 0])].sort((x, y) => x - y);
  const places = ends.flatMap((end, place) => [end, place + 1 < ends.length ? (end + ends[place + 1]) / 2 : end + 1]);
  return [ends[0] - 1, ...places].every((value) => a.has(value) === b.has(value));
}

/** Compares a typed answer with the answer of a generated problem, by what both mean. */
export function passes(check: Check, typed: string, answer: string): boolean {
  const [a, b] = [readable(typed), readable(answer)];
  if (check === 'value') return isSameValue(a, b);
  if (check === 'expanded') return hasForm(a, b, isExpanded);
  if (check === 'factored') return hasForm(a, b, (left, right) => factorCount(left) >= factorCount(right));
  if (check === 'list') return isSameList(a, b);
  if (check === 'set') return isSameSet(a, b);
  const [left, right] = [tupleOf(a), tupleOf(b)];
  return left !== null && right !== null && isSameTuple(left, right);
}
