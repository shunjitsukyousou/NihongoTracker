import { group, NUMBER, quiz, yes, YES_NO } from '../quiz';
import { above, below, interval, poly, signed, sum } from '../tools';
import { choose, claims, factorial } from './write';

/** Relations, equivalence relations, the size of sets, and the kinds of functions between sets. */

type Pair = [number, number];
const setText = (values: (number | string)[]) => `\\{${values.join(',')}\\}`;
const pairsText = (pairs: Pair[]) => setText(pairs.map(([a, b]) => `(${a},${b})`));
const PAIRS = '输入所有有序对，例如 (1,2), (1,3)。';
const POWER = '输入数值，可以写成幂，例如 2^6。';
const upTo = (n: number, first = 1) => Array.from({ length: n }, (_, place) => first + place);
const allPairs = (a: number[], b: number[]) => a.flatMap((x) => b.map((y): Pair => [x, y]));
const mod = (a: number, n: number) => ((a % n) + n) % n;

const RULES: [string, (a: number, b: number) => boolean][] = [
  ['b=a+1', (a, b) => b === a + 1], ['b=2a', (a, b) => b === 2 * a], ['a=b+2', (a, b) => a === b + 2], ['a+b=5', (a, b) => a + b === 5],
  ['a+b=4', (a, b) => a + b === 4], ['a+b=6', (a, b) => a + b === 6], ['ab=4', (a, b) => a * b === 4], ['ab=6', (a, b) => a * b === 6],
  ['ab=12', (a, b) => a * b === 12], ['a<b', (a, b) => a < b], ['a>b', (a, b) => a > b], ['|a-b|=2', (a, b) => Math.abs(a - b) === 2], ['b=a^2', (a, b) => b === a * a],
];

interface Property {
  name: string;
  rule: string;
  /** What breaks the property, or null. */
  broken: (has: (a: number, b: number) => boolean) => string | null;
}
const POINTS = [1, 2, 3];
const TRIPLES = POINTS.flatMap((a) => allPairs(POINTS, POINTS).map(([b, c]) => [a, b, c]));
const PROPERTIES: Property[] = [
  { name: '自反', rule: '每个 $a$ 都有 $(a,a)\\in R$', broken: (has) => POINTS.filter((a) => !has(a, a)).map((a) => `没有 $(${a},${a})$`)[0] ?? null },
  { name: '对称', rule: '有 $(a,b)$ 就有 $(b,a)$', broken: (has) => allPairs(POINTS, POINTS).filter(([a, b]) => has(a, b) && !has(b, a)).map(([a, b]) => `有 $(${a},${b})$，没有 $(${b},${a})$`)[0] ?? null },
  { name: '反对称', rule: '$a\\ne b$ 时，$(a,b)$ 与 $(b,a)$ 不同时在 $R$ 中', broken: (has) => allPairs(POINTS, POINTS).filter(([a, b]) => a < b && has(a, b) && has(b, a)).map(([a, b]) => `$(${a},${b})$ 与 $(${b},${a})$ 都有`)[0] ?? null },
  { name: '传递', rule: '有 $(a,b)$ 与 $(b,c)$ 就有 $(a,c)$', broken: (has) => TRIPLES.filter(([a, b, c]) => has(a, b) && has(b, c) && !has(a, c)).map(([a, b, c]) => `有 $(${a},${b})$ 与 $(${b},${c})$，没有 $(${a},${c})$`)[0] ?? null },
];

