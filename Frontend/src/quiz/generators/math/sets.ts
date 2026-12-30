import { group, INTERVAL, NUMBER, quiz, yes, YES_NO } from '../quiz';
import { above, below, INF, interval, type Dice } from '../tools';

const setText = (values: number[]) => (values.length ? `\\{${values.join(',')}\\}` : '\\varnothing');
const LIST = 'Type the elements, or none.';

/** Two sets that share some numbers. */
function twoLists(d: Dice) {
  const all = d.shuffled(d.several(7, -3, 9));
  const by = (values: number[]) => [...values].sort((x, y) => x - y);
  return { a: by(all.slice(0, 4)), b: by([...all.slice(0, d.int(1, 2)), ...all.slice(4, d.int(5, 7))]), by };
}

/** Two intervals that overlap, with a < c < b < e. */
function overlap(d: Dice) {
  const [a, c, b, e] = d.several(4, -8, 9);
  const [aIn, cIn, bIn, eIn] = [d.is(), d.is(), d.is(), d.is()];
  return { a, b, c, e, aIn, bIn, cIn, eIn, A: interval(a, b, aIn, bIn), B: interval(c, e, cIn, eIn) };
}

export const sets = group('sets', 'Sets', [
  group('set-lists', 'Sets with a list of elements', [
    quiz('intersection-list', 'Intersection of two lists', LIST, 'list', (d) => {
      const { a, b } = twoLists(d);
      return { q: `$A=${setText(a)}$, $B=${setText(b)}$. Find $A\\cap B$`, a: setText(a.filter((x) => b.includes(x))), note: '$A\\cap B$ has what is in both' };
    }),
    quiz('union-list', 'Union of two lists', LIST, 'list', (d) => {
      const { a, b, by } = twoLists(d);
      return { q: `$A=${setText(a)}$, $B=${setText(b)}$. Find $A\\cup B$`, a: setText(by([...new Set([...a, ...b])])), note: '$A\\cup B$ has what is in at least one' };
    }),
    quiz('difference-list', 'Difference of two lists', LIST, 'list', (d) => {
      const { a, b } = twoLists(d);
      return { q: `$A=${setText(a)}$, $B=${setText(b)}$. Find $A\\setminus B$`, a: setText(a.filter((x) => !b.includes(x))), note: '$A\\setminus B$ has what is in $A$ and not in $B$' };
    }),
    quiz('complement-list', 'Complement of a list', LIST, 'list', (d) => {
      const U = d.several(d.int(4, 6), 0, 9);
      const A = d.shuffled(U).slice(0, d.int(1, 3)).sort((x, y) => x - y);
      return { q: `$U=${setText(U)}$, $A=${setText(A)}$. Find the complement of $A$ in $U$`, a: setText(U.filter((x) => !A.includes(x))), note: 'The complement has what is in $U$ and not in $A$' };
    }),
  ]),
  group('set-builder', 'From a rule to a list', [
    quiz('list-natural', 'Natural numbers up to n', LIST, 'list', (d) => {
      const [n, isStrict] = [d.int(1, 6), d.is()];
      return { q: `$\\{x\\in\\mathbb{N}\\mid x${isStrict ? '<' : '\\le'} ${n}\\}$, where $0\\in\\mathbb{N}$`, a: setText(Array.from({ length: isStrict ? n : n + 1 }, (_, x) => x)), note: 'Here $\\mathbb{N}$ starts at 0' };
    }),
    quiz('list-positive', 'Positive integers up to n', LIST, 'list', (d) => {
      const [n, isStrict] = [d.int(2, 7), d.is()];
      return { q: `$\\{x\\in\\mathbb{Z}^{+}\\mid x${isStrict ? '<' : '\\le'} ${n}\\}$`, a: setText(Array.from({ length: isStrict ? n - 1 : n }, (_, x) => x + 1)), note: '$\\mathbb{Z}^{+}$ starts at 1' };
    }),
    quiz('list-integers', 'Integers between two numbers', LIST, 'list', (d) => {
      const [low, count, lowIn, highIn] = [d.int(-5, 2), d.int(3, 5), d.is(), d.is()];
      const all = Array.from({ length: count + 1 }, (_, x) => low + x).filter((x) => (lowIn || x !== low) && (highIn || x !== low + count));
      return { q: `$\\{x\\in\\mathbb{Z}\\mid ${low}${lowIn ? '\\le' : '<'} x${highIn ? '\\le' : '<'} ${low + count}\\}$`, a: setText(all), note: '$\\le$ takes the end, and $<$ does not' };
    }),
    quiz('list-absolute', 'Integers with a small absolute value', LIST, 'list', (d) => {
      const [n, isStrict] = [d.int(1, 4), d.is()];
      const last = isStrict ? n - 1 : n;
      return { q: `$\\{x\\in\\mathbb{Z}\\mid |x|${isStrict ? '<' : '\\le'} ${n}\\}$`, a: setText(Array.from({ length: 2 * last + 1 }, (_, x) => x - last)), note: '$|x|\\le n$ means $-n\\le x\\le n$' };
    }),
  ]),
  group('set-intervals', 'Intervals', [
    quiz('intersection-interval', 'Intersection of two intervals', INTERVAL, 'set', (d) => {
      const { A, B, b, c, bIn, cIn } = overlap(d);
      return { q: `$A=${A}$, $B=${B}$. Find $A\\cap B$`, a: interval(c, b, cIn, bIn), note: 'The larger start and the smaller end' };
    }),
    quiz('intersection-inside', 'Intersection when one is inside', INTERVAL, 'set', (d) => {
      const [a, c, b, e] = d.several(4, -8, 9);
      const [cIn, bIn] = [d.is(), d.is()];
      const [outer, inner] = [interval(a, e, d.is(), d.is()), interval(c, b, cIn, bIn)];
      const [A, B] = d.is() ? [outer, inner] : [inner, outer];
      return { q: `$A=${A}$, $B=${B}$. Find $A\\cap B$`, a: inner, note: 'If $B\\subseteq A$, then $A\\cap B=B$' };
    }),
    quiz('union-interval', 'Union of two intervals', INTERVAL, 'set', (d) => {
      const { A, B, a, e, aIn, eIn } = overlap(d);
      return { q: `$A=${A}$, $B=${B}$. Find $A\\cup B$`, a: interval(a, e, aIn, eIn), note: 'The smaller start and the larger end' };
    }),
    quiz('complement-interval', 'Complement of an interval', INTERVAL, 'set', (d) => {
      const [a, b] = d.several(2, -8, 9);
      const [aIn, bIn] = [d.is(), d.is()];
      return { q: `$U=\\mathbb{R}$, $A=${interval(a, b, aIn, bIn)}$. Find the complement of $A$`, a: `${below(a, !aIn)}\\cup${above(b, !bIn)}`, note: 'An end that is in $A$ is not in the complement' };
    }),
    quiz('complement-ray', 'Complement of a ray', INTERVAL, 'set', (d) => {
      const [a, isIn, isUp] = [d.int(-9, 9), d.is(), d.is()];
      return { q: `$U=\\mathbb{R}$, $A=${isUp ? above(a, isIn) : below(a, isIn)}$. Find the complement of $A$`, a: isUp ? below(a, !isIn) : above(a, !isIn), note: 'The complement of $x>a$ is $x\\le a$' };
    }),
    quiz('interval-notation', 'From an inequality to an interval', 'Type the interval, as (2, inf).', 'set', (d) => {
      const [a, b] = d.several(2, -9, 9);
      const [aIn, bIn] = [d.is(), d.is()];
      const kind = d.int(0, 2);
      if (kind === 0) return { q: `$x${aIn ? '\\ge' : '>'} ${a}$`, a: interval(a, INF, aIn, false), note: 'Infinity always has a round bracket' };
      if (kind === 1) return { q: `$x${bIn ? '\\le' : '<'} ${b}$`, a: below(b, bIn), note: 'Infinity always has a round bracket' };
      return { q: `$${a}${aIn ? '\\le' : '<'} x${bIn ? '\\le' : '<'} ${b}$`, a: interval(a, b, aIn, bIn), note: '$[$ takes the end, and $($ does not' };
    }, 20),
  ]),
  group('set-relations', 'Elements and subsets', [
    quiz('number-sets', 'N, Z, Q, and R', YES_NO, 'word', (d) => {
      const [text, level] = d.pick<[string, number]>([
        ['0', 0], ['7', 0], ['-1', 1], ['-12', 1], ['\\frac{1}{2}', 2], ['0.3', 2], ['-\\frac{4}{3}', 2], ['\\frac{6}{3}', 0],
        ['\\sqrt{2}', 3], ['\\pi', 3], ['\\sqrt{9}', 0], ['-\\sqrt{3}', 3], ['0.\\overline{3}', 2], ['-\\sqrt{16}', 1],
      ]);
      const place = d.int(0, 3);
      return { q: `Is $${text}\\in\\mathbb{${'NZQR'[place]}}$?`, a: yes(level <= place), note: '$\\mathbb{N}\\subset\\mathbb{Z}\\subset\\mathbb{Q}\\subset\\mathbb{R}$, and here $0\\in\\mathbb{N}$' };
    }, 16),
    quiz('subset-check', 'Is A a subset of B', YES_NO, 'word', (d) => {
      const B = d.several(d.int(3, 5), 0, 9);
      const A = d.shuffled(B).slice(0, d.int(1, 3));
      if (d.is()) A[0] = d.pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((x) => !B.includes(x)));
      return { q: `$A=${setText(A.sort((x, y) => x - y))}$, $B=${setText(B)}$. Is $A\\subseteq B$?`, a: yes(A.every((x) => B.includes(x))), note: 'Each element of $A$ must be in $B$' };
    }, 16),
    quiz('element-or-subset', 'Element or subset', 'Is the statement true? Type yes or no.', 'word', (d) => {
      const A = d.several(3, 1, 9);
      const x = d.pick(A);
      const [text, isTrue, note] = d.pick<[string, boolean, string]>([
        [`${x}\\in A`, true, 'An element is in the set'], [`\\{${x}\\}\\subseteq A`, true, 'A set of elements of $A$ is a subset'],
        [`\\{${x}\\}\\in A`, false, 'The set $\\{x\\}$ is not an element of $A$'], ['\\varnothing\\subseteq A', true, 'The empty set is a subset of every set'],
        ['\\varnothing\\in A', false, 'The empty set is a subset, not an element'], ['A\\subseteq A', true, 'Each set is a subset of itself'],
        ['A\\in A', false, 'A set is not an element of itself here'],
      ]);
      return { q: `$A=${setText(A)}$. $${text}$`, a: yes(isTrue), note };
    }, 16),
    quiz('subset-count', 'The number of subsets', NUMBER, 'number', (d) => {
      const n = d.int(1, 7);
      return { q: `How many subsets does a set with ${n} ${n === 1 ? 'element' : 'elements'} have?`, a: 2 ** n, note: '$2^n$, with the empty set and the set itself' };
    }, 16),
    quiz('proper-subset-count', 'The number of proper subsets', NUMBER, 'number', (d) => {
      const A = d.several(d.int(1, 5), 0, 9);
      return { q: `How many proper subsets does $${setText(A)}$ have?`, a: 2 ** A.length - 1, note: '$2^n-1$, without the set itself' };
    }, 20),
    quiz('inclusion-exclusion', 'The size of a union', NUMBER, 'number', (d) => {
      const [both, a, b] = [d.int(1, 9), d.int(1, 20), d.int(1, 20)];
      return { q: `$|A|=${a + both}$, $|B|=${b + both}$, $|A\\cap B|=${both}$. Find $|A\\cup B|$`, a: a + b + both, note: '$|A\\cup B|=|A|+|B|-|A\\cap B|$' };
    }),
  ]),
]);
