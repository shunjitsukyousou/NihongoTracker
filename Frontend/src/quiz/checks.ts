import { keyboardForm } from '../utils/mathText';
import { readUnit, splitUnit } from './units';
import { factorCount, isExpanded, readExpression, termCount, valueOf, variablesOf, type Expression, type Values } from './expression';

/**
 * How the answer to a generated problem is compared. A card of a deck has none, because its owner
 * can ask for one of two equal forms.
 * - `value`: an equal value or an equal equation, in any form.
 * - `expanded` and `factored`: an equal value in this form.
 * - `reduced`: an equal value as one fraction without a common factor, as "(x+2)/(x-3)".
 * - `list`: the same values in any order, as "2, 5", "x=5 or x=2", or "±3".
 * - `tuple`: the same values in this order, as a point.
 * - `set`: the same real numbers, as an interval or as an inequality.
 * - `parts`: more than one answer, as a point and a number. With a name for each, the order is free.
 * - `condition`: a condition with some letters, as "m>n>0", that holds for the same values.
 * - `vector`: the same vector from vectors between points, as "2/3 OA + 1/3 OB".
 * - `quantity`: an equal number with or without its unit, as "54 km/h" for 15 m/s. It can be rounded to three digits.
 * - `ratio`: the same ratio, as "2:6" for 1:3.
 * - `periodic`: the same numbers or intervals for all whole k, as "5pi/6+2kpi" with each other start.
 * - `letters`: the same letters in any order, as the names of points.
 */
export type Check = 'value' | 'expanded' | 'factored' | 'reduced' | 'list' | 'tuple' | 'set' | 'parts' | 'condition' | 'vector' | 'quantity' | 'ratio' | 'letters' | 'periodic';

const POWERS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Writes small raised digits with ^. Their minus becomes a normal one in NFKC, so do this before it. */
export const raised = (text: string) =>
  text.replace(/([⁺⁻]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, sign: string, digits: string) =>
    `^${sign === '⁻' ? '-' : ''}${[...digits].map((digit) => POWERS.indexOf(digit)).join('')}`);

/** The letter x as a multiplication sign, which only a power of ten shows. */
export const timesTen = (text: string) => text.replace(/(?<=\d)\s*x\s*(?=10\s*\^)/gi, '*');

/** Takes the commas out of "40,000". A list can have the same text, so use it only for one number. */
const withoutGroups = (text: string) => text.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (digits) => digits.replace(/,/g, ''));

