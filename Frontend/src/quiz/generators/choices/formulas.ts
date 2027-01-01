import { gcd } from '../tools';
import { negated } from './sets';

/** The place after the group in braces that starts here. */
function endOfGroup(latex: string, start: number) {
  for (let at = start, depth = 0; at < latex.length; at += 1) {
    if (latex[at] === '{') depth += 1;
    else if (latex[at] === '}' && !(depth -= 1)) return at + 1;
  }
  return latex.length;
}

interface Part {
  before: string;
  top: string;
  below: string;
  after: string;
}

/** The first fraction of a formula and the texts around it. */
function firstFraction(latex: string): Part | null {
  const start = latex.indexOf('\\frac{');
  if (start < 0) return null;
  const middle = endOfGroup(latex, start + 5);
  const end = endOfGroup(latex, middle);
  return { before: latex.slice(0, start), top: latex.slice(start + 6, middle - 1), below: latex.slice(middle + 1, end - 1), after: latex.slice(end) };
}

/** Takes away a factor 1 and a double sign, which a change can leave. */
const tidy = (latex: string) =>
  latex
    .replace(/\\pi(?=[a-zA-Z])/g, '\\pi ')
    .replace(/\+-/g, '-').replace(/--/g, '+')
    .replace(/(?<![\d.,_^{])1(?=[a-zA-Z(]|\\(?:sqrt|sin|cos|tan|pi))/g, '')
    .replace(/(?<=\{)1(?=[a-zA-Z(]|\\(?:sqrt|sin|cos|tan|pi))/g, '')
    .replace(/(^|[({=])\+/g, '$1');

/** The places of the signs between the terms. A sign in an exponent counts too, as in 2^{n-1}. */
const signsOf = (latex: string) => [...latex.matchAll(/(?<=[\w)}])[+-](?=[\w(\\])/g)].map(({ index }) => index);
const withSign = (latex: string, place: number) => `${latex.slice(0, place)}${latex[place] === '+' ? '-' : '+'}${latex.slice(place + 1)}`;
const depthAt = (latex: string, place: number) => [...latex.slice(0, place)].reduce((depth, letter) => depth + ('{('.includes(letter) ? 1 : ')}'.includes(letter) ? -1 : 0), 0);

/** The whole formula with the other sign. */
function opposite(latex: string) {
  const inner = signsOf(latex).filter((place) => depthAt(latex, place) === 0);
  const turned = inner.reduce(withSign, latex);
  return turned.startsWith('-') ? turned.slice(1) : `-${turned}`;
}

/** The factors before x and y, or before a and b, in the other order. */
const swapped = (latex: string) =>
  [/(-?(?:\d+|\\frac\{\d+\}\{\d+\})?)([xa])([+-])((?:\d+|\\frac\{\d+\}\{\d+\})?)([yb])/, /^(-?(?:\d+|\\frac\{\d+\}\{\d+\})?)()([+-])((?:\d+|\\frac\{\d+\}\{\d+\})?)(i)$/]
    .map((form) => latex.replace(form, (all, first: string, one: string, sign: string, second: string, two: string) => {
      const sizes = [first.replace('-', '') || (one ? '1' : ''), second || '1'];
      if (!sizes[0]) return all;
      const back = (size: string, letter: string) => (size === '1' && letter ? letter : `${size}${letter}`);
      return `${first.startsWith('-') ? '-' : ''}${back(sizes[1], one)}${sign}${back(sizes[0], two)}`;
    }));

/** sin and cos change places. The second letter is for the formulas with a tangent. */
const otherFunction = (latex: string) => latex.replace(/\\(sin|cos|tan)/g, (_, name: string) => (name === 'sin' ? '\\cos' : name === 'cos' ? '\\sin' : '\\cot'));

/** A factor 2 that comes or goes, in the top or below. */
function otherFactor({ before, top, below, after }: Part): string[] {
  const double = /^2(?=[a-zA-Z\\(])/.test(top) ? `4${top.slice(1)}` : null;
  const less = (text: string) => (/^2(?=[a-zA-Z\\(])/.test(text) ? text.slice(1) : /^2$/.test(text) ? '1' : null);
  const made = (up: string, down: string) => (down === '1' ? `${before}${up}${after}` : `${before}\\frac{${up}}{${down}}${after}`);
  const more = (text: string) => (/^[a-zA-Z\\]/.test(text) && !signsOf(text).length ? `2${text}` : null);
  return [less(top) && made(less(top)!, below), less(below) && made(top, less(below)!), (more(top) ?? double) && made((more(top) ?? double)!, below), more(below) && made(top, more(below)!)]
    .filter((text): text is string => Boolean(text));
}

/** What is left of a part such as \\frac{1}{5}, before the letters of a formula. */
function otherShare(latex: string): string[] {
  const [, top, below, rest] = /^\\frac\{(\d+)\}\{(\d+)\}(.*)$/.exec(latex)?.map((text, place) => (place === 1 || place === 2 ? Number(text) : text)) as [string, number, number, string] ?? [];
  if (!rest) return [];
  const share = (n: number, d: number) => (n === d ? rest : n % d === 0 ? `${n / d}${rest}` : `\\frac{${n / gcd(n, d)}}{${d / gcd(n, d)}}${rest}`);
  return [...(top < below ? [share(below - top, below)] : []), share(below, top), share(top, below * 2), rest];
}

/** A product of letters with another size or another power of its last letter, for a formula with few other ways. */
function otherProducts(latex: string): string[] {
  const [, sign, size, letters] = /^(-?)(\d*|\\frac\{1\}\{2\})([a-zA-Z]+)$/.exec(latex) ?? [];
  if (!letters) return [];
  const [last, others] = [letters.slice(-1), letters.slice(0, -1)];
  return [
    ...(size ? [`${sign}${letters}`] : []), ...(size !== '2' ? [`${sign}2${letters}`] : []), ...(size !== '\\frac{1}{2}' ? [`${sign}\\frac{1}{2}${letters}`] : []),
    ...(others ? [`${sign}\\frac{${size.replace(/\D.*/, '')}${others}}{${last}}`] : []), `${sign}${size}${letters}^2`,
  ];
}

const isLetters = (latex: string) => /[a-zA-Z]/.test(latex.replace(/\\[a-zA-Z]+/g, ''));

/** The forms of a formula with one step done wrong, the likely ones first. */
export function wrongFormulas(latex: string): string[] {
  const signs = signsOf(latex);
  const inBase = signs.filter((place) => depthAt(latex, place) === 0);
  const first = firstFraction(latex);
  // A fraction of two numbers is only a factor.
  const fraction = first && /^\d+$/.test(first.top + first.below) ? null : first;
  const isEquation = latex.includes('=');
  const hasFunction = /\\(?:sin|cos|tan)/.test(latex);
  const canTurn = inBase.length > 0 || hasFunction || /^-|i$/.test(latex);
  const ways = [
    ...inBase.slice(0, 1).map((place) => withSign(latex, place)),
    ...(!isEquation && canTurn ? [opposite(latex)] : []),
    ...swapped(latex),
    ...otherShare(latex),
    ...(hasFunction ? [otherFunction(latex), opposite(otherFunction(latex))] : []),
    ...signs.filter((place) => place !== inBase[0]).map((place) => withSign(latex, place)),
    ...(inBase.length > 1 ? [inBase.reduce(withSign, latex)] : []),
    ...(fraction ? otherFactor(fraction) : []),
    ...(isLetters(latex) ? [...latex.matchAll(/\^(?:2|\{2\})/g)].map(({ index, 0: all }) => `${latex.slice(0, index)}${latex.slice(index + all.length)}`) : []),
    ...(fraction && !isEquation && isLetters(latex) ? [`${fraction.before}\\frac{${fraction.below}}{${fraction.top}}${fraction.after}`] : []),
    ...(/^\\sqrt\{/.test(latex) && endOfGroup(latex, 5) === latex.length ? [latex.slice(6, -1)] : []),
    ...(!first && !hasFunction && /^[a-zA-Z\\]/.test(latex) && isLetters(latex) && !isEquation && !signs.length ? [`2${latex}`, `\\frac{1}{2}${latex}`] : []),
    ...changedNumbers(latex),
    ...(isEquation ? [] : otherProducts(latex)),
    ...(isEquation && /=0$/.test(latex) && !/\d/.test(latex.slice(0, -2)) ? [latex.replace('=0', '+1=0'), latex.replace('=0', '-1=0')] : []),
    ...(!isEquation && !canTurn && /n/.test(latex.replace(/\\[a-z]+/g, '')) ? [opposite(latex)] : []),
  ];
  return ways.map(tidy);
}

/** Another whole number in place of one of them. An exponent of a letter stays. */
const changedNumbers = (latex: string) =>
  [...latex.matchAll(/(?<![\d.]|[a-zA-Z)]\^\{?|\\frac\{|\\frac\{\d+\}\{)\d+(?![\d.])/g)].reverse().flatMap(({ index, 0: digits }) =>
    [Number(digits) + 1, Number(digits) * 2, Number(digits) - 1].filter((value) => value > 1).map((value) => `${latex.slice(0, index)}${value}${latex.slice(index + digits.length)}`));

const CIRCLE = /^(?:\(x([+-]\d+)\)|(x))\^2\+(?:\(y([+-]\d+)\)|(y))\^2=(.+)$/;
const squareOf = (letter: string, shift: string) => (shift ? `(${letter}${shift})^2` : `${letter}^2`);
const turnedShift = (shift: string) => shift.replace(/^[+-]/, (sign) => (sign === '+' ? '-' : '+'));

function wrongCircles(latex: string): string[] | null {
  const found = CIRCLE.exec(latex);
  if (!found) return null;
  const [x, y, square] = [found[1] ?? '', found[3] ?? '', Number(found[5])];
  const circle = (a: string, b: string, size: number) => `${squareOf('x', a)}+${squareOf('y', b)}=${size}`;
  const root = Math.sqrt(square);
  const size = Number.isInteger(root) ? root : square * 4;
  return [circle(turnedShift(x), turnedShift(y), square), circle(x, y, size), circle(turnedShift(x), turnedShift(y), size), circle(x, y, square * 2), circle(y, x, square), circle(x, y, square + 1)];
}

const CONIC = /^(?:\\frac\{([xy])\^2\}\{(\d+)\}|([xy])\^2)([+-])(?:\\frac\{([xy])\^2\}\{(\d+)\}|([xy])\^2)=1$/;

/** An ellipse or a hyperbola: a² and b² change places, the sign, or c² in place of one of them. */
function wrongConics(latex: string): string[] | null {
  const found = CONIC.exec(latex);
  if (!found) return null;
  const [one, two, sign] = [found[1] ?? found[3], found[5] ?? found[7], found[4]];
  const [a, b] = [Number(found[2] ?? 1), Number(found[6] ?? 1)];
  const over = (letter: string, size: number) => (size === 1 ? `${letter}^2` : `\\frac{${letter}^2}{${size}}`);
  const conic = (first: number, mark: string, second: number, isTurned = false) =>
    `${over(isTurned ? two : one, first)}${mark}${over(isTurned ? one : two, second)}=1`;
  const other = sign === '+' ? Math.abs(a - b) : a + b;
  const isLarge = sign === '+' ? a > b : true;
  return [
    ...(a === b ? [conic(a, sign, b, true)] : [conic(b, sign, a)]),
    ...(other ? [isLarge ? conic(a, sign, other) : conic(other, sign, b)] : []),
    conic(a, sign === '+' ? '-' : '+', b), conic(4 * a, sign, 4 * b), conic(a, sign, b, true), conic(a, sign, 2 * b),
  ];
}

const PARABOLA = /^([xy])\^2=(-?)(\d+|\\frac\{\d+\}\{\d+\})([xy])$/;

function wrongParabolas(latex: string): string[] | null {
  const [, square, sign, factor, letter] = PARABOLA.exec(latex) ?? [];
  if (!square) return null;
  const [top, below] = /^\\frac\{(\d+)\}\{(\d+)\}$/.exec(factor)?.slice(1).map(Number) ?? [Number(factor), 1];
  const by = (up: number, down: number, mark = sign) => {
    const shared = gcd(top * up, below * down);
    const [n, d] = [(top * up) / shared, (below * down) / shared];
    return `${square}^2=${mark}${d === 1 ? (n === 1 ? '' : n) : `\\frac{${n}}{${d}}`}${letter}`;
  };
  return [by(1, 1, sign ? '' : '-'), `${letter}^2=${sign}${factor}${square}`, by(1, 2), by(2, 1), by(1, 4), `${letter}^2=${sign ? '' : '-'}${factor}${square}`];
}

/** A line across the axis, as the directrix x=-3. */
function wrongAxes(latex: string): string[] | null {
  const [, letter, value] = /^([xy])=(-?(?:\d+|\\frac\{\d+\}\{\d+\}))$/.exec(latex) ?? [];
  if (!letter) return null;
  const other = letter === 'x' ? 'y' : 'x';
  return [`${letter}=${negated(value)}`, `${other}=${value}`, `${other}=${negated(value)}`];
}

export const wrongEquations = (latex: string) => wrongCircles(latex) ?? wrongConics(latex) ?? wrongParabolas(latex) ?? wrongAxes(latex) ?? wrongFormulas(latex);