export const relationQuizzes = group('relations', '笛卡尔积与关系', [
  quiz('cartesian-pairs', '列出笛卡尔积', PAIRS, 'list', (d) => {
    const [a, b, isTurned] = [d.several(2, 0, 9), d.several(d.int(2, 3), 0, 9), d.is()];
    return { q: `$A=${setText(a)}$，$B=${setText(b)}$，求 $${isTurned ? 'B\\times A' : 'A\\times B'}$`, a: pairsText(isTurned ? allPairs(b, a) : allPairs(a, b)), note: `$${isTurned ? 'B\\times A' : 'A\\times B'}$ 的有序对，第一个数来自 $${isTurned ? 'B' : 'A'}$，第二个数来自 $${isTurned ? 'A' : 'B'}$` };
  }, 50),
  quiz('cartesian-size', '笛卡尔积的元素个数', NUMBER, 'number', (d) => {
    const [kind, m, n, k] = [d.int(0, 3), d.int(2, 9), d.int(2, 9), d.int(2, 5)];
    if (kind === 0) return { q: `$|A|=${m}$，$|B|=${n}$，求 $|A\\times B|$`, a: m * n, note: '$|A\\times B|=|A|\\cdot|B|$' };
    if (kind === 1) return { q: `$|A\\times B|=${m * n}$，$|A|=${m}$，求 $|B|$`, a: n, note: '$|A\\times B|=|A|\\cdot|B|$' };
    if (kind === 2) return { q: `$|A|=${m}$，$|B|=${n}$，$|C|=${k}$，求 $|A\\times B\\times C|$`, a: m * n * k, note: '三个集合的元素个数相乘' };
    return { q: `$|A|=${m}$，$|B|=${n}$，$A\\cap B=\\varnothing$，$|C|=${k}$，求 $|(A\\cup B)\\times C|$`, a: (m + n) * k, note: '先求 $|A\\cup B|=|A|+|B|$，再相乘' };
  }, 20),
  quiz('relation-pairs', '列出关系的元素', PAIRS, 'list', (d) => {
    for (;;) {
      const [A, [text, holds]] = [d.pick([[1, 2, 3], [1, 2, 3, 4], [1, 2, 4], [2, 3, 4, 6], [1, 2, 3, 4, 5], [1, 2, 3, 6]]), d.pick(RULES)];
      const pairs = allPairs(A, A).filter(([a, b]) => holds(a, b));
      if (pairs.length >= 2 && pairs.length <= 5) return { q: `集合 $${setText(A)}$ 上的关系 $R=\\{(a,b)\\mid ${text}\\}$，列出 $R$ 的所有元素`, a: pairsText(pairs), note: '$a$ 与 $b$ 都要在集合中。$(a,b)$ 与 $(b,a)$ 是不同的有序对' };
    }
  }, 50),
  quiz('relation-property', '判断关系的性质', YES_NO, 'word', (d) => {
    const [{ name, rule, broken }, wanted] = [d.pick(PROPERTIES), d.is()];
    for (;;) {
      const pairs = allPairs(POINTS, POINTS).filter(() => d.is(name === '自反' ? 0.7 : 0.5));
      const reason = broken((a, b) => pairs.some(([x, y]) => x === a && y === b));
      if (pairs.length < 3 || pairs.length > 6 || (reason === null) !== wanted) continue;
      return { q: `集合 $\\{1,2,3\\}$ 上的关系 $R=${pairsText(pairs)}$ 是${name}的吗？`, a: yes(wanted), note: `${name}：${rule}${reason ? `。这里${reason}` : ''}` };
    }
  }, 45),
  quiz('count-relations', '关系的个数', POWER, 'value', (d) => {
    const [kind, n, m] = [d.int(0, 4), d.int(2, 4), d.int(2, 5)];
    const all = `含有 ${n} 个元素的集合上有多少个`;
    if (kind === 0) return { q: `$|A|=${n}$，$|B|=${m}$，从 $A$ 到 $B$ 有多少个关系？`, a: `2^{${n * m}}`, note: '关系就是 $A\\times B$ 的子集，共 $2^{|A|\\cdot|B|}$ 个' };
    if (kind === 1) return { q: `${all}关系？`, a: `2^{${n * n}}`, note: '$A\\times A$ 有 $n^2$ 个有序对，每个取或不取：$2^{n^2}$' };
    if (kind === 2) return { q: `${all}自反关系？`, a: `2^{${n * n - n}}`, note: '$n$ 个 $(a,a)$ 必须取，其余 $n^2-n$ 个任意：$2^{n^2-n}$' };
    if (kind === 3) return { q: `${all}对称关系？`, a: `2^{${(n * (n + 1)) / 2}}`, note: '$(a,b)$ 与 $(b,a)$ 一起取或不取，再加 $n$ 个 $(a,a)$：$2^{\\frac{n(n+1)}{2}}$' };
    return { q: `${all}反对称关系？`, a: `2^{${n}}\\cdot3^{${(n * (n - 1)) / 2}}`, note: '每个 $(a,a)$ 有 2 种，每一对 $a\\ne b$ 有 3 种：都不取，或只取其中一个' };
  }, 50),
  claims('relation-facts', '常见关系的性质', [
    ['实数集上的“$a\\le b$”是自反的', true, '$a\\le a$ 总成立'],
    ['实数集上的“$a<b$”是自反的', false, '$a<a$ 不成立'],
    ['实数集上的“$a<b$”是传递的', true, '$a<b$ 且 $b<c$ 推出 $a<c$'],
    ['实数集上的“$a\\le b$”是对称的', false, '$1\\le2$，但 $2\\le1$ 不成立'],
    ['实数集上的“$a<b$”是反对称的', true, '$a<b$ 与 $b<a$ 不会同时成立'],
    ['实数集上的“$a\\ne b$”是传递的', false, '$1\\ne2$，$2\\ne1$，但 $1=1$'],
    ['正整数集上的“$a$ 整除 $b$”是反对称的', true, '互相整除的两个正整数相等'],
    ['非零整数集上的“$a$ 整除 $b$”是反对称的', false, '2 与 $-2$ 互相整除，但不相等'],
    ['实数集上的“$|a-b|\\le1$”是传递的', false, '0 与 1、1 与 2 满足，0 与 2 不满足'],
    ['平面内直线的“垂直”是传递的', false, '$a\\perp b$，$b\\perp c$ 时，$a$ 与 $c$ 平行或重合'],
    ['平面内直线的“垂直”是对称的', true, '$a\\perp b$ 就是 $b\\perp a$'],
    ['一个集合的子集之间的“$X\\subseteq Y$”是反对称的', true, '互相包含的两个集合相等'],
    ['$A\\times B=B\\times A$ 对任意集合成立', false, '有序对的次序不同，例如 $(1,2)\\ne(2,1)$'],
    ['$A\\times\\varnothing=\\varnothing$', true, '没有第二个元素可选'],
    ['从 $A$ 到 $B$ 的关系就是 $A\\times B$ 的一个子集', true, '这是关系的定义'],
    ['一个关系不可能既是对称的，又是反对称的', false, '“$a=b$”两者都是'],
  ], 30),
]);

