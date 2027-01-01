import { INF, interval } from '../tools';
import { numberOf } from './numbers';

/** One interval of a set. An end is a number in LaTeX or an infinity. */
interface Piece {
  low: string;
  high: string;
  hasLow: boolean;
  hasHigh: boolean;
}

const LESS = '-\\infty';
export const ALL = '\\mathbb{R}';
export const NOTHING = '\\varnothing';

/** The same number with the other sign. */
export const negated = (latex: string) => (latex === '0' ? '0' : latex.startsWith('-') ? latex.slice(1) : `-${latex}`);
const opposite = (end: string) => (end === LESS ? INF : end === INF ? LESS : negated(end));

function piecesOf(set: string): Piece[] | null {
  const pieces = set.split('\\cup').map((part) => {
    const [, left, low, high, right] = /^\\left([[(])(.+),([^,]+)\\right([\])])$/.exec(part) ?? [];
    return left ? { low, high, hasLow: left === '[', hasHigh: right === ']' } : null;
  });
  return pieces.every((piece) => piece !== null) ? pieces : null;
}

const written = (pieces: Piece[]) => pieces.map(({ low, high, hasLow, hasHigh }) => interval(low, high, hasLow, hasHigh)).join('\\cup') || NOTHING;
const turned = (pieces: Piece[]) => pieces.map(({ low, high, hasLow, hasHigh }) => ({ low: opposite(high), high: opposite(low), hasLow: hasHigh, hasHigh: hasLow })).reverse();

const withEnds = (pieces: Piece[], change: (isIn: boolean, index: number) => boolean) => {
  let index = 0;
  return pieces.map((piece) => ({
    ...piece,
    hasLow: piece.low === LESS ? false : change(piece.hasLow, index++),
    hasHigh: piece.high === INF ? false : change(piece.hasHigh, index++),
  }));
};
const toggled = (pieces: Piece[]) => withEnds(pieces, (isIn) => !isIn);

/** All numbers that are not in the set. */
function outside(pieces: Piece[]): Piece[] {
  const gaps: Piece[] = [];
  let low = { end: LESS, isIn: false };
  for (const piece of pieces) {
    if (piece.low !== LESS && !(low.end === piece.low && !low.isIn)) gaps.push({ low: low.end, high: piece.low, hasLow: low.isIn, hasHigh: !piece.hasLow });
    low = { end: piece.high, isIn: !piece.hasHigh };
  }
  if (low.end !== INF) gaps.push({ low: low.end, high: INF, hasLow: low.isIn, hasHigh: false });
  // A single number that is missing is no interval.
  return gaps.filter((gap) => gap.low !== gap.high);
}

/** Joins the intervals that only one number keeps apart. */
function joined(pieces: Piece[]): Piece[] {
  const found: Piece[] = [];
  for (const piece of pieces) {
    const last = found[found.length - 1];
    if (last?.high === piece.low) found[found.length - 1] = { ...last, high: piece.high, hasHigh: piece.hasHigh };
    else found.push(piece);
  }
  return found;
}

const isInOrder = (pieces: Piece[]) => pieces.length > 0 && pieces.every(({ low, high }) => {
  if (low === LESS || high === INF) return true;
  const [a, b] = [numberOf(low), numberOf(high)];
  return a !== null && b !== null && a < b;
});

/** The sets that somebody gets with a wrong end, the other side, or a wrong sign. */
export function wrongSets(set: string): string[] {
  const pieces = piecesOf(set);
  if (!pieces) return set === ALL ? [NOTHING] : [ALL];
  const isRay = pieces.length === 1 && (pieces[0].low === LESS || pieces[0].high === INF);
  const ends = pieces.flatMap(({ low, high }) => [low, high]).filter((end) => end !== LESS && end !== INF);
  const hasGap = joined(pieces).length < pieces.length;
  const isClosed = withEnds(pieces, (isIn) => isIn).some(({ hasLow, hasHigh }) => hasLow || hasHigh);
  const other = outside(pieces);
  const sameEnds = toggled(other);
  const ways: Piece[][] = isRay
    ? [sameEnds, toggled(pieces), turned(sameEnds), turned(pieces), other, toggled(turned(pieces))]
    : hasGap
      ? [joined(pieces), ...pieces.map((piece) => [piece]), turned(pieces), withEnds(pieces, () => false), withEnds(pieces, (isIn, index) => (index ? isIn : !isIn)), pieces.slice(1)]
      : [sameEnds, toggled(pieces), turned(pieces), ...(pieces.length > 1 ? pieces.map((piece) => [piece]) : []),
        withEnds(pieces, (isIn, index) => (index ? isIn : !isIn)), withEnds(pieces, (isIn, index) => (index ? !isIn : isIn)), other, toggled(turned(pieces)),
        ...(pieces.length === 1 ? [[{ ...pieces[0], low: LESS, hasLow: false }], [{ ...pieces[0], high: INF, hasHigh: false }]] : [])];
  const point = ends.length === 1 && !isClosed ? [[{ low: LESS, high: ends[0], hasLow: false, hasHigh: false }, { low: ends[0], high: INF, hasLow: false, hasHigh: false }]] : [];
  return [...ways, ...point].filter(isInOrder).map(written).concat(ALL);
}
