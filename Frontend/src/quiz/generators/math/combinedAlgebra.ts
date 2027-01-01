import { facts, group, INTERVAL, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { above, bracketed, closed, fr, INF, interval, open, poly, root, signed, sum, type Dice, type Fraction } from '../tools';
import { awayFrom, power, quotient, times, z, type Pair } from './complex';

/** Problems with more than one step. Each quiz has one combination, and its note has the steps. */

/** The numbers up to `end`, or from it, without some. */
function rayWithout(end: number, isUp: boolean, holes: number[]) {
  const inside = holes.filter((hole) => (isUp ? hole >= end : hole <= end)).sort((a, b) => a - b);
  const cuts = [isUp ? end : '-\\infty', ...inside.filter((hole) => hole !== end), isUp ? INF : end];
  const isEndOut = inside.includes(end);
  return cuts.slice(1).map((high, place) => {
    const low = cuts[place];
    return interval(low, high, isUp && !place && !isEndOut, !isUp && place === cuts.length - 2 && !isEndOut);
  }).join('\\cup');
}

const shift = (value: number) => (value ? `x${signed(value)}` : 'x');
const BOTH = '先奇偶，后增减，例如“偶减”（也可输入 e d）。';
const PARITIES = { odd: ['奇', '奇函数', 'o'], even: ['偶', '偶函数', 'e'] };
const TRENDS = { up: ['增', '增函数', '单调递增', 'u'], down: ['减', '减函数', '单调递减', 'd'] };

export const combinedFunctions = group('functions-combined', '函数的综合', [
  quiz('domain-root-over-square', '根式与二次分母', INTERVAL, 'set', (d) => {
    const [h, k, isUp] = [d.int(-4, 4), d.int(1, 4), d.is()];
    const below = d.is(0.7) ? { text: `x^2-${k * k}`, holes: [-k, k] } : { text: poly([1, -(k + h), k * h]).replace(/\+?-?0$/, ''), holes: [k, h] };
    const top = isUp ? shift(-h) : sum([h, ''], [-1, 'x']);
    return { q: `函数 $y=\\frac{\\sqrt{${top}}}{${below.text}}$ 的定义域`, a: rayWithout(h, isUp, [...new Set(below.holes)]), note: `① $${top}\\ge0$；② 分母不为 0，去掉 $${[...new Set(below.holes)].map((hole) => `x=${hole}`).join(',')}$ 中在范围内的点` };
  }, 75),
  quiz('inverse-on-interval', '有定义域的反函数', '输入反函数和它的定义域，例如 y=(x-2)/2, [4,8]。', 'parts', (d) => {
    const [k, b, low, size] = [d.pick([2, 3, 4, -2, -3]), d.other(-6, 6), d.int(-3, 3), d.int(1, 4)];
    const ends = [k * low + b, k * (low + size) + b].sort((x, y) => x - y);
    const top = k > 0 ? shift(-b) : sum([b, ''], [-1, 'x']);
    return { q: `求函数 $y=${sum([k, 'x'], [b, ''])}$（$x\\in${closed(low, low + size)}$）的反函数及其定义域`, a: `y=\\frac{${top}}{${Math.abs(k)}},${closed(ends[0], ends[1])}`, note: '① 解出 $x$，再交换 $x$ 与 $y$；② 反函数的定义域是原函数的值域' };
  }, 75),
  quiz('inverse-square-side', '二次函数一侧的反函数', '输入反函数和它的定义域，例如 y=sqrt(x-1), x>=1。', 'parts', (d) => {
    const [c, isRight] = [d.other(-9, 9), d.is()];
    return { q: `求函数 $y=x^2${signed(c)}$（$x${isRight ? '\\ge' : '\\le'}0$）的反函数及其定义域`, a: `y=${isRight ? '' : '-'}\\sqrt{${shift(-c)}},${above(c, true)}`, note: `① $x^2=y${signed(-c)}$；② 由原来的 $x${isRight ? '\\ge' : '\\le'}0$ 选${isRight ? '正' : '负'}根；③ 反函数的定义域是原函数的值域` };
  }, 60),
  quiz('power-parity-trend', '幂函数的奇偶性与单调性', BOTH, 'word', (d) => {
    const [top, below, isDown] = [d.int(1, 5), d.pick([1, 1, 3, 5]), d.is()];
    const p = fr(isDown ? -top : top, below);
    const [first, second] = [PARITIES[p.n % 2 ? 'odd' : 'even'], TRENDS[isDown ? 'down' : 'up']];
    const answers = first.flatMap((one) => second.flatMap((other) => [`${one}${other}`, `${one},${other}`, `${one}、${other}`]));
    return { q: `函数 $y=x^{${p}}$ 的奇偶性，以及它在 $(0,+\\infty)$ 上的单调性`, a: answers, note: '分母为奇数时，分子为奇数则为奇函数，为偶数则为偶函数；指数为正则递增，为负则递减' };
  }, 30),
  quiz('trend-shifted', '平移后的单调性', '输入“增”或“减”（也可输入 u / d）。', 'word', (d) => {
    const [h, k, isRight] = [d.other(-5, 5), d.pick([1, 2, 3, -1, -2]), d.is()];
    const inner = shift(-h);
    const front = k === 1 ? '' : k === -1 ? '-' : `${k}`;
    const [text, isUp, isBothSides] = d.pick<[string, boolean, boolean]>([
      [`${front}\\sqrt{${inner}}`, k > 0, false], [`\\frac{${k}}{${inner}}`, k < 0, true], [`${front}|${inner}|`, k > 0 === isRight, true], [`${front}(${inner})^2`, k > 0 === isRight, true],
    ]);
    const isAbove = !isBothSides || isRight;
    return { q: `$y=${text}$ 在 $${isAbove ? open(h, INF) : open('-\\infty', h)}$ 上`, a: TRENDS[isUp ? 'up' : 'down'], note: `由 $x$ 换成 $${inner}$ 是左右平移，分界点为 $x=${h}$${k < 0 ? '；前面的负号使单调性相反' : ''}` };
  }, 25),
  quiz('power-facts', '判断幂函数的说法', YES_NO, 'word', (d) => {
    const [top, below, isMinus] = [d.int(1, 5), d.pick([1, 2, 3]), d.is()];
    const p = fr(isMinus ? -top : top, below);
    const isRootOut = p.d % 2 === 0;
    const kind = isRootOut ? '非奇非偶函数' : p.n % 2 ? '奇函数' : '偶函数';
    const domain = isRootOut ? (isMinus ? '(0,+\\infty)' : '[0,+\\infty)') : isMinus ? '\\{x\\mid x\\ne0\\}' : '\\mathbb{R}';
    const isTrue = d.is();
    const wrongKind = d.pick(['奇函数', '偶函数', '非奇非偶函数'].filter((other) => other !== kind));
    const wrongDomain = d.pick(['(0,+\\infty)', '[0,+\\infty)', '\\{x\\mid x\\ne0\\}', '\\mathbb{R}'].filter((other) => other !== domain));
    const [text, note] = d.pick<[string, string]>([
      [`是${isTrue ? kind : wrongKind}`, `它是${kind}`],
      [`的定义域为 $${isTrue ? domain : wrongDomain}$`, `定义域为 $${domain}$`],
      [`在 $(0,+\\infty)$ 上单调递${isMinus !== isTrue ? '增' : '减'}`, `指数为${isMinus ? '负，递减' : '正，递增'}`],
      [`的图象过点 $${isTrue ? '(1,1)' : '(1,0)'}$`, '幂函数的图象都过点 $(1,1)$'],
    ]);
    return { q: `正确吗？函数 $y=x^{${p}}$ ${text}`, a: yes(isTrue), note };
  }, 25),
]);

const SMALL = { 2: ['0.5', '\\frac{1}{2}'], 3: ['\\frac{1}{3}'], 4: ['\\frac{1}{4}', '0.25'], 5: ['0.2', '\\frac{1}{5}'], 10: ['0.1'] } as const;
const BASES = [2, 3, 4, 5, 10] as const;
/** A logarithm with a whole value, and this value. */
function wholeLog(d: Dice, base: keyof typeof SMALL, isSmall: boolean): [string, number] {
  const size = d.int(1, base === 2 ? 5 : base === 3 ? 4 : 3);
  return [`\\log_{${isSmall ? d.pick(SMALL[base]) : base}}${base ** size}`, isSmall ? -size : size];
}

/** One line about y=a^x or y=log_a x that is right or wrong, for a base above or below 1. */
function curveFact(d: Dice, isLog: boolean) {
  const isLarge = d.is();
  const base = isLarge ? d.pick(isLog ? ['3', '2', '5', '1.5'] : ['3', '2', '10', '1.5']) : d.pick(['\\frac{1}{2}', '0.3', '\\frac{1}{3}', '0.5']);
  const isGeneral = d.is(0.25);
  const isTrue = d.is();
  const rows: [string, string, string][] = isLog
    ? [
        ['图象过点 $(1,0)$', '图象过点 $(0,1)$', '$\\log_a1=0$'],
        ['定义域为 $(0,+\\infty)$', '定义域为 $\\mathbb{R}$', '真数必须大于 0'],
        ['值域为 $\\mathbb{R}$', '值域为 $(0,+\\infty)$', '对数可以是任何实数'],
        ['图象都在 y 轴右侧', '图象都在 x 轴上方', '定义域为 $(0,+\\infty)$，值域为 $\\mathbb{R}$'],
      ]
    : [
        ['图象过点 $(0,1)$', '图象过点 $(1,0)$', '$a^0=1$'],
        ['定义域为 $\\mathbb{R}$', '定义域为 $(0,+\\infty)$', '指数可以是任何实数'],
        ['值域为 $(0,+\\infty)$', '值域为 $\\mathbb{R}$', '$a^x>0$'],
        ['图象都在 x 轴上方', '图象都在 y 轴右侧', '定义域为 $\\mathbb{R}$，值域为 $(0,+\\infty)$'],
      ];
  if (!isGeneral) {
    const trend = (isUp: boolean) => `在定义域上单调递${isUp ? '增' : '减'}`;
    rows.push([trend(isLarge), trend(!isLarge), '$a>1$ 时递增，$0<a<1$ 时递减']);
    const side = (isMore: boolean) => (isLog ? `当 $x>1$ 时，$y${isMore ? '>' : '<'}0$` : `当 $x>0$ 时，${isMore ? '$y>1$' : '$0<y<1$'}`);
    rows.push([side(isLarge), side(!isLarge), isLog ? '$a>1$ 且 $x>1$ 时 $\\log_ax>0$；$0<a<1$ 时相反' : '$a>1$ 且 $x>0$ 时 $a^x>1$；$0<a<1$ 时相反']);
  }
  const [right, wrong, note] = d.pick(rows);
  const letter = isGeneral ? 'a' : base;
  const curve = isLog ? `\\log_{${letter}}x` : `${letter.startsWith('\\') ? `\\left(${letter}\\right)` : letter}^x`;
  return { q: `正确吗？函数 $y=${curve}$${isGeneral ? '（$a>0$ 且 $a\\ne1$）' : ''}：${isTrue ? right : wrong}`, a: yes(isTrue), note };
}

export const combinedLogarithms = group('logs-combined', '指数与对数的综合', [
  quiz('log-mixed-sum', '不同底的对数相加减', NUMBER, 'number', (d) => {
    const [base, isMinus, isFirst] = [d.pick(BASES), d.is(), d.is()];
    const [[p, a], [q, b]] = [wholeLog(d, base, !isFirst), wholeLog(d, base, isFirst)];
    return { q: `$${p}${isMinus ? '-' : '+'}${q}$`, a: isMinus ? a - b : a + b, note: `底数互为倒数时，对数互为相反数：$${p}=${a}$，$${q}=${b}$` };
  }, 30),
  quiz('log-mixed-quotient', '不同底的对数之商与积', NUMBER, 'number', (d) => {
    const [first, second] = d.shuffled(BASES);
    const [[p, a], [q, b]] = [wholeLog(d, first, d.is(0.3)), wholeLog(d, second, d.is(0.3))];
    const isProduct = d.is(0.3);
    return { q: isProduct ? `$${p}\\cdot${q}$` : `$\\frac{${p}}{${q}}$`, a: isProduct ? a * b : fr(a, b), note: `分别求值，底数不同不能约去：$${p}=${a}$，$${q}=${b}$` };
  }, 30),
  quiz('exponential-facts', '判断指数函数的说法', YES_NO, 'word', (d) => curveFact(d, false), 20),
  quiz('logarithm-facts', '判断对数函数的说法', YES_NO, 'word', (d) => curveFact(d, true), 20),
  facts('log-law-facts', '对数法则的对错', [
    ['$\\log_ab=\\frac{\\ln b}{\\ln a}$', true, '换底公式：真数在上，底数在下'], ['$\\log_ab=\\frac{\\ln a}{\\ln b}$', false, '$\\log_ab=\\frac{\\ln b}{\\ln a}$'],
    ['$\\log_ab\\cdot\\log_ba=1$', true, '两者互为倒数'], ['$\\lg(ab)=\\lg a+\\lg b$', true, '积的对数等于对数的和'], ['$\\lg(ab)=\\lg a\\cdot\\lg b$', false, '$\\lg(ab)=\\lg a+\\lg b$'],
    ['$\\lg(a+b)=\\lg a+\\lg b$', false, '和的对数没有公式'], ['$\\lg\\frac{a}{b}=\\lg a-\\lg b$', true, '商的对数等于对数的差'], ['$\\lg\\frac{a}{b}=\\frac{\\lg a}{\\lg b}$', false, '$\\lg\\frac{a}{b}=\\lg a-\\lg b$，而 $\\frac{\\lg a}{\\lg b}=\\log_ba$'],
    ['$\\log_ab^n=n\\log_ab$', true, '指数可以移到前面'], ['$(\\log_ab)^n=n\\log_ab$', false, '只有真数的指数才能移到前面'], ['$\\log_{a^n}b=\\frac{1}{n}\\log_ab$', true, '底数的指数移到前面时取倒数'], ['$\\log_{a^n}b=n\\log_ab$', false, '$\\log_{a^n}b=\\frac{1}{n}\\log_ab$'], ['$a^{\\log_ab}=b$', true, '这是对数的定义'],
  ].map(([text, isTrue, note]) => [`${text}（各字母为正数，底数不为 1）`, isTrue, note] as [string, boolean, string])),
]);

const FORMULA = '用 n 表示。';
const GEOMETRIC = '在等比数列 $\\{a_n\\}$ 中';
/** A fraction times q^n - 1, for the sum of a geometric sequence. */
function geometricSum(a: number, q: number) {
  const factor = fr(a, q - 1);
  const inner = `${bracketed(q)}^{n}-1`;
  const isPlain = Math.abs(factor.n) === 1;
  // Without a minus before it: (1-(-2)^n)/3.
  const text = factor.n < 0 ? `1-${bracketed(q)}^{n}` : inner;
  const top = isPlain ? text : `${Math.abs(factor.n)}\\left(${text}\\right)`;
  return factor.d === 1 ? top : `\\frac{${top}}{${factor.d}}`;
}

export const combinedSequences = group('sequences-combined', '数列的综合', [
  quiz('sum-with-next', '由 k S_n = a_{n+1} - c 求 S_n', FORMULA, 'value', (d) => {
    const [k, a] = [d.int(1, 5), d.int(1, 6)];
    return { q: `等比数列 $\\{a_n\\}$ 的前 $n$ 项和满足 $${k === 1 ? '' : k}S_n=a_{n+1}-${a}$，求 $S_n$`, a: geometricSum(a, k + 1), note: `① 与上一式相减得 $${k === 1 ? '' : k}a_n=a_{n+1}-a_n$，所以 $q=${k + 1}$；② 令 $n=1$ 得 $a_1=${a}$；③ 求和` };
  }, 120),
  quiz('geometric-sum-minus', '公比为负时的 S_n', FORMULA, 'value', (d) => {
    const [a, q] = [d.other(-4, 6), d.pick([-2, -3, -4])];
    return { q: `$a_1=${a}$，$a_{n+1}=${q}a_n$，求 $S_n$`, a: geometricSum(a, q), note: `① $q=${q}$；② $S_n=\\frac{a_1(1-q^n)}{1-q}$，注意 $1-q=${1 - q}$，且 $q$ 要加括号` };
  }, 75),
  quiz('geometric-from-ends', '由相隔的两项求中间项', NUMBER, 'number', (d) => {
    const [a, q, first, isSecond] = [d.other(-5, 5), d.pick([2, 3, -2, -3]), d.int(1, 4), d.is()];
    return { q: `${GEOMETRIC}（公比为实数），$a_{${first}}=${a}$，$a_{${first + 3}}=${a * q ** 3}$，求 $a_{${first + (isSecond ? 2 : 1)}}$`, a: a * q ** (isSecond ? 2 : 1), note: `① $q^3=\\frac{a_{${first + 3}}}{a_{${first}}}=${q ** 3}$，得 $q=${q}$；② 从 $a_{${first}}$ 逐项乘以 $q$` };
  }, 45),
  quiz('reciprocal-sum', '倒数数列的前 n 项和', FORMULA, 'value', (d) => {
    const [b, k] = [d.int(1, 5), d.int(1, 5)];
    return { q: `$a_1=${fr(1, b)}$，$a_{n+1}=\\frac{a_n}{1+${k === 1 ? '' : k}a_n}$，$b_n=\\frac{1}{a_n}$，求 $\\{b_n\\}$ 的前 $n$ 项和`, a: sum([fr(k, 2), 'n^2'], [fr(2 * b - k, 2), 'n']), note: `① 取倒数得 $b_{n+1}=b_n+${k}$；② $b_1=${b}$，$b_n=${sum([k, 'n'], [b - k, ''])}$；③ 用等差数列的求和公式` };
  }, 120),
  quiz('recursion-two-back', '由前两项递推', NUMBER, 'number', (d) => {
    const [a, b, p, q, n] = [d.int(-2, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.int(4, 5)];
    const all = [a, b];
    while (all.length < n) all.push(p * all[all.length - 1] + q * all[all.length - 2]);
    return { q: `$a_1=${a}$，$a_2=${b}$，$a_n=${sum([p, 'a_{n-1}'], [q, 'a_{n-2}'])}$（$n\\ge3$），求 $a_{${n}}$`, a: all[n - 1], note: `逐项计算：$${all.slice(2).map((value, place) => `a_{${place + 3}}=${value}`).join(',\\;')}$` };
  }, 60),
  quiz('arithmetic-both', '由两项求首项与公差', '输入 a_1 和 d，例如 a_1=4, d=3。', 'parts', (d) => {
    const [a, step, m] = [d.int(-9, 9), d.other(-5, 5), d.int(2, 5)];
    const n = m + d.int(2, 6);
    return { q: `在等差数列 $\\{a_n\\}$ 中，$a_{${m}}=${a + (m - 1) * step}$，$a_{${n}}=${a + (n - 1) * step}$，求 $a_1$ 和 $d$`, a: `a_1=${a},d=${step}`, note: `① $d=\\frac{a_{${n}}-a_{${m}}}{${n - m}}$；② $a_1=a_{${m}}-${m === 2 ? '' : m - 1}d$` };
  }, 60),
  quiz('geometric-both', '由两项求首项与公比', '输入 a_1 和 q，例如 a_1=3, q=2。', 'parts', (d) => {
    const [a, q] = [d.other(-4, 4), d.pick([2, 3, -2, -3])];
    return { q: `${GEOMETRIC}（公比为实数），$a_2=${a * q}$，$a_5=${a * q ** 4}$，求 $a_1$ 和 $q$`, a: `a_1=${a},q=${q}`, note: `① $q^3=\\frac{a_5}{a_2}=${q ** 3}$；② $a_1=\\frac{a_2}{q}$` };
  }, 60),
]);

export const combinedComplex = group('complex-combined', '复数的综合', [
  quiz('complex-both-parts', '求实部与虚部', '依次输入实部和虚部，例如 3, -2。', 'parts', (d) => {
    const [a, b] = [[d.other(-4, 4), d.other(-4, 4)], [d.int(-3, 3), d.other(-3, 3)]] as Pair[];
    const [re, im] = times(a, b);
    return { q: `求复数 $(${z(a)})${b[0] ? `(${z(b)})` : `\\cdot ${b[1] < 0 ? `(${z(b)})` : z(b)}`}$ 的实部和虚部`, a: `${re},${im}`, note: '展开后用 $i^2=-1$。虚部是 $i$ 的系数，不含 $i$' };
  }, 45),
  quiz('complex-two-quotients', '两个商之和', '写成 a+bi 的形式。', 'value', (d) => {
    const [value, [p, q]] = [d.pick<Pair>([[0, 1], [0, -1], [1, 1], [-1, 1]]), d.shuffled([1, 2, 3])];
    const [first, second]: Pair[] = [[value[0] + p, value[1]], [value[0] + q, value[1]]];
    const all = (pair: Pair) => pair[0] ** 2 + pair[1] ** 2;
    const parts = [times(first, [second[0], -second[1]]), times(second, [first[0], -first[1]])];
    const total = [0, 1].map((at) => fr(parts[0][at], all(second)).plus(fr(parts[1][at], all(first))));
    return { q: `已知 $z=${z(value)}$，求 $\\frac{z+${p}}{z+${q}}+\\frac{z+${q}}{z+${p}}$`, a: sum([total[0], ''], [total[1], 'i']), note: `① 代入得 $${quotient(first, second)}$ 与 $${quotient(second, first)}$；② 相加` };
  }, 150),
  quiz('cross-distance', 'z^2 等于共轭的平方时的最小值', VALUE, 'value', (d) => {
    const [r, a, b] = [d.int(1, 2), d.other(-4, 4), d.other(-4, 4)];
    const toAxis = (along: number, away: number) => Math.max(Math.abs(along) - r, 0) ** 2 + away ** 2;
    return { q: `复数 $z$ 满足 $z^2=\\bar{z}^2$ 且 $|z|\\le${r}$，求 $${awayFrom(a, b)}$ 的最小值`, a: root(Math.min(toAxis(a, b), toAxis(b, a))), note: `① $z^2=\\bar{z}^2$ 说明 $z$ 是实数或纯虚数；② 所以 $z$ 在两条坐标轴上，且到原点的距离不超过 $${r}$；③ 求点 $(${a},${b})$ 到这两条线段的最短距离` };
  }, 120),
  quiz('root-difference-power', '两根的幂之差的平方', NUMBER, 'number', (d) => {
    const [p, q, n] = [d.pick([1, 1, 2, -1]), d.pick([1, 1, 2]), d.int(1, 4)];
    const im = power([p, q], n)[1];
    return { q: `$z_1$、$z_2$ 是方程 $${poly([1, -2 * p, p * p + q * q], 'z')}=0$ 的两个根，求 $(z_1^{${n}}-z_2^{${n}})^2$`, a: -4 * im * im || 0, note: `① 两根为 $${p}\\pm ${q === 1 ? '' : q}i$，互为共轭，它们的幂也互为共轭；② 差为 $2i$ 乘以虚部：$\\left(2\\cdot${bracketed(im)}\\,i\\right)^2$` };
  }, 120),
]);

const PROBABILITY = '输入概率。';
const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
const choose = (n: number, k: number) => (k > n ? 0 : factorial(n) / factorial(k) / factorial(n - k));
const chance = (d: Dice) => d.pick([fr(1, 2), fr(1, 3), fr(2, 3), fr(1, 4), fr(3, 4), fr(2, 5), fr(3, 5), fr(4, 5)]);
const KINDS: [string, number][] = [['出生的季节', 4], ['出生在星期几', 7], ['生肖', 12], ['出生的月份', 12]];
const NUMBERED = ['红', '白', '黑', '黄'];
const percent = (value: number) => `${value}%`;

/** Three shares that make 100 percent, with the good part of each. */
function factories(d: Dice) {
  const shares = d.shuffled(d.pick([[50, 30, 20], [40, 35, 25], [25, 25, 50], [40, 40, 20], [60, 30, 10], [45, 35, 20]]));
  const good = shares.map(() => d.pick([80, 85, 90, 95, 96, 98]));
  return { shares, good, text: `某产品由甲、乙、丙三厂生产，产量分别占 ${shares.map(percent).join('、')}，合格率分别为 ${good.map(percent).join('、')}。` };
}

const add = (values: Fraction[]) => values.reduce((all, value) => all.plus(value), fr(0));

export const combinedProbability = group('probability-combined', '概率的综合', [
  quiz('same-for-two', '两人的生肖、季节等相同', PROBABILITY, 'number', (d) => {
    const [[name, n], isSame] = [d.pick(KINDS), d.is()];
    return { q: `随机选 2 人，每人${name}有 ${n} 种等可能的结果，且相互独立，求两人${name}${isSame ? '相同' : '不同'}的概率`, a: isSame ? fr(1, n) : fr(n - 1, n), note: `第一人任意，第二人与他相同的概率为 $\\frac{1}{${n}}$` };
  }, 30),
  quiz('same-among-three', '三人中有相同的', PROBABILITY, 'number', (d) => {
    const [name, n] = d.pick<[string, number]>([...KINDS, ['骰子', 6], ['骰子', 6]]);
    const start = name === '骰子' ? '掷 3 枚骰子，求' : `随机选 3 人，每人${name}有 ${n} 种等可能的结果，且相互独立，求`;
    const what = name === '骰子' ? '点数' : name;
    const other = fr((n - 1) * (n - 2), n * n);
    const [text, a, note] = d.pick<[string, Fraction, string]>([
      [`至少两${name === '骰子' ? '枚' : '人'}${what}相同`, fr(1).minus(other), `用对立事件：$1-\\frac{${n}\\cdot${n - 1}\\cdot${n - 2}}{${n}^3}$`],
      [`三${name === '骰子' ? '枚' : '人'}${what}各不相同`, other, `$\\frac{${n}\\cdot${n - 1}\\cdot${n - 2}}{${n}^3}$`],
      [`恰有两${name === '骰子' ? '枚' : '人'}${what}相同`, fr(3 * (n - 1), n * n), `选出相同的两个有 3 种：$\\frac{3\\cdot${n}\\cdot${n - 1}}{${n}^3}$`],
    ]);
    return { q: `${start}${text}的概率`, a, note };
  }, 75),
  quiz('number-one-ball', '至少有一个 1 号球', PROBABILITY, 'number', (d) => {
    const colors = d.shuffled(NUMBERED).slice(0, d.int(2, 3));
    const counts = colors.map(() => d.int(1, 3));
    counts[0] = d.int(3, 4);
    const [all, ones] = [counts.reduce((a, b) => a + b), colors.length];
    const names = colors.map((color, at) => (counts[at] === 1 ? `${color}球 1 个（1 号）` : `${color}球 ${counts[at]} 个（1 至 ${counts[at]} 号）`));
    return { q: `袋中有${names.join('、')}，不放回地取出 2 个，求至少有一个 1 号球的概率`, a: fr(1).minus(fr(choose(all - ones, 2), choose(all, 2))), note: `① 共 ${all} 个球，其中 1 号球 ${ones} 个；② 对立事件：两个都不是 1 号球，$1-\\frac{\\binom{${all - ones}}{2}}{\\binom{${all}}{2}}$` };
  }, 75),
  quiz('three-all', '三人都解出', PROBABILITY, 'number', (d) => {
    const all = [chance(d), chance(d), chance(d)];
    return { q: `甲、乙、丙三人独立地解同一道题，解出的概率分别为 $${all[0]}$、$${all[1]}$、$${all[2]}$，求三人都解出的概率`, a: all[0].times(all[1]).times(all[2]), note: '相互独立事件同时发生，概率相乘' };
  }, 30),
  quiz('best-of-five', '五局三胜', PROBABILITY, 'number', (d) => {
    const [p, lost, isFirst] = [chance(d), d.int(0, 2), d.is(0.7)];
    const win = isFirst ? p : fr(1).minus(p);
    const lose = fr(1).minus(win);
    let a = fr(choose(2 + lost, lost)).times(win).times(win).times(win);
    for (let game = 0; game < lost; game += 1) a = a.times(lose);
    return { q: `甲、乙进行五局三胜制比赛，每局甲胜的概率为 $${p}$，各局相互独立，求${isFirst ? '甲' : '乙'}以 $3:${lost}$ 获胜的概率`, a, wrong: [a.times(fr(choose(3 + lost, lost), choose(2 + lost, lost))), a.times(fr(1, choose(2 + lost, lost))), fr(1).minus(a), win.times(win).times(win), a.times(win)], note: `${lost ? `最后一局必须是${isFirst ? '甲' : '乙'}胜，输的 ${lost} 局在前 ${2 + lost} 局中` : '连胜三局'}：$${lost ? `\\binom{${2 + lost}}{${lost}}` : ''}\\left(${win}\\right)^3${lost ? `\\left(${lose}\\right)^{${lost}}` : ''}$` };
  }, 90),
  quiz('three-factories', '三个工厂的产品', PROBABILITY, 'number', (d) => {
    const [{ shares, good, text }, isGood] = [factories(d), d.is()];
    const each = good.map((value) => (isGood ? value : 100 - value));
    const total = (parts: number[]) => `${add(parts.map((share, at) => fr(share * each[at], 10000))).value}`;
    const wrong = [[...shares].reverse(), [shares[1], shares[0], shares[2]], [shares[0], shares[2], shares[1]], [shares[0], shares[1], 0]].map(total);
    return { q: `${text}任取一件，求取到${isGood ? '合格品' : '不合格品'}的概率`, a: total(shares), wrong: [`${Number((1 - Number(total(shares))).toFixed(6))}`, ...wrong], note: `全概率公式：$${shares.map((share, at) => `${share / 100}\\times${each[at] / 100}`).join('+')}$` };
  }, 100),
  quiz('two-schools', '两校调查', PROBABILITY, 'number', (d) => {
    const size = d.int(3, 4);
    const [first, second] = [0, 1].map(() => Array.from({ length: size }, () => d.int(1, 6) * 10));
    const [m, n] = [first, second].map((counts) => counts.reduce((a, b) => a + b));
    const same = add(first.map((count, at) => fr(count * second[at], m * n)));
    const isSame = d.is();
    const rows = first.map((count, at) => `$${'ABCD'[at]}$：甲校 ${count} 人，乙校 ${second[at]} 人`);
    return { q: `调查两校学生最喜欢的软件，每人选一种。${rows.join('；')}。从两校各随机选 1 人，求两人最喜欢的软件${isSame ? '相同' : '不同'}的概率`, a: isSame ? same : fr(1).minus(same), wrong: [isSame ? fr(1).minus(same) : same, fr(1, size), fr(size - 1, size), fr(first.reduce((sum, count, at) => sum + (count + second[at]) ** 2, 0), (m + n) ** 2)], note: `甲校共 ${m} 人，乙校共 ${n} 人。先求相同的概率：同一种软件的概率相乘，再相加${isSame ? '' : '，最后用 1 减'}` };
  }, 150),
]);
