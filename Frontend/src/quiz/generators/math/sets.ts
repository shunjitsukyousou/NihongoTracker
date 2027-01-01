import { group, INTERVAL, NUMBER, quiz, yes, YES_NO } from '../quiz';
import { above, below, INF, interval, type Dice } from '../tools';

const setText = (values: number[]) => (values.length ? `\\{${values.join(',')}\\}` : '\\varnothing');
const LIST = '输入各元素，或“无”（也可输入 none）。';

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

export const sets = group('sets', '集合', [
  group('set-lists', '列举法表示的集合', [
    quiz('intersection-list', '两个集合的交集', LIST, 'list', (d) => {
      const { a, b } = twoLists(d);
      return { q: `$A=${setText(a)}$，$B=${setText(b)}$，求 $A\\cap B$`, a: setText(a.filter((x) => b.includes(x))), wrong: [setText([...new Set([...a, ...b])].sort((x, y) => x - y)), setText(a.filter((x) => !b.includes(x))), setText(b.filter((x) => !a.includes(x)))], note: '$A\\cap B$ 由两者共有的元素组成' };
    }),
    quiz('union-list', '两个集合的并集', LIST, 'list', (d) => {
      const { a, b, by } = twoLists(d);
      return { q: `$A=${setText(a)}$，$B=${setText(b)}$，求 $A\\cup B$`, a: setText(by([...new Set([...a, ...b])])), wrong: [setText(a.filter((x) => b.includes(x))), setText([...a, ...b].filter((x) => a.includes(x) !== b.includes(x)).sort((x, y) => x - y))], note: '$A\\cup B$ 由至少属于其中一个的元素组成' };
    }),
    quiz('difference-list', '两个集合的差集', LIST, 'list', (d) => {
      const { a, b } = twoLists(d);
      return { q: `$A=${setText(a)}$，$B=${setText(b)}$，求 $A\\setminus B$`, a: setText(a.filter((x) => !b.includes(x))), wrong: [setText(b.filter((x) => !a.includes(x))), setText(a.filter((x) => b.includes(x))), setText([...new Set([...a, ...b])].sort((x, y) => x - y))], note: '$A\\setminus B$ 由属于 $A$ 但不属于 $B$ 的元素组成' };
    }),
    quiz('complement-list', '补集', LIST, 'list', (d) => {
      const U = d.several(d.int(4, 6), 0, 9);
      const A = d.shuffled(U).slice(0, d.int(1, 3)).sort((x, y) => x - y);
      return { q: `已知全集 $U=${setText(U)}$，集合 $A=${setText(A)}$，求 $\\complement_U A$`, a: setText(U.filter((x) => !A.includes(x))), note: '补集由属于 $U$ 但不属于 $A$ 的元素组成' };
    }),
  ]),
  group('set-builder', '描述法化为列举法', [
    quiz('list-natural', '不超过 n 的自然数', LIST, 'list', (d) => {
      const [n, isStrict] = [d.int(1, 6), d.is()];
      return { q: `$\\{x\\in\\mathbb{N}\\mid x${isStrict ? '<' : '\\le'} ${n}\\}$，其中 $0\\in\\mathbb{N}$`, a: setText(Array.from({ length: isStrict ? n : n + 1 }, (_, x) => x)), note: '这里 $\\mathbb{N}$ 从 0 开始' };
    }),
    quiz('list-positive', '不超过 n 的正整数', LIST, 'list', (d) => {
      const [n, isStrict] = [d.int(2, 7), d.is()];
      return { q: `$\\{x\\in\\mathbb{Z}^{+}\\mid x${isStrict ? '<' : '\\le'} ${n}\\}$`, a: setText(Array.from({ length: isStrict ? n - 1 : n }, (_, x) => x + 1)), note: '$\\mathbb{Z}^{+}$ 从 1 开始' };
    }),
    quiz('list-integers', '两数之间的整数', LIST, 'list', (d) => {
      const [low, count, lowIn, highIn] = [d.int(-5, 2), d.int(3, 5), d.is(), d.is()];
      const all = Array.from({ length: count + 1 }, (_, x) => low + x).filter((x) => (lowIn || x !== low) && (highIn || x !== low + count));
      return { q: `$\\{x\\in\\mathbb{Z}\\mid ${low}${lowIn ? '\\le' : '<'} x${highIn ? '\\le' : '<'} ${low + count}\\}$`, a: setText(all), note: '$\\le$ 包括端点，$<$ 不包括' };
    }),
    quiz('list-absolute', '绝对值有限的整数', LIST, 'list', (d) => {
      const [n, isStrict] = [d.int(1, 4), d.is()];
      const last = isStrict ? n - 1 : n;
      return { q: `$\\{x\\in\\mathbb{Z}\\mid |x|${isStrict ? '<' : '\\le'} ${n}\\}$`, a: setText(Array.from({ length: 2 * last + 1 }, (_, x) => x - last)), note: '$|x|\\le n$ 即 $-n\\le x\\le n$' };
    }),
  ]),
  group('set-intervals', '区间', [
    quiz('intersection-interval', '两个区间的交集', INTERVAL, 'set', (d) => {
      const { A, B, a, b, c, e, aIn, bIn, cIn, eIn } = overlap(d);
      return { q: `$A=${A}$，$B=${B}$，求 $A\\cap B$`, a: interval(c, b, cIn, bIn), wrong: [interval(a, e, aIn, eIn), interval(c, b, !cIn, !bIn), interval(c, b, !cIn, bIn), interval(a, b, aIn, bIn), interval(c, e, cIn, eIn)], note: '取较大的左端点与较小的右端点' };
    }),
    quiz('intersection-inside', '包含关系下的交集', INTERVAL, 'set', (d) => {
      const [a, c, b, e] = d.several(4, -8, 9);
      const [cIn, bIn] = [d.is(), d.is()];
      const [outer, inner] = [interval(a, e, d.is(), d.is()), interval(c, b, cIn, bIn)];
      const [A, B] = d.is() ? [outer, inner] : [inner, outer];
      return { q: `$A=${A}$，$B=${B}$，求 $A\\cap B$`, a: inner, wrong: [outer, interval(c, b, !cIn, !bIn), interval(a, b, d.is(), bIn), interval(c, e, cIn, d.is())], note: '若 $B\\subseteq A$，则 $A\\cap B=B$' };
    }),
    quiz('union-interval', '两个区间的并集', INTERVAL, 'set', (d) => {
      const { A, B, a, b, c, e, aIn, bIn, cIn, eIn } = overlap(d);
      return { q: `$A=${A}$，$B=${B}$，求 $A\\cup B$`, a: interval(a, e, aIn, eIn), wrong: [interval(c, b, cIn, bIn), interval(a, e, !aIn, !eIn), interval(a, e, !aIn, eIn), interval(a, b, aIn, bIn), interval(c, e, cIn, eIn)], note: '取较小的左端点与较大的右端点' };
    }),
    quiz('complement-interval', '区间的补集', INTERVAL, 'set', (d) => {
      const [a, b] = d.several(2, -8, 9);
      const [aIn, bIn] = [d.is(), d.is()];
      return { q: `已知全集 $U=\\mathbb{R}$，$A=${interval(a, b, aIn, bIn)}$，求 $\\complement_U A$`, a: `${below(a, !aIn)}\\cup${above(b, !bIn)}`, note: '$A$ 包括的端点，补集不包括' };
    }),
    quiz('complement-ray', '无穷区间的补集', INTERVAL, 'set', (d) => {
      const [a, isIn, isUp] = [d.int(-9, 9), d.is(), d.is()];
      return { q: `已知全集 $U=\\mathbb{R}$，$A=${isUp ? above(a, isIn) : below(a, isIn)}$，求 $\\complement_U A$`, a: isUp ? below(a, !isIn) : above(a, !isIn), note: '$x>a$ 的补集为 $x\\le a$' };
    }),
    quiz('interval-notation', '不等式化为区间', '输入区间，例如 (2, inf)。', 'set', (d) => {
      const [a, b] = d.several(2, -9, 9);
      const [aIn, bIn] = [d.is(), d.is()];
      const kind = d.int(0, 2);
      if (kind === 0) return { q: `$x${aIn ? '\\ge' : '>'} ${a}$`, a: interval(a, INF, aIn, false), note: '无穷处总用圆括号' };
      if (kind === 1) return { q: `$x${bIn ? '\\le' : '<'} ${b}$`, a: below(b, bIn), note: '无穷处总用圆括号' };
      return { q: `$${a}${aIn ? '\\le' : '<'} x${bIn ? '\\le' : '<'} ${b}$`, a: interval(a, b, aIn, bIn), note: '$[$ 包括端点，$($ 不包括' };
    }, 20),
  ]),
  group('set-relations', '元素与子集', [
    quiz('number-sets', 'N、Z、Q、R', YES_NO, 'word', (d) => {
      const [text, level] = d.pick<[string, number]>([
        ['0', 0], ['7', 0], ['-1', 1], ['-12', 1], ['\\frac{1}{2}', 2], ['0.3', 2], ['-\\frac{4}{3}', 2], ['\\frac{6}{3}', 0],
        ['\\sqrt{2}', 3], ['\\pi', 3], ['\\sqrt{9}', 0], ['-\\sqrt{3}', 3], ['0.\\overline{3}', 2], ['-\\sqrt{16}', 1],
      ]);
      const place = d.int(0, 3);
      return { q: `$${text}\\in\\mathbb{${'NZQR'[place]}}$ 正确吗？`, a: yes(level <= place), note: '$\\mathbb{N}\\subset\\mathbb{Z}\\subset\\mathbb{Q}\\subset\\mathbb{R}$，这里 $0\\in\\mathbb{N}$' };
    }, 16),
    quiz('subset-check', 'A 是否为 B 的子集', YES_NO, 'word', (d) => {
      const B = d.several(d.int(3, 5), 0, 9);
      const A = d.shuffled(B).slice(0, d.int(1, 3));
      if (d.is()) A[0] = d.pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((x) => !B.includes(x)));
      return { q: `已知 $A=${setText(A.sort((x, y) => x - y))}$，$B=${setText(B)}$，$A\\subseteq B$ 成立吗？`, a: yes(A.every((x) => B.includes(x))), note: '$A$ 的每个元素都要属于 $B$' };
    }, 16),
    quiz('element-or-subset', '属于还是包含于', '该关系正确吗？输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
      const A = d.several(3, 1, 9);
      const x = d.pick(A);
      const [text, isTrue, note] = d.pick<[string, boolean, string]>([
        [`${x}\\in A`, true, '元素属于集合，用 $\\in$'], [`\\{${x}\\}\\subseteq A`, true, '由 $A$ 的元素组成的集合是 $A$ 的子集'],
        [`\\{${x}\\}\\in A`, false, '集合 $\\{x\\}$ 不是 $A$ 的元素'], ['\\varnothing\\subseteq A', true, '空集是任何集合的子集'],
        ['\\varnothing\\in A', false, '空集是子集，不是元素'], ['A\\subseteq A', true, '任何集合都是自身的子集'],
        ['A\\in A', false, '这里集合不是自身的元素'],
      ]);
      return { q: `已知 $A=${setText(A)}$，$${text}$`, a: yes(isTrue), note };
    }, 16),
    quiz('subset-count', '子集的个数', NUMBER, 'number', (d) => {
      const n = d.int(1, 7);
      return { q: `含有 ${n} 个元素的集合有多少个子集？`, a: 2 ** n, note: '$2^n$，包括空集与集合本身' };
    }, 16),
    quiz('proper-subset-count', '真子集的个数', NUMBER, 'number', (d) => {
      const A = d.several(d.int(1, 5), 0, 9);
      return { q: `集合 $${setText(A)}$ 有多少个真子集？`, a: 2 ** A.length - 1, note: '$2^n-1$，不包括集合本身' };
    }, 20),
    quiz('inclusion-exclusion', '并集的元素个数', NUMBER, 'number', (d) => {
      const [both, a, b] = [d.int(1, 9), d.int(1, 20), d.int(1, 20)];
      return { q: `$|A|=${a + both}$，$|B|=${b + both}$，$|A\\cap B|=${both}$，求 $|A\\cup B|$`, a: a + b + both, note: '$|A\\cup B|=|A|+|B|-|A\\cap B|$' };
    }),
  ]),
]);