/** The number of ways to split n things into k blocks that are not empty. */
const blocks = (n: number, k: number): number => (n === k ? 1 : k < 1 || k > n ? 0 : blocks(n - 1, k - 1) + k * blocks(n - 1, k));

export const equivalenceQuizzes = group('equivalence-relations', '等价关系与划分', [
  quiz('class-of-element', '求等价类', '输入等价类的所有元素。', 'list', (d) => {
    const kind = d.int(0, 2);
    if (kind === 0) {
      const [n, m] = [d.int(7, 12), d.int(2, 5)];
      const a = d.int(1, n);
      return { q: `在 $\\{1,2,\\ldots,${n}\\}$ 上，$a\\sim b$ 表示 $a-b$ 是 ${m} 的倍数，求 ${a} 所在的等价类`, a: setText(upTo(n).filter((x) => mod(x - a, m) === 0)), note: `与 ${a} 除以 ${m} 余数相同的数，也包括 ${a} 自己` };
    }
    if (kind === 1) {
      const [n, a] = [d.int(3, 6), d.int(-3, 3)];
      return { q: `在 $\\{-${n},\\ldots,-1,0,1,\\ldots,${n}\\}$ 上，$a\\sim b$ 表示 $a^2=b^2$，求 $${a}$ 所在的等价类`, a: setText(a ? [-Math.abs(a), Math.abs(a)] : [0]), note: '$a^2=b^2$ 即 $b=\\pm a$' };
    }
    const digits = (x: number) => Math.floor(x / 10) + (x % 10);
    const A = d.several(7, 10, 45);
    const a = A.find((x) => A.some((y) => y !== x && digits(x) === digits(y))) ?? A[0];
    return { q: `在 $${setText(A)}$ 上，$a\\sim b$ 表示两数的各位数字之和相等，求 ${a} 所在的等价类`, a: setText(A.filter((x) => digits(x) === digits(a))), note: `${a} 的各位数字之和为 ${digits(a)}。等价类总包括元素自己` };
  }, 40),
  quiz('class-count', '等价类的个数', NUMBER, 'number', (d) => {
    const [kind, n, m, k] = [d.int(0, 4), d.int(3, 20), d.int(2, 12), d.int(2, 4)];
    if (kind === 0) return { q: `在整数集上，$a\\sim b$ 表示 $a-b$ 是 ${m} 的倍数，有几个等价类？`, a: m, note: '每个余数一类' };
    if (kind === 1) return { q: `在 $\\{1,2,\\ldots,${n}\\}$ 上，$a\\sim b$ 表示 $a-b$ 是 ${m} 的倍数，有几个等价类？`, a: Math.min(n, m), note: '每个出现的余数一类。元素比余数少时，每个元素各成一类' };
    if (kind === 2) return { q: `在 $\\{-${n},\\ldots,-1,0,1,\\ldots,${n}\\}$ 上，$a\\sim b$ 表示 $|a|=|b|$，有几个等价类？`, a: n + 1, note: '0 一类，每对 $\\pm a$ 一类' };
    if (kind === 3) return { q: `在 $\\{1,2,\\ldots,${10 ** k - 1}\\}$ 上，$a\\sim b$ 表示 $a$ 与 $b$ 的位数相同，有几个等价类？`, a: k, note: `位数从 1 到 ${k}` };
    return { q: `含有 ${m} 个元素的集合，它的子集按“元素个数相等”分类，有几个等价类？`, a: m + 1, note: `元素个数从 0 到 ${m}` };
  }, 30),
  quiz('pairs-of-partition', '由划分求关系', NUMBER, 'number', (d) => {
    const sizes = Array.from({ length: d.int(2, 4) }, () => d.int(1, 3));
    const [all, parts] = [upTo(sizes.reduce((sum, size) => sum + size, 0)), [] as string[]];
    const mixed = d.shuffled(all);
    for (const size of sizes) parts.push(setText(mixed.splice(0, size).sort((a, b) => a - b)));
    return { q: `$${setText(all)}$ 的划分为 $${parts.join('$、$')}$。对应的等价关系有多少个有序对？`, a: sizes.reduce((sum, size) => sum + size * size, 0), note: `同一块中的任意两个元素（也包括元素与自己）等价：$${sizes.map((size) => `${size}^2`).join('+')}$` };
  }, 40),
  quiz('partition-count', '划分的个数', NUMBER, 'number', (d) => {
    const [n, k] = d.pick([[3, 0], [4, 0], [5, 0], [3, 2], [4, 2], [4, 3], [5, 2], [5, 3], [5, 4]]);
    if (!k) return { q: `含有 ${n} 个元素的集合上有多少个等价关系？`, a: upTo(n).reduce((sum, size) => sum + blocks(n, size), 0), note: `等价关系与划分一一对应。按块数分类：$${upTo(n).map((size) => blocks(n, size)).join('+')}$` };
    return { q: `把 ${n} 个元素的集合划分为恰好 ${k} 块（各块非空，块没有次序），有多少种划分？`, a: blocks(n, k), note: '按各块的大小分类，大小相同的块不要重复计数' };
  }, 75),
  quiz('is-partition', '是否为划分', YES_NO, 'word', (d) => {
    const [n, kind] = [d.int(4, 6), d.pick(['right', 'right', 'right', 'shared', 'missing', 'empty'] as const)];
    const mixed = d.shuffled(upTo(n));
    const [first, second] = d.several(2, 1, n - 1);
    const parts = [mixed.slice(0, first), mixed.slice(first, second), mixed.slice(second)];
    const [from, to] = d.shuffled([0, 1, 2]);
    const last = parts[from][0];
    if (kind === 'shared') parts[to].push(last);
    if (kind === 'missing') parts[2].pop();
    const texts = parts.filter((part) => part.length).map((part) => setText([...part].sort((a, b) => a - b)));
    if (kind === 'empty') texts.splice(d.int(0, texts.length), 0, '\\varnothing');
    const reasons = { right: '各块非空，互不相交，并集是整个集合', shared: `${last} 在两块中`, missing: '有一个元素不在任何一块中', empty: '划分的块不能是空集' };
    return { q: `$${texts.join('$、$')}$ 是 $${setText(upTo(n))}$ 的一个划分吗？`, a: yes(kind === 'right'), note: reasons[kind] };
  }, 25),
  claims('is-equivalence', '是否为等价关系', [
    ['整数集上“$a-b$ 是 5 的倍数”是等价关系', true, '余数相同'],
    ['整数集上“$a+b$ 是偶数”是等价关系', true, '即 $a$ 与 $b$ 的奇偶性相同'],
    ['整数集上“$a+b$ 是 3 的倍数”是等价关系', false, '不自反：$1+1=2$'],
    ['实数集上“$|a-b|<1$”是等价关系', false, '不传递：0 与 0.6、0.6 与 1.2'],
    ['实数集上“$a-b$ 是整数”是等价关系', true, '整数的相反数与和仍是整数'],
    ['实数集上“$ab>0$”是等价关系', false, '不自反：$0\\cdot0=0$'],
    ['非零实数集上“$ab>0$”是等价关系', true, '即 $a$ 与 $b$ 的符号相同，有两个等价类'],
    ['实数集上“$a\\le b$”是等价关系', false, '不对称'],
    ['整数集上“$a\\ne b$”是等价关系', false, '不自反'],
    ['平面内的点“到原点的距离相等”是等价关系', true, '等价类是以原点为圆心的圆，以及原点自己'],
    ['三角形的“相似”是等价关系', true, '自反、对称、传递都成立'],
    ['平面内直线的“有公共点”是等价关系', false, '不传递：两条平行线都与第三条直线相交'],
    ['平面内直线的“平行或重合”是等价关系', true, '等价类是方向相同的直线'],
    ['$\\{1,2,3\\}$ 的子集的“有公共元素”是等价关系', false, '空集与自己没有公共元素，而且不传递'],
    ['整数对 $(a,b)$，其中 $b\\ne0$：“$ad=bc$”（$(a,b)$ 与 $(c,d)$ 之间）是等价关系', true, '即 $\\frac{a}{b}=\\frac{c}{d}$，等价类就是有理数'],
  ], 35),
  claims('equivalence-facts', '等价类与划分的性质', [
    ['两个不同的等价类没有公共元素', true, '有公共元素的两个等价类相等'],
    ['等价类可以是空集', false, '$a$ 所在的等价类总含有 $a$'],
    ['$a\\sim b$ 当且仅当 $a$ 与 $b$ 所在的等价类相等', true, '由对称性与传递性'],
    ['集合的每个划分都确定一个等价关系', true, '“在同一块中”是等价关系'],
    ['对称且传递的关系一定是自反的', false, '空关系对称且传递，但在非空集合上不自反'],
    ['“相等”是等价关系，它的每个等价类只有一个元素', true, '它是最小的等价关系'],
    ['同一集合上两个等价关系的交仍是等价关系', true, '三条性质都保留'],
    ['同一集合上两个等价关系的并一定是等价关系', false, '并集可能不传递'],
    ['一个等价关系的各个等价类的元素个数一定相等', false, '例如 $a^2=b^2$：0 单独一类'],
    ['等价关系必须同时是自反、对称、传递的', true, '这是定义'],
    ['有限集的元素个数等于各等价类的元素个数之和', true, '等价类互不相交，并且覆盖整个集合'],
  ], 30),
]);