/** "1 1/2" is one and a half, and not a product. */
const withMixed = (text: string) =>
  text.replace(/(?<![\d.^/*_])(\d+)\s+(\d+)\/(\d+)(?![\d.])/g, (all, whole, top, bottom) => (Number(top) < Number(bottom) ? `(${whole}+${top}/${bottom})` : all));

/** The words of an input method for a sign. The longer ones come first. */
const WORDS: [RegExp, string][] = [
  [/大于(?:或)?等于|不小于/g, '>='], [/小于(?:或)?等于|不大于/g, '<='], [/不等于/g, '!='],
  [/大于/g, '>'], [/小于/g, '<'], [/等于/g, '='], [/根号/g, 'sqrt'], [/(?<=\d)\s*度/g, '°'],
];

/** One form of the signs that a keyboard, LaTeX, and an input method have. */
const readable = (text: string) =>
  keyboardForm(
    WORDS.reduce((all, [word, sign]) => all.replace(word, sign), withMixed(timesTen(raised(text).normalize('NFKC'))))
      .replace(/[−–]/g, '-')
      .replace(/[×·⋅]/g, '*')
      .replace(/÷/g, '/')
      .replace(/∛/g, 'cbrt')
      .replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)')
      // The base of a logarithm without its _, as in log2(x).
      .replace(/(?<![a-z])log(\d+)(?:\s*(?=\()|\s+(?=[\da-z]))/gi, 'log_$1 ')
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

/** The letters of a point in their order, so "y=2, x=1" is (1,2). */
const COORDINATES = /^\s*(x|y|z|rho|theta)\s*=/i;

function tupleOf(text: string): Expression[] | null {
  const read = (part: string) => {
    const inner = inside(part);
    return inner !== null && parts(inner).length > 1 ? parts(inner) : null;
  };
  // A point can have its name, as D(1,-2).
  const pieces = read(text) ?? read(text.replace(/^[\p{Script=Han}:\s]*(?:[a-z]{1,2}\d?'?)?\s*=?\s*(?=\()/iu, '')) ?? parts(text);
  const names = pieces.map((piece) => COORDINATES.exec(piece)?.[1].toLowerCase());
  const areNamed = pieces.length > 1 && !names.includes(undefined) && new Set(names).size === names.length;
  const places = pieces.map((_, place) => place);
  if (areNamed) places.sort((a, b) => names[a]!.localeCompare(names[b]!));
  const values = places.map((place) => readExpression(withoutName(pieces[place])));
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

/** All numbers where one of the sets can change, and one between each two of them. */
function placesOf(...sets: RealSet[]) {
  const ends = [...new Set([...sets.flatMap((set) => set.ends), 0])].sort((x, y) => x - y);
  const places = ends.flatMap((end, place) => [end, place + 1 < ends.length ? (end + ends[place + 1]) / 2 : end + 1]);
  return [ends[0] - 1, ...places];
}

/** Reads an interval, an inequality, or some of them with "or". */
export function readSet(input: string): RealSet | null {
  const builder = /^\{\s*[a-z]\s*(?:\||:)(.*)\}$/is.exec(input.trim());
  const text = (builder ? builder[1] : input).trim().replace(/^[a-z]\s*(?:∈|in)\s*/i, '');
  if (NOTHING.test(text)) return { has: () => false, ends: [] };
  if (/^(?:r|ℝ|all|all reals|all real numbers|reals|实数|实数集|全体实数)$/i.test(text)) return { has: () => true, ends: [] };
  const sets = text.split(/\s*(?:∪|\bor\b|\bcup\b|(?<=[\])[])\s*(?:cup|u)\s*(?=[[(\]]))\s*/i).map((part) => {
    const interval = intervalOf(part);
    if (interval) return interval;
    const all = part.split(/\s*(?:,|;|\band\b)\s*/i).flatMap((piece) => {
      const both = piece.includes('±') ? [piece.replace('±', ''), piece.replace('±', '-')] : [piece];
      return both.map(inequalityOf);
    });
    if (!all.every((set) => set !== null)) return null;
    const both = joined(all, true);
    // Nobody means the empty set with "x<-2, x>3". The word "and" says so.
    return !/\band\b/i.test(part) && placesOf(both).every((value) => !both.has(value)) ? joined(all, false) : both;
  });
  return sets.every((set) => set !== null) ? joined(sets, false) : null;
}

function isSameSet(typed: string, answer: string) {
  const [a, b] = [readSet(typed), readSet(answer)];
  if (!a || !b) return false;
  return placesOf(a, b).every((value) => a.has(value) === b.has(value));
}

/** One of the answers, with the name before it. Chinese words such as "圆心" are no name. */
function namedPart(part: string) {
  const text = part.replace(/^[\p{Script=Han}:\s]+/u, '');
  const [, name, value] = /^([a-z]_?\(?\w*\)?)\s*=\s*([^=]+)$/i.exec(text) ?? [];
  return name ? { name: name.replace(/[_()]/g, '').toLowerCase(), value } : { name: null, value: text };
}

function isSamePart(typed: string, answer: string) {
  if (answer.startsWith('[') || answer.includes('infinity')) return isSameSet(typed, answer);
  if (parts(inside(answer) ?? '').length < 2) return isSameValue(typed, answer);
  const [left, right] = [tupleOf(typed), tupleOf(answer)];
  return left !== null && right !== null && isSameTuple(left, right);
}

function hasSameParts(typed: string, answer: string) {
  const [given, wanted] = [typed, answer].map((text) => parts(text.replace(/\band\b/g, ',')).filter(Boolean).map(namedPart));
  if (given.length !== wanted.length) return false;
  const areNamed = [...given, ...wanted].every(({ name }) => name) && wanted.every(({ name }) => given.some((part) => part.name === name));
  return wanted.every((part, place) => {
    const other = areNamed ? given.find(({ name }) => name === part.name)! : given[place];
    return isSamePart(other.value, part.value);
  });
}

/** The values that a letter of a condition takes. They have both signs, zero, and equal ones. */
const TRIED = [-2, -1, 0, 1, 2];

/** Reads a condition with one or two letters, or gives null when it is none. */
function conditionOf(text: string): ((values: Values) => boolean) | null {
  const choices = text.split(/\bor\b/i).map((choice) =>
    choice.split(/,|;|\band\b/i).filter((piece) => piece.trim()).map((piece) => {
      const pieces = piece.split(/(<=|>=|!=|<|>|=)/);
      const sides = pieces.filter((_, place) => place % 2 === 0).map(readExpression);
      if (sides.length < 2 || sides.some((side) => side === null)) return null;
      const relations = pieces.filter((_, place) => place % 2 === 1) as Relation[];
      return (values: Values) => {
        const found = sides.map((side) => valueOf(side!, values));
        return found.every(Number.isFinite) && relations.every((relation, place) => holds(relation, found[place], found[place + 1]));
      };
    }),
  );
  if (choices.some((all) => !all.length || all.some((piece) => piece === null))) return null;
  return (values) => choices.some((all) => all.every((piece) => piece!(values)));
}

function isSameCondition(typed: string, answer: string) {
  const [a, b] = [conditionOf(typed), conditionOf(answer)];
  if (!a || !b) return false;
  return TRIED.every((m) =>
    TRIED.every((n) => {
      const values: Values = (name) => ({ m, n })[name.toLowerCase()] ?? NaN;
      return a(values) === b(values);
    }),
  );
}

/** Writes the vector OA as A-O, so that AO, OB+BA, and each other form have their right value. */
const fromPoints = (text: string) =>
  text
    .replace(/overrightarrow|vec|向量/gi, '')
    .replace(/(?<![a-z])([a-z])([a-z])(?![a-z])/gi, (_, from: string, to: string) => `(${to.toUpperCase()}-${from.toUpperCase()})`);

/** The unit of an answer, which is in \\mathrm. An angle has only its mark. */
function unitOf(answer: string) {
  if (/\^\\circ\$?$/.test(answer)) return readUnit('°');
  const name = /\\mathrm\{(.*)\}\$?$/.exec(answer)?.[1];
  return name ? readUnit(name.replace(/\\cdot\s*/g, '*').replace(/\\Omega/g, 'Ω').replace(/\\mu\s*/g, 'μ')) : null;
}

function numberOf(text: string) {
  const value = readExpression(readable(text.replace(/(\d)e([+-]?\d+)/gi, '$1*10^($2)')));
  return value && !variablesOf(value).length ? valueOf(value, noNames) : NaN;
}

/** Half of the last place of a decimal number with three digits or more, as 0.0005 for "0.333". */
function roundingOf(text: string) {
  const [, digits, decimals = '', power] = /^[+-]?(\d+(?:\.(\d+))?)(?:e([+-]?\d+))?$/i.exec(text.trim()) ?? [];
  if (!digits || digits.replace('.', '').replace(/^0+/, '').length < 3) return 0;
  return 0.5 * 10 ** (Number(power ?? 0) - decimals.length);
}

/** Writes a power of ten as e, as 3e-5 for "3x10^-5" and "3×10⁻⁵". */
const withPower = (text: string) =>
  timesTen(text).replace(/(?<=\d)\s*[*×·⋅]\s*10\s*\^\s*(?:\(\s*([-+]?\d+)\s*\)|([-+]?\d+))/g, (_, inBrackets?: string, plain?: string) => `e${inBrackets ?? plain}`);

const quantityText = (typed: string) => raised(typed).normalize('NFKC').replace(/[−–]/g, '-');

function isSameQuantity(typed: string, answer: string) {
  const unit = unitOf(answer);
  const wanted = numberOf(`$${answer.replace(/\$/g, '').replace(/(?:\\,)?\\mathrm\{.*\}$|\^\\circ$/, '')}$`);
  const plain = withPower(withoutGroups(quantityText(typed))).replace(/^.*[=≈约]/, '').replace(/[个倍]\s*$/, '');
  const percent = /^(.*)%\s*$/.exec(plain)?.[1];
  const given = percent === undefined ? splitUnit(plain) : { number: percent, unit: null };
  if (percent !== undefined && unit) return false;
  if (given.unit && given.unit[0] !== unit?.[0]) return false;
  const size = percent !== undefined ? 0.01 : given.unit && unit ? given.unit[1] / unit[1] : 1;
  const value = numberOf(given.number) * size;
  return isClose(value, wanted) || Math.abs(value - wanted) <= roundingOf(given.number) * size * (1 + EPSILON);
}

/** Some quantities in the order that the question gives. */
function hasSameQuantities(typed: string, answer: string) {
  const text = quantityText(typed).replace(/[、和;]/g, ',');
  const wanted = answer.replace(/\$/g, '').replace(/\\,/g, '').split(',').filter((part) => part.trim());
  // Only spaces can also be between the quantities, as in "17 m 5 m".
  const ways = [text.split(','), withoutGroups(text).split(','), text.split(/\s+(?=[-+.\d])/)].map((way) => way.filter((part) => part.trim()));
  return ways.some((given) => given.length === wanted.length && wanted.every((part, place) => isSameQuantity(given[place], part)));
}

function isSameRatio(typed: string, answer: string) {
  const [a, b] = [typed, answer].map((text) => text.replace(/\$/g, '').normalize('NFKC').split(/[:/比]/).map(numberOf));
  // "1.5" is the same as 3:2.
  const given = a.length === 1 && b.length === 2 ? [a[0], 1] : a;
  return given.length === b.length && given.every((value, place) => value !== 0 && isClose(value * b[0], given[0] * b[place]));
}

/** The values of k, and the numbers that are compared. No multiple of pi/12 is near this limit. */
const WHOLE = Array.from({ length: 401 }, (_, place) => place - 200);
const FAR = 12.1;

/** The numbers, or the intervals with their brackets, that a text with k has between the limits. */
function repeatedOf(input: string): Set<string> | null {
  const text = input.replace(/[,(]?\s*\b[kn]\s*(?:∈|in\b)\s*(?:Z|ℤ)\s*\)?/gi, '').trim();
  const pieces = text.split(/\s*(?:∪|\bor\b|\band\b|\bcup\b)\s*/i).flatMap((piece) => {
    const isOne = /^[[(].*[\])]$/s.test(piece) && parts(piece.slice(1, -1)).length === 2;
    return isOne ? [piece] : parts(piece);
  }).filter(Boolean);
  const found = new Set<string>();
  for (const piece of pieces.flatMap((each) => (each.includes('±') ? [each.replace('±', '+'), each.replace('±', '-')] : [each]))) {
    const between = /^([^<>=]+)(<=?)\s*x\s*(<=?)([^<>=]+)$/i.exec(piece);
    const isOne = /^[[(].*[\])]$/s.test(piece) && parts(piece.slice(1, -1)).length === 2;
    const ends = between ? [between[1], between[4]] : isOne ? parts(piece.slice(1, -1)) : [piece.replace(/^\s*x\s*=/i, '')];
    const marks = between ? `${between[2] === '<' ? '(' : '['}${between[3] === '<' ? ')' : ']'}` : isOne ? piece[0] + piece[piece.length - 1] : '';
    const read = ends.map(readExpression);
    if (!read.length || read.some((end) => end === null || variablesOf(end).some((name) => !/^[kn]$/i.test(name)))) return null;
    for (const k of WHOLE) {
      const values = read.map((end) => valueOf(end!, () => k));
      if (!values.every(Number.isFinite) || (values.length === 2 && values[0] >= values[1])) return null;
      if (Math.abs(values[0]) < FAR) found.add(marks + values.map((value) => (Math.round(value * 1e6) / 1e6 || 0).toFixed(6)).join(' '));
    }
  }
  return found;
}

function isSameRepeated(typed: string, answer: string) {
  const [a, b] = [repeatedOf(typed), repeatedOf(answer)];
  return a !== null && b !== null && a.size === b.size && [...a].every((value) => b.has(value));
}

const lettersOf = (text: string) => (text.toLowerCase().match(/[a-z]/g) ?? []).sort().join('');

/** Compares a typed answer with the answer of a generated problem, by what both mean. */
export function passes(check: Check, typed: string, answer: string): boolean {
  if (check === 'quantity') return isSameQuantity(typed, answer);
  if (check === 'ratio') return isSameRatio(typed, answer);
  const [a, b] = [readable(typed), readable(answer)];
  if (check === 'value') return isSameValue(withoutGroups(a), b);
  // More terms than the answer has are terms that can still be added.
  if (check === 'expanded') return hasForm(a, b, (left, right) => isExpanded(left) && termCount(left) <= termCount(right));
  if (check === 'factored') return hasForm(a, b, (left, right) => factorCount(left) >= factorCount(right));
  // A factor that is still in both parts, and a sum of fractions, have more letters or more terms.
  if (check === 'reduced') return hasForm(a, b, (left, right) => termCount(left) <= termCount(right) && variablesOf(left).length <= variablesOf(right).length);
  if (check === 'list') return isSameList(a, b);
  if (check === 'set') return isSameSet(a, b);
  if (check === 'parts') return answer.includes('\\mathrm') ? hasSameQuantities(typed, answer) : hasSameParts(a, b);
  if (check === 'condition') return isSameCondition(a, b);
  if (check === 'vector') return isSameValue(fromPoints(a), fromPoints(b));
  if (check === 'periodic') return isSameRepeated(a, b);
  if (check === 'letters') return lettersOf(a) === lettersOf(b);
  const [left, right] = [tupleOf(a), tupleOf(b)];
  return left !== null && right !== null && isSameTuple(left, right);
}