const SIZES: [string, 1 | 2 | 3, string][] = [
  ['满足 $x^2<100$ 的整数 $x$ 组成的集合', 1, '从 $-9$ 到 9，共 19 个'],
  ['小于 $10^{100}$ 的质数组成的集合', 1, '很大，但仍是有限个'],
  ['方程 $x^5-x=0$ 的实数解组成的集合', 1, '五次方程最多有 5 个实数解'],
  ['$\\{1,2,\\ldots,50\\}$ 的所有子集组成的集合', 1, '共 $2^{50}$ 个'],
  ['整数集 $\\mathbb{Z}$', 2, '可以排成 $0,1,-1,2,-2,\\ldots$'],
  ['有理数集 $\\mathbb{Q}$', 2, '分数可以按分子与分母的绝对值之和依次排列'],
  ['所有质数组成的集合', 2, '质数有无穷多个，是 $\\mathbb{N}$ 的子集'],
  ['$\\mathbb{N}\\times\\mathbb{N}$', 2, '沿对角线依次编号'],
  ['所有整系数多项式组成的集合', 2, '每个次数只有可数个，可数个可数集的并仍可数'],
  ['所有有限长的 0、1 数串组成的集合', 2, '每个长度只有有限个'],
  ['两个端点都是有理数的开区间组成的集合', 2, '由一对有理数决定'],
  ['$\\mathbb{N}$ 的所有有限子集组成的集合', 2, '最大的元素一定时，只有有限个'],
  ['实数集 $\\mathbb{R}$', 3, '康托尔的对角线法'],
  ['区间 $(0,1)$', 3, '它与 $\\mathbb{R}$ 之间有双射'],
  ['无理数组成的集合', 3, '否则 $\\mathbb{R}$ 是两个可数集的并，也可数'],
  ['$\\mathbb{N}$ 的所有子集组成的集合', 3, '$\\mathbb{N}$ 与它的幂集之间没有双射'],
  ['所有无限长的 0、1 数串组成的集合', 3, '用对角线法：改变第 $n$ 个数串的第 $n$ 位'],
  ['从 $\\mathbb{N}$ 到 $\\{0,1\\}$ 的所有函数组成的集合', 3, '它们对应 $\\mathbb{N}$ 的子集'],
  ['复数集 $\\mathbb{C}$', 3, '它包含 $\\mathbb{R}$'],
];
const SIZE_NAMES = ['有限', '可数无限', '不可数'];

export const cardinalityQuizzes = group('cardinality', '有限集、可数集与不可数集', [
  quiz('kind-of-size', '有限、可数还是不可数', '输入 1 有限、2 可数无限、3 不可数。', 'word', (d) => {
    const [text, kind, note] = d.pick(SIZES);
    return { q: `${text}${text.endsWith('$') ? ' ' : ''}是有限集、可数无限集，还是不可数集？`, a: [`${kind}`, SIZE_NAMES[kind - 1], `${SIZE_NAMES[kind - 1]}集`, ...(kind === 2 ? ['可数', '可数集'] : [])], note };
  }, 30),
  quiz('numbered-integers', '给整数编号', NUMBER, 'number', (d) => {
    const [k, isBack] = [d.int(-30, 30), d.is()];
    const place = k > 0 ? 2 * k : 1 - 2 * k;
    const list = '把整数依次排成 $0,1,-1,2,-2,3,-3,\\ldots$';
    return isBack
      ? { q: `${list}，第 ${place} 个数是多少？`, a: k, note: '第 $2k$ 个是 $k$，第 $2k+1$ 个是 $-k$' }
      : { q: `${list}，$${k}$ 是第几个？`, a: place, note: '正数 $k$ 在第 $2k$ 个，$-k$ 在第 $2k+1$ 个，0 在第 1 个' };
  }, 35),
  quiz('numbered-pairs', '给有序对编号', NUMBER, 'number', (d) => {
    const [m, n] = [d.int(0, 7), d.int(0, 7)];
    const s = m + n;
    return { q: `把自然数的有序对按两数之和从小到大、和相同时按第一个数从小到大，排成 $(0,0),(0,1),(1,0),(0,2),(1,1),(2,0),\\ldots$。$(${m},${n})$ 是第几个？`, a: (s * (s + 1)) / 2 + m + 1, note: `和小于 ${s} 的有 $${s ? `1+\\cdots+${s}` : '0'}=${(s * (s + 1)) / 2}$ 个，和为 ${s} 的里面它是第 ${m + 1} 个` };
  }, 60),
  quiz('numbered-set', '写出与正整数的双射', '输入 n 的表达式。', 'value', (d) => {
    const [kind, first, step, k] = [d.int(0, 3), d.int(-9, 12), d.int(2, 7), d.int(1, 5)];
    const ask = (values: number[]) => `把集合 $\\{${values.join(',')},\\ldots\\}$ 的元素从小到大编号为 $f(1),f(2),f(3),\\ldots$，`;
    if (kind < 2) return { q: `${ask(upTo(4, 0).map((n) => first + n * step))}相邻两数的差都相同，求 $f(n)$`, a: sum([step, 'n'], [first - step, '']), note: `每次增加 ${step}，再由 $f(1)=${first}$ 定常数` };
    if (kind === 2) return { q: `${ask(upTo(4, k).map((n) => n * n))}它们是不小于 ${k * k} 的完全平方数，求 $f(n)$`, a: k === 1 ? 'n^2' : `(n+${k - 1})^2`, note: `$f(1)=${k}^2$` };
    return { q: `${ask(upTo(4, k).map((n) => 2 ** n))}它们是不小于 ${2 ** k} 的 2 的幂，求 $f(n)$`, a: k === 1 ? '2^n' : `2^{n+${k - 1}}`, note: `$f(1)=2^{${k}}$` };
  }, 40),
  claims('cardinality-facts', '可数与不可数的性质', [
    ['正偶数与正整数“一样多”', true, '$f(n)=2n$ 是双射'],
    ['可数集的每个无限子集都是可数无限集', true, '按原来的次序依次编号'],
    ['$(0,1)$ 与 $\\mathbb{R}$ 之间有双射', true, '例如 $f(x)=\\tan\\left(\\pi x-\\frac{\\pi}{2}\\right)$'],
    ['两个可数集的并仍是可数集', true, '两个列表交替地排'],
    ['可数个可数集的并仍是可数集', true, '沿对角线编号'],
    ['所有的无限集都等势', false, '$\\mathbb{R}$ 与 $\\mathbb{N}$ 之间没有双射'],
    ['对任何集合 $A$，$A$ 与它的幂集之间都没有双射', true, '康托尔定理'],
    ['从不可数集中去掉可数个元素，剩下的仍不可数', true, '否则原来的集合是两个可数集的并'],
    ['有限集可以与它的一个真子集等势', false, '真子集的元素更少'],
    ['$\\mathbb{N}$ 可以与它的一个真子集等势', true, '例如正整数集：$f(n)=n+1$'],
    ['有理数在数轴上稠密，所以有理数集不可数', false, '稠密与可数无关，$\\mathbb{Q}$ 是可数集'],
    ['两个不可数集的交一定不可数', false, '$[0,1]$ 与 $[1,2]$ 的交只有一个元素'],
    ['平面 $\\mathbb{R}^2$ 与直线 $\\mathbb{R}$ 等势', true, '例如把两个小数的各位数字交替地排'],
    ['若有从 $\\mathbb{N}$ 到 $S$ 的满射，则 $S$ 是有限集或可数无限集', true, '把 $S$ 的每个元素对应到它最早的编号'],
    ['若有从 $A$ 到 $B$ 的单射，也有从 $B$ 到 $A$ 的单射，则 $A$ 与 $B$ 等势', true, '康托尔-伯恩斯坦定理'],
  ], 30),
]);

const KINDS = ['只是单射', '只是满射', '双射', '都不是'];
const KIND = '输入 1 只是单射、2 只是满射、3 双射、4 都不是。';
const kindOf = (isInjective: boolean, isSurjective: boolean) => (isInjective ? (isSurjective ? 3 : 1) : isSurjective ? 2 : 4);
const kindAnswer = (kind: number) => [`${kind}`, KINDS[kind - 1]];
const [R, Z, N, HALF, PLUS] = ['\\mathbb{R}', '\\mathbb{Z}', '\\mathbb{N}', '[0,+\\infty)', '(0,+\\infty)'];
const MAPS: [from: string, to: string, rule: string, kind: 1 | 2 | 3 | 4, note: string][] = [
  [R, R, 'f(x)=x^2', 4, '$f(-1)=f(1)$，而且取不到负数'], [R, HALF, 'f(x)=x^2', 2, '$f(-1)=f(1)$；每个 $y\\ge0$ 都取到'], [HALF, R, 'f(x)=x^2', 1, '$x\\ge0$ 时递增，但取不到负数'], [HALF, HALF, 'f(x)=x^2', 3, '$x\\ge0$ 时递增，每个 $y\\ge0$ 都取到'],
  [R, R, 'f(x)=x^3', 3, '递增，值域为 $\\mathbb{R}$'], [R, R, 'f(x)=x^3-x', 2, '$f(0)=f(1)$；值域为 $\\mathbb{R}$'], [R, R, 'f(x)=2x-5', 3, '每个 $y$ 恰有一个 $x=\\frac{y+5}{2}$'],
  [R, R, 'f(x)=2^x', 1, '递增，但只取正数'], [R, PLUS, 'f(x)=2^x', 3, '递增，值域为 $(0,+\\infty)$'], [PLUS, R, 'f(x)=\\ln x', 3, '递增，值域为 $\\mathbb{R}$'], [R, HALF, 'f(x)=|x|', 2, '$f(-1)=f(1)$；每个 $y\\ge0$ 都取到'],
  [R, '[-1,1]', 'f(x)=\\sin x', 2, '周期函数不是单射；值域为 $[-1,1]$'], [R, R, 'f(x)=\\sin x', 4, '周期函数不是单射，而且取不到 2'], ['\\left(-\\frac{\\pi}{2},\\frac{\\pi}{2}\\right)', R, 'f(x)=\\tan x', 3, '在这个区间上递增，值域为 $\\mathbb{R}$'],
  [Z, Z, 'f(n)=2n', 1, '不同的数有不同的像，但取不到奇数'], [Z, Z, 'f(n)=n+3', 3, '每个 $m$ 恰有一个 $n=m-3$'], [Z, Z, 'f(n)=n^2', 4, '$f(-1)=f(1)$，而且取不到 2'], [Z, Z, 'f(n)=\\left\\lfloor\\frac{n}{2}\\right\\rfloor', 2, '$f(0)=f(1)$；$f(2m)=m$'],
  [N, N, 'f(n)=n+1', 1, '取不到 0（这里 $0\\in\\mathbb{N}$）'], [Z, N, 'f(n)=|n|', 2, '$f(-1)=f(1)$；每个自然数都取到'], [HALF, R, 'f(x)=\\sqrt{x}', 1, '递增，但取不到负数'],
  [`${Z}\\times${Z}`, Z, 'f(m,n)=m+n', 2, '$f(0,1)=f(1,0)$；$f(m,0)=m$'], [Z, `${Z}\\times${Z}`, 'f(n)=(n,n)', 1, '不同的数有不同的像，但取不到 $(0,1)$'],
];

export const mapKinds = group('injective-surjective', '单射、满射与双射', [
  quiz('finite-map-kind', '有限集之间的映射', KIND, 'word', (d) => {
    const wanted = d.int(1, 4);
    for (;;) {
      const [n, m] = [d.int(3, 4), d.int(2, 4)];
      const values = Array.from({ length: n }, () => d.int(0, m - 1));
      const size = new Set(values).size;
      if (kindOf(size === n, size === m) !== wanted) continue;
      const letters = [...'abcd'].slice(0, m);
      const missing = letters.find((_, place) => !values.includes(place));
      const twice = values.findIndex((value, place) => values.indexOf(value) !== place);
      const reasons = [twice < 0 ? '没有两个元素的像相同' : `$f(${values.indexOf(values[twice]) + 1})=f(${twice + 1})$，不是单射`, missing ? `取不到 $${missing}$，不是满射` : '每个字母都取到'];
      return { q: `$f:${setText(upTo(n))}\\to${setText(letters)}$，$${values.map((value, place) => `f(${place + 1})=${letters[value]}`).join('$，$')}$。$f$ 是哪一种？`, a: kindAnswer(wanted), note: reasons.join('；') };
    }
  }, 30),
  quiz('map-kind', '函数是哪一种', KIND, 'word', (d) => {
    const [from, to, rule, kind, note] = d.pick(MAPS);
    return { q: `$f:${from}\\to ${to}$，$${rule}$。$f$ 是哪一种？`, a: kindAnswer(kind), note };
  }, 40),
  quiz('injective-domain', '成为单射的区间', NUMBER, 'number', (d) => {
    const [h, c, a, isLeft] = [d.int(-6, 6), d.int(-9, 9), d.pick([1, 1, 2, -1]), d.is()];
    return { q: `$f(x)=${poly([a, -2 * a * h, a * h * h + c])}$ 在 $${isLeft ? '(-\\infty,k]' : '[k,+\\infty)'}$ 上是单射，求 $k$ 的最${isLeft ? '大' : '小'}值`, a: h, note: '二次函数在对称轴的一侧单调，越过对称轴就有两个 $x$ 对应同一个值' };
  }, 40),
  quiz('surjective-onto', '成为满射的到达域', '输入集合 B，用区间或不等式。', 'set', (d) => {
    const [kind, h, c, s, k] = [d.int(0, 3), d.int(-5, 5), d.int(-9, 9), d.sign(), d.int(1, 9)];
    const [rule, B] = ([
      [poly([s, -2 * s * h, s * h * h + c]), s > 0 ? above(c, true) : below(c, true)],
      [`${s < 0 ? '-' : ''}3^x${c ? signed(c) : ''}`, s > 0 ? above(c) : below(c)],
      [`${s < 0 ? '-' : ''}|${sum([1, 'x'], [-h, ''])}|${c ? signed(c) : ''}`, s > 0 ? above(c, true) : below(c, true)],
      [`${k === 1 ? '' : k}\\sin x${c ? signed(c) : ''}`, interval(c - k, c + k, true, true)],
    ])[kind];
    return { q: `$f:\\mathbb{R}\\to B$，$f(x)=${rule}$ 是满射，求 $B$`, a: B, note: '满射的到达域恰好是值域' };
  }, 40),
  quiz('count-maps', '映射的个数', NUMBER, 'number', (d) => {
    const [kind, m, n] = [d.int(0, 3), d.int(2, 5), d.int(2, 5)];
    const from = (a: number, b: number) => `从含 ${a} 个元素的集合到含 ${b} 个元素的集合，有多少个`;
    if (kind === 0) return { q: `${from(m, n)}映射？`, a: n ** m, note: `每个元素有 ${n} 种像：$${n}^${m}$` };
    if (kind === 1) return { q: `${from(m, n)}单射？`, a: m > n ? 0 : factorial(n) / factorial(n - m), note: m > n ? '元素比到达域多，必有两个元素的像相同（抽屉原理）' : `像各不相同：从 ${n} 个中取 ${m} 个排列` };
    if (kind === 2) return { q: `${from(n, n)}双射？`, a: factorial(n), note: `就是全排列：$${n}!$` };
    const to = d.int(2, 3);
    return { q: `${from(m, to)}满射？`, a: upTo(to).reduce((all, k) => all + (-1) ** (to - k) * choose(to, k) * k ** m, 0), note: m < to ? '元素比到达域少，不可能取到每个元素' : to === 2 ? '全部映射减去只取一个值的 2 个' : `全部减去漏掉元素的：$3^${m}-3\\cdot2^${m}+3$` };
  }, 50),
  claims('map-facts', '单射与满射的性质', [
    ['两个单射的复合（有意义时）是单射', true, '不同的 $x$ 在两步中都保持不同'],
    ['若 $g\\circ f$ 是单射，则 $f$ 是单射', true, '$f(a)=f(b)$ 推出 $g(f(a))=g(f(b))$'],
    ['若 $g\\circ f$ 是单射，则 $g$ 是单射', false, '$g$ 在 $f$ 的值域以外可以重复'],
    ['若 $g\\circ f$ 是满射，则 $g$ 是满射', true, '每个值都是 $g(f(a))$'],
    ['若 $g\\circ f$ 是满射，则 $f$ 是满射', false, '$f$ 可以漏掉 $g$ 不需要的元素'],
    ['$f:A\\to B$ 有反函数 $B\\to A$，当且仅当 $f$ 是双射', true, '每个 $b$ 恰有一个原像'],
    ['$A$ 为有限集时，单射 $f:A\\to A$ 一定是满射', true, '像有 $|A|$ 个不同的元素'],
    ['$A$ 为无限集时，单射 $f:A\\to A$ 一定是满射', false, '例如 $\\mathbb{N}$ 上的 $f(n)=n+1$'],
    ['严格递增的函数一定是单射', true, '$a<b$ 推出 $f(a)<f(b)$'],
    ['$\\mathbb{R}$ 上的单射一定是单调函数', false, '例如 $x\\ne0$ 时 $f(x)=\\frac{1}{x}$，$f(0)=0$'],
    ['每条水平直线与图象最多有一个公共点时，函数是单射', true, '同一个值最多对应一个 $x$'],
    ['定义域为 $\\mathbb{R}$ 的偶函数不可能是单射', true, '$f(-1)=f(1)$'],
    ['把到达域换成值域，任何函数都成为满射', true, '值域中的每个元素都有原像'],
    ['满射把不同的元素对应到不同的像', false, '这是单射的定义'],
  ], 30),
]);
