import { group, POINT, quiz, VALUE, YES_NO, yes } from '../quiz';
import { fr, gcd, interval, isSquare, piTimes, point, root, rootOf, signed, sum, surd, TRIPLES, type Dice, type Fraction } from '../tools';
import { circle, degrees, ellipse, generalCircle, LINE, line, over } from './geometry';
import { anyAngle, exact, inQuadrant, signOf } from './trigonometry';

/** Problems with more than one step. Each quiz has one combination, and its note has the steps. */

const crossing = (d: Dice) => {
  const [x, y] = [d.int(-5, 5), d.int(-5, 5)];
  for (;;) {
    const [[a, b], [m, n], [p, q]] = [[d.int(1, 3), d.other(-3, 3)], [d.int(1, 3), d.other(-3, 3)], [d.int(1, 4), d.other(-4, 4)]];
    if (a * n === b * m || p * b === a * q || p * n === m * q) continue;
    const text = `过直线 $${line(a, b, -a * x - b * y)}$ 与 $${line(m, n, -m * x - n * y)}$ 的交点`;
    return { x, y, p, q, text, other: `$${line(p, q, d.int(-9, 9))}$` };
  }
};

export const combinedLines = group('lines-combined', '直线与圆的综合', [
  quiz('crossing-perpendicular', '过交点的垂线', LINE, 'value', (d) => {
    const { x, y, p, q, text, other } = crossing(d);
    return { q: `求${text}，且与直线 ${other} 垂直的直线方程`, a: line(q, -p, p * y - q * x), note: `① 联立求交点 $(${x},${y})$；② 垂线的斜率为 $${fr(q, p)}$；③ 点斜式` };
  }, 120),
  quiz('crossing-parallel', '过交点的平行线', LINE, 'value', (d) => {
    const { x, y, p, q, text, other } = crossing(d);
    return { q: `求${text}，且与直线 ${other} 平行的直线方程`, a: line(p, q, -p * x - q * y), note: `① 联立求交点 $(${x},${y})$；② 平行线的斜率为 $${fr(-p, q)}$；③ 点斜式` };
  }, 120),
  quiz('line-meets-two-points', '与过两点的直线的交点', POINT, 'tuple', (d) => {
    const [x, y, k] = [d.int(-4, 4), d.int(-5, 5), d.other(-4, 4)];
    const m = d.other(-3, 3, k);
    const [s, t] = d.shuffled([-3, -2, -1, 1, 2, 3]);
    return {
      q: `直线 $l_1:y=${sum([k, 'x'], [y - k * x, ''])}$，直线 $l_2$ 过点 $A(${x + s},${y + m * s})$ 和 $B(${x + t},${y + m * t})$，求 $l_1$ 与 $l_2$ 的交点`,
      a: `(${x},${y})`,
      note: `① 由两点求斜率 $${m}$，得 $l_2:y=${sum([m, 'x'], [y - m * x, ''])}$；② 联立两条直线`,
    };
  }, 100),
  quiz('angle-from-points', '由两点求倾斜角', '输入角度（度）。', 'number', (d) => {
    const angle = d.pick([30, 45, 60, 120, 135, 150]);
    const [x, y, step] = [d.int(-4, 4), d.int(-3, 3), d.other(-3, 3)];
    const isDown = angle > 90 ? -1 : 1;
    const near = angle > 90 ? 180 - angle : angle;
    // The slope is 1, the root of 3, or 1 over the root of 3.
    const from = near === 30 ? point(surd(x, 3), y) : point(x, near === 60 ? surd(y, 3) : y);
    const to = near === 30 ? point(surd(x + step, 3), y + isDown * step) : point(x + step, near === 60 ? surd(y + isDown * step, 3) : y + isDown * step);
    return { q: `求过点 $${from}$ 和 $${to}$ 的直线的倾斜角`, a: degrees(angle), note: `① 斜率 $k=\\frac{y_2-y_1}{x_2-x_1}=${exact('tan', angle)}$；② $\\tan\\theta=k$，且 $0^\\circ\\le\\theta<180^\\circ$` };
  }, 45),
  quiz('point-from-distances', '由象限与距离求点', POINT, 'tuple', (d) => {
    const [quadrant, x, y, isGiven] = [d.int(1, 4), d.int(1, 9), d.int(1, 9), d.is()];
    const [a, b] = [quadrant === 1 || quadrant === 4 ? x : -x, quadrant <= 2 ? y : -y];
    const first = isGiven ? `横坐标为 $${a}$` : `到 y 轴的距离为 $${x}$`;
    return { q: `点 $M$ 在第${'一二三四'[quadrant - 1]}象限，${first}，到 x 轴的距离为 $${y}$，求 $M$`, a: `(${a},${b})`, note: '到 x 轴的距离为 $|y|$，到 y 轴的距离为 $|x|$，再由象限定符号' };
  }, 25),
  quiz('circle-both', '由标准方程求圆心和半径', '依次输入圆心和半径，例如 (2,-1), 3。', 'parts', (d) => {
    const [x, y, square] = [d.int(-7, 7), d.int(-7, 7), d.int(2, 36)];
    return { q: `$${circle(x, y, square)}$`, a: `(${x},${y}),${root(square)}`, note: '$(x-a)^2+(y-b)^2=r^2$ 的圆心为 $(a,b)$，半径为 $r$' };
  }, 30),
  quiz('circle-general-both', '由一般方程求圆心和半径', '依次输入圆心和半径，例如 (2,-1), 3。', 'parts', (d) => {
    const [x, y, square] = [d.int(-5, 5), d.other(-5, 5), d.int(2, 25)];
    return { q: `$${generalCircle(x, y, square)}$`, a: `(${x},${y}),${root(square)}`, note: `配方：$${circle(x, y, square)}$` };
  }, 75),
]);

/** The squares of a and b of an ellipse whose eccentricity is short. */
const ELLIPSES = [[25, 9], [25, 16], [9, 4], [9, 5], [9, 8], [4, 3], [4, 1], [16, 12], [16, 7], [12, 3], [8, 4], [20, 4], [13, 4], [10, 6], [6, 2], [100, 64], [36, 20], [36, 27]] as const;
const anyEllipse = (d: Dice) => {
  const [[a2, b2], isX] = [d.pick(ELLIPSES), d.is()];
  return { a2, b2, c2: a2 - b2, where: `焦点在 ${isX ? 'x' : 'y'} 轴上`, e: rootOf(fr(a2 - b2, a2)), text: isX ? ellipse(a2, b2) : ellipse(b2, a2) };
};
const HYPERBOLAS = [[9, 9], [9, 16], [16, 9], [1, 3], [3, 1], [9, 27], [4, 12], [4, 5], [4, 21], [1, 8], [25, 144], [2, 6], [4, 1], [1, 2], [5, 4]] as const;
const throughPoint = (d: Dice) => {
  const [x, y] = [d.int(1, 6), d.other(-8, 8)];
  return { text: `抛物线 $y^2=2px$ 经过点 $(${x},${y})$`, quarter: fr(y * y, 4 * x), first: `① 代入点得 $2p=${fr(y * y, x)}$` };
};

export const combinedConics = group('conics-combined', '圆锥曲线的综合', [
  quiz('ellipse-short-e', '由短轴与离心率写方程', LINE, 'value', (d) => {
    const { a2, b2, where, e, text } = anyEllipse(d);
    return { q: `椭圆中心在原点，${where}，短轴长为 $${surd(2, b2)}$，离心率为 $${e}$，求椭圆的方程`, a: text, note: `① $b^2=${b2}$；② $e^2=1-\\frac{b^2}{a^2}$，得 $a^2=${a2}$；③ 大的分母对应长轴` };
  }, 100),
  quiz('ellipse-focal-e', '由焦距与离心率写方程', LINE, 'value', (d) => {
    const { a2, b2, c2, where, e, text } = anyEllipse(d);
    return { q: `椭圆中心在原点，${where}，焦距为 $${surd(2, c2)}$，离心率为 $${e}$，求椭圆的方程`, a: text, note: `① 焦距为 $2c$，得 $c^2=${c2}$；② $a=\\frac{c}{e}$，得 $a^2=${a2}$；③ $b^2=a^2-c^2=${b2}$` };
  }, 100),
  quiz('hyperbola-a-from-e', '由离心率求 a', '输入 a。', 'value', (d) => {
    const [a2, b2] = d.pick(HYPERBOLAS);
    return { q: `双曲线 $\\frac{x^2}{a^2}-${over('y', b2)}=1$（$a>0$）的离心率为 $${rootOf(fr(a2 + b2, a2))}$，求 $a$`, a: root(a2), note: `① $e^2=1+\\frac{b^2}{a^2}$；② $a^2=\\frac{b^2}{e^2-1}=${a2}$` };
  }, 60),
  quiz('hyperbola-real-e', '由实轴与离心率写方程', LINE, 'value', (d) => {
    const [[a2, b2], isX] = [d.pick(HYPERBOLAS), d.is()];
    const text = isX ? `${over('x', a2)}-${over('y', b2)}=1` : `${over('y', a2)}-${over('x', b2)}=1`;
    return { q: `双曲线中心在原点，焦点在 ${isX ? 'x' : 'y'} 轴上，实轴长为 $${surd(2, a2)}$，离心率为 $${rootOf(fr(a2 + b2, a2))}$，求双曲线的方程`, a: text, note: `① $a^2=${a2}$；② $b^2=a^2(e^2-1)=${b2}$；③ 焦点所在的轴对应正项` };
  }, 100),
  quiz('asymptote-from-e', '由离心率求渐近线', '输入渐近线的正斜率。', 'value', (d) => {
    const [[a2, b2], isX] = [d.pick(HYPERBOLAS), d.is()];
    return { q: `焦点在 ${isX ? 'x' : 'y'} 轴上的双曲线，离心率为 $${rootOf(fr(a2 + b2, a2))}$，求渐近线的正斜率`, a: rootOf(isX ? fr(b2, a2) : fr(a2, b2)), note: `① $\\frac{b}{a}=\\sqrt{e^2-1}=${rootOf(fr(b2, a2))}$；② 焦点在 x 轴时斜率为 $\\frac{b}{a}$，在 y 轴时为 $\\frac{a}{b}$` };
  }, 60),
  quiz('parabola-point-focus', '由一点求焦点', POINT, 'tuple', (d) => {
    const { text, quarter, first } = throughPoint(d);
    return { q: `${text}，求它的焦点`, a: `\\left(${quarter},0\\right)`, note: `${first}；② 焦点为 $\\left(\\frac{p}{2},0\\right)$` };
  }, 45),
  quiz('parabola-point-directrix', '由一点求准线', LINE, 'value', (d) => {
    const { text, quarter, first } = throughPoint(d);
    return { q: `${text}，求它的准线`, a: `x=${quarter.times(-1)}`, note: `${first}；② 准线为 $x=-\\frac{p}{2}$` };
  }, 45),
  quiz('conic-condition', 'm、n 满足的条件', '输入 m、n 的条件，例如 m>n>0 或 mn<0。', 'condition', (d) => {
    const isBelow = d.is();
    const equation = isBelow ? '\\frac{x^2}{m}+\\frac{y^2}{n}=1' : 'mx^2+ny^2=1';
    const [name, factors, below] = d.pick<[string, string, string]>([
      ['椭圆（不是圆）', 'm>0,n>0,m\\ne n', 'm>0,n>0,m\\ne n'], ['焦点在 x 轴上的椭圆', 'n>m>0', 'm>n>0'], ['焦点在 y 轴上的椭圆', 'm>n>0', 'n>m>0'],
      ['双曲线', 'mn<0', 'mn<0'], ['焦点在 x 轴上的双曲线', 'm>0>n', 'm>0>n'], ['焦点在 y 轴上的双曲线', 'n>0>m', 'n>0>m'], ['圆', 'm=n>0', 'm=n>0'],
    ]);
    return { q: `方程 $${equation}$ 表示${name}，$m$、$n$ 满足什么条件？`, a: isBelow ? below : factors, note: isBelow ? '分母大的对应椭圆的长轴；双曲线的焦点在分母为正的轴上' : '先化为 $\\frac{x^2}{1/m}+\\frac{y^2}{1/n}=1$：分母是 $\\frac{1}{m}$ 与 $\\frac{1}{n}$，大小关系与 $m$、$n$ 相反' };
  }, 45),
]);

/** A sum of roots with fractions before them: [[1/2, 1], [1/2, 3]] is \frac{1+\sqrt{3}}{2}. */
function sumOfRoots(terms: [Fraction, number][]) {
  const all = new Map<number, Fraction>();
  for (const [factor, inside] of terms) all.set(inside, (all.get(inside) ?? fr(0)).plus(factor));
  const kept = [...all].filter(([, factor]) => factor.n).sort(([a], [b]) => a - b);
  if (!kept.length) return '0';
  const below = kept.reduce((most, [, factor]) => (most * factor.d) / gcd(most, factor.d), 1);
  const top = sum(...kept.map(([inside, factor]): [Fraction, string] => [factor.times(below), inside === 1 ? '' : `\\sqrt{${inside}}`]));
  return below === 1 ? top : `\\frac{${top}}{${below}}`;
}

/** The exact values in the first quadrant, as a factor and the number below the root. */
const FIRST: [string, Fraction, number][] = ([30, 45, 60] as const).flatMap((angle): [string, Fraction, number][] => [
  [`\\sin${angle}^\\circ`, fr(1, 2), { 30: 1, 45: 2, 60: 3 }[angle]],
  [`\\cos${angle}^\\circ`, fr(1, 2), { 30: 3, 45: 2, 60: 1 }[angle]],
  [`\\tan${angle}^\\circ`, angle === 30 ? fr(1, 3) : fr(1), angle === 45 ? 1 : 3],
]);

/** A sine or a cosine with a root, and the other one: both are roots of whole numbers over `below`. */
function rootAngle(d: Dice) {
  for (;;) {
    const [below, square, quadrant] = [d.int(2, 6), d.int(2, 20), d.int(1, 4)];
    if (square < below * below && !isSquare(square) && fr(square, below * below).d === below * below) return { below, square, rest: below * below - square, quadrant };
  }
}

const HALF_RULE = {
  sin: '\\sin^2\\frac{\\alpha}{2}=\\frac{1-\\cos\\alpha}{2}',
  cos: '\\cos^2\\frac{\\alpha}{2}=\\frac{1+\\cos\\alpha}{2}',
  tan: '\\tan\\frac{\\alpha}{2}=\\frac{1-\\cos\\alpha}{\\sin\\alpha}',
};
type Name = keyof typeof HALF_RULE;
function halfOf(name: Name, { s, c, r }: { s: number; c: number; r: number }, quadrant: number) {
  if (name === 'tan') return `${fr(r - c, s)}`;
  const value = rootOf(fr(name === 'sin' ? r - c : r + c, 2 * r));
  return signOf(name, quadrant) > 0 ? value : `-${value}`;
}

const PAIRS = [['\\sin\\alpha\\cos\\alpha', 'sin', 'cos'], ['\\sin\\alpha\\tan\\alpha', 'sin', 'tan'], ['\\cos\\alpha\\tan\\alpha', 'cos', 'tan'], ['\\frac{\\sin\\alpha}{\\cos\\alpha}', 'sin', 'cos'], ['\\frac{\\sin\\alpha}{\\tan\\alpha}', 'sin', 'tan'], ['\\frac{\\tan\\alpha}{\\cos\\alpha}', 'tan', 'cos']] as const;
const QUADRANTS = '输入两个象限，例如 1, 3。';

export const combinedTrigonometry = group('trig-combined', '三角函数的综合', [
  ...(['sin', 'cos', 'tan'] as const).map((name) =>
    quiz(`${name}-half-from-sin`, `由 sin a 求 ${name}(a/2)`, VALUE, 'value', (d) => {
      const a = anyAngle(d);
      const range = `${piTimes(a.quadrant - 1, 2)}<\\alpha<${piTimes(a.quadrant, 2)}`;
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$，$${range}$，求 $\\${name}\\frac{\\alpha}{2}$`, a: halfOf(name, a, a.quadrant <= 2 ? 1 : 2), note: `① 由象限得 $\\cos\\alpha=${fr(a.c, a.r)}$；② $${HALF_RULE[name]}$；③ 由 $\\frac{\\alpha}{2}$ 的象限定符号` };
    }, 100)),
  quiz('half-negative-angle', '负角的半角', VALUE, 'value', (d) => {
    const [a, name] = [anyAngle(d, [4]), d.pick<Name>(['sin', 'cos', 'tan'])];
    return { q: `$\\cos\\alpha=${fr(a.c, a.r)}$，$-\\frac{\\pi}{2}<\\alpha<0$，求 $\\${name}\\frac{\\alpha}{2}$`, a: halfOf(name, a, 4), note: `① $-\\frac{\\pi}{4}<\\frac{\\alpha}{2}<0$，在第四象限；② $${HALF_RULE[name]}$` };
  }, 75),
  quiz('sin-double-root', '含根式时求 sin 2a', VALUE, 'value', (d) => {
    const [{ below, square, rest, quadrant }, isSin] = [rootAngle(d), d.is()];
    const [first, second]: Name[] = isSin ? ['sin', 'cos'] : ['cos', 'sin'];
    const [given, other] = [surd(fr(signOf(first, quadrant), below), square), surd(fr(signOf(second, quadrant), below), rest)];
    return { q: `$\\${first}\\alpha=${given}$，${inQuadrant(quadrant)}，求 $\\sin2\\alpha$`, a: surd(fr((quadrant % 2 ? 2 : -2), below * below), square * rest), note: `① $\\${second}\\alpha=${other}$；② $\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$` };
  }, 100),
  quiz('cos-double-root', '含根式时求 cos 2a', VALUE, 'value', (d) => {
    const [{ below, square }, isSin] = [rootAngle(d), d.is()];
    const twice = fr(2 * square, below * below);
    return { q: `$\\${isSin ? 'sin' : 'cos'}\\alpha=${surd(fr(d.sign(), below), square)}$，求 $\\cos2\\alpha$`, a: isSin ? fr(1).minus(twice) : twice.minus(1), note: isSin ? '$\\cos2\\alpha=1-2\\sin^2\\alpha$，平方后根号消失' : '$\\cos2\\alpha=2\\cos^2\\alpha-1$，平方后根号消失' };
  }, 45),
  quiz('special-sum', '特殊值相加减', VALUE, 'value', (d) => {
    const [[p, a, m], [q, b, n]] = d.shuffled(FIRST);
    const isMinus = d.is();
    return { q: `$${p}${isMinus ? '-' : '+'}${q}$`, a: sumOfRoots([[a, m], [isMinus ? b.times(-1) : b, n]]), note: `$${p}=${sumOfRoots([[a, m]])}$，$${q}=${sumOfRoots([[b, n]])}$` };
  }, 30),
  quiz('product-from-point', '由终边上的点求 sin a cos a', VALUE, 'value', (d) => {
    const [m, n, r] = d.pick(TRIPLES);
    const [x, y] = (d.is() ? [m, n] : [n, m]).map((side) => side * d.sign());
    return { q: `角 $\\alpha$ 的终边过点 $(${x},${y})$，求 $\\sin\\alpha\\cos\\alpha$`, a: fr(x * y, r * r), note: `① $r=\\sqrt{x^2+y^2}=${r}$；② $\\sin\\alpha\\cos\\alpha=\\frac{xy}{r^2}$` };
  }, 45),
  quiz('tan-from-square', '由平方求正切', '输入所有值，可以用 ±。', 'list', (d) => {
    const [below, isSin] = [d.int(2, 20), d.is()];
    const top = d.int(1, below - 1);
    const square = fr(top, below);
    const other = fr(1).minus(square);
    return { q: `$\\${isSin ? 'sin' : 'cos'}^2\\alpha=${square}$，求 $\\tan\\alpha$ 的所有值`, a: `\\pm${rootOf(isSin ? square.over(other) : other.over(square))}`, note: `① $\\${isSin ? 'cos' : 'sin'}^2\\alpha=${other}$；② $\\tan^2\\alpha=\\frac{\\sin^2\\alpha}{\\cos^2\\alpha}$；③ 象限未知，取正负两个值` };
  }, 60),
  quiz('quadrants-from-product', '由积或商的符号求象限', QUADRANTS, 'list', (d) => {
    const [[text, f, g], isPositive] = [d.pick(PAIRS), d.is()];
    const places = [1, 2, 3, 4].filter((quadrant) => signOf(f, quadrant) * signOf(g, quadrant) > 0 === isPositive);
    return { q: `$${text}${isPositive ? '>' : '<'}0$，$\\alpha$ 的终边可能在哪两个象限？`, a: places.join(','), note: `${isPositive ? '同号' : '异号'}：$\\${f}\\alpha$ 与 $\\${g}\\alpha$ 的符号${isPositive ? '相同' : '相反'}。一全正，二正弦，三正切，四余弦` };
  }, 30),
  quiz('quadrants-from-sign', '由一个符号求象限', QUADRANTS, 'list', (d) => {
    const [name, isPositive] = [d.pick<Name>(['sin', 'cos', 'tan']), d.is()];
    const places = [1, 2, 3, 4].filter((quadrant) => signOf(name, quadrant) > 0 === isPositive);
    return { q: `$\\${name}\\alpha${isPositive ? '>' : '<'}0$，终边不在坐标轴上，$\\alpha$ 可能在哪两个象限？`, a: places.join(','), note: '一全正，二正弦，三正切，四余弦' };
  }, 20),
]);

const v = (x: number, y: number) => `(${x},${y})`;
const A = '\\vec{a}';
const B = '\\vec{b}';
const arrow = (from: string, to: string) => `\\overrightarrow{${from}${to}}`;
type Pair = [Fraction, Fraction];
const minus = (to: Pair, from: Pair): Pair => [to[0].minus(from[0]), to[1].minus(from[1])];
const inBase = ([a, b]: Pair) => sum([a, 'a'], [b, 'b']);
/** The corners of a parallelogram with AB = a and AD = b. */
const CORNERS: Record<string, Pair> = { A: [fr(0), fr(0)], B: [fr(1), fr(0)], C: [fr(1), fr(1)], D: [fr(0), fr(1)] };
const FIGURE = (d: Dice) => `在${d.pick(['平行四边形', '矩形', '正方形', '菱形'])} $ABCD$ 中，$${arrow('A', 'B')}=${A}$，$${arrow('A', 'D')}=${B}$，`;
const IN_BASE = '用 a、b 表示，例如 1/2 a - 1/2 b。';

/** A vector between a point on a side and a corner that is not on this side. */
function toSidePoint(d: Dice, share: Fraction) {
  const [from, to] = d.pick([['B', 'C'], ['C', 'D'], ['A', 'D'], ['A', 'B'], ['D', 'C']]);
  const side = minus(CORNERS[to], CORNERS[from]);
  const e: Pair = [CORNERS[from][0].plus(side[0].times(share)), CORNERS[from][1].plus(side[1].times(share))];
  const corner = d.pick(['A', 'B', 'C', 'D'].filter((name) => name !== from && name !== to));
  const isAway = d.is(0.7);
  const near = d.pick([from, to].filter((name) => minus(CORNERS[name], CORNERS[corner]).filter(({ n }) => n).length === 1));
  const steps = isAway ? `${arrow(corner, near)}+${arrow(near, 'E')}` : `${arrow('E', near)}+${arrow(near, corner)}`;
  return { from, to, asked: isAway ? arrow(corner, 'E') : arrow('E', corner), a: inBase(isAway ? minus(e, CORNERS[corner]) : minus(CORNERS[corner], e)), steps };
}

export const combinedVectors = group('vectors-combined', '向量的综合', [
  quiz('figure-center', '到对角线交点的向量', IN_BASE, 'value', (d) => {
    const [corner, isAway] = [d.pick(['A', 'B', 'C', 'D']), d.is()];
    const center: Pair = [fr(1, 2), fr(1, 2)];
    const isMain = corner === 'A' || corner === 'C';
    return {
      q: `${FIGURE(d)}对角线交于点 $P$，求 $${isAway ? arrow(corner, 'P') : arrow('P', corner)}$`,
      a: inBase(isAway ? minus(center, CORNERS[corner]) : minus(CORNERS[corner], center)),
      note: `① $${isMain ? `${arrow('A', 'C')}=${A}+${B}` : `${arrow('B', 'D')}=${B}-${A}`}$；② 对角线互相平分，取一半；③ 看方向`,
    };
  }, 45),
  quiz('figure-midpoint', '到边的中点的向量', IN_BASE, 'value', (d) => {
    const { from, to, asked, a, steps } = toSidePoint(d, fr(1, 2));
    return { q: `${FIGURE(d)}$E$ 为 $${from}${to}$ 的中点，求 $${asked}$`, a, note: `$${asked}=${steps}$，再把每一段用 $${A}$、$${B}$ 表示` };
  }, 60),
  quiz('figure-side-point', '到边上分点的向量', IN_BASE, 'value', (d) => {
    const share = d.pick([fr(1, 3), fr(2, 3), fr(1, 4), fr(3, 4)]);
    const { from, to, asked, a, steps } = toSidePoint(d, share);
    return { q: `${FIGURE(d)}$E$ 在边 $${from}${to}$ 上，且 $${from}E=${share}${from}${to}$，求 $${asked}$`, a, note: `$${asked}=${steps}$，再把每一段用 $${A}$、$${B}$ 表示` };
  }, 75),
  quiz('center-coordinates', '由坐标求到中心的向量', '输入向量，例如 (2,-1)。', 'tuple', (d) => {
    const [[a, b], [m, n]] = [[d.other(-6, 6), d.int(-6, 6)], [d.int(-6, 6), d.other(-6, 6)]];
    const [name, x, y] = d.pick<[string, number, number]>([['AP', a + m, b + n], ['BP', m - a, n - b], ['CP', -a - m, -b - n], ['DP', a - m, b - n]]);
    return { q: `平行四边形 $ABCD$ 的对角线交于点 $P$，$${arrow('A', 'B')}=${v(a, b)}$，$${arrow('A', 'D')}=${v(m, n)}$，求 $${arrow(name[0], 'P')}$`, a: `\\left(${fr(x, 2)},${fr(y, 2)}\\right)`, note: `① $${arrow('A', 'C')}=${arrow('A', 'B')}+${arrow('A', 'D')}$，$${arrow('B', 'D')}=${arrow('A', 'D')}-${arrow('A', 'B')}$；② 取一半` };
  }, 60),
  quiz('point-from-origin', '线段上的点与任意点 O', '用 OA、OB 表示，例如 1/2 OA + 1/2 OB。', 'vector', (d) => {
    const share = d.pick([fr(1, 2), fr(1, 3), fr(2, 3), fr(1, 4), fr(3, 4), fr(1, 5), fr(2, 5), fr(3, 5)]);
    const [isRatio, rest] = [d.is(), fr(1).minus(share)];
    const where = share.d === 2 ? '点 $P$ 是线段 $AB$ 的中点' : `点 $P$ 在线段 $AB$ 上，且 $${isRatio ? `AP:PB=${share.n}:${share.d - share.n}` : `AP=${share}AB`}$`;
    return { q: `${where}，$O$ 为任意一点，求 $${arrow('O', 'P')}$`, a: sum([rest, arrow('O', 'A')], [share, arrow('O', 'B')]), note: `$${arrow('O', 'P')}=${arrow('O', 'A')}+${share}${arrow('A', 'B')}$，而 $${arrow('A', 'B')}=${arrow('O', 'B')}-${arrow('O', 'A')}$` };
  }, 45),
  quiz('collinear-three', '哪三点共线', '输入三个点，例如 ABD。', 'letters', (d) => {
    for (;;) {
      const steps = Array.from({ length: 3 }, (): [number, number] => [d.int(-4, 5), d.int(-4, 5)]);
      const places: Record<string, [number, number]> = { A: [0, 0], B: [0, 0], C: [0, 0], D: [0, 0] };
      'BCD'.split('').forEach((name, at) => {
        const before = places['ABC'[at]];
        places[name] = [before[0] + steps[at][0], before[1] + steps[at][1]];
      });
      const isSame = ['AB', 'AC', 'AD', 'BC', 'BD', 'CD'].some(([p, q]) => places[p][0] === places[q][0] && places[p][1] === places[q][1]);
      const found = ['ABC', 'ABD', 'ACD', 'BCD'].filter(([p, q, r]) => {
        const [m, n] = [[places[q][0] - places[p][0], places[q][1] - places[p][1]], [places[r][0] - places[p][0], places[r][1] - places[p][1]]];
        return m[0] * n[1] === m[1] * n[0];
      });
      if (isSame || found.length !== 1) continue;
      const [p, q, r] = found[0];
      const between = (from: string, to: string) => sum([places[to][0] - places[from][0], A], [places[to][1] - places[from][1], B]);
      const texts = ['AB', 'BC', 'CD'].map(([from, to]) => `$${arrow(from, to)}=${between(from, to)}$`);
      return { q: `${texts.join('，')}（$${A}$、$${B}$ 不共线），哪三点一定共线？`, a: [...found[0]].join(','), note: `$${arrow(p, q)}=${between(p, q)}$ 与 $${arrow(q, r)}=${between(q, r)}$ 平行，且有公共点 $${q}$` };
    }
  }, 90),
  quiz('perpendicular-third', '线性组合与第三个向量垂直', '输入 λ。', 'number', (d) => {
    for (;;) {
      const [a, b, c] = Array.from({ length: 3 }, () => [d.int(-4, 4), d.other(-4, 4)]);
      const [first, second] = [a[0] * c[0] + a[1] * c[1], b[0] * c[0] + b[1] * c[1]];
      const areParallel = a[0] * b[1] === a[1] * b[0];
      if (first && second && !areParallel) return { q: `$${A}=${v(a[0], a[1])}$，$${B}=${v(b[0], b[1])}$，$\\vec{c}=${v(c[0], c[1])}$，且 $(${A}+\\lambda${B})\\perp\\vec{c}$，求 $\\lambda$`, a: fr(-first, second), note: `① $${A}\\cdot\\vec{c}=${first}$，$${B}\\cdot\\vec{c}=${second}$；② $${A}\\cdot\\vec{c}+\\lambda\\,${B}\\cdot\\vec{c}=0$` };
    }
  }, 75),
  quiz('dot-expand-angle', '由夹角求 a·(a+kb)', '输入数值。', 'number', (d) => {
    const [m, n, angle, k] = [d.int(1, 5), d.int(1, 5), d.pick([60, 90, 120]), d.pick([1, -1, 2, -2, 3])];
    const dot = angle === 90 ? fr(0) : fr(angle === 60 ? m * n : -m * n, 2);
    return { q: `$|${A}|=${m}$，$|${B}|=${n}$，夹角为 $${d.is() ? `${angle}^\\circ` : piTimes(angle, 180)}$，求 $${A}\\cdot(${sum([1, A], [k, B])})$`, a: dot.times(k).plus(m * m), note: `① $${A}\\cdot${B}=|${A}||${B}|\\cos\\theta=${dot}$；② 展开为 $|${A}|^2${signed(k).replace(/1$/, '')}\\,${A}\\cdot${B}$` };
  }, 60),
  quiz('shortest-between', 'λa+(1-λ)b 的模的最小值', VALUE, 'value', (d) => {
    const [r, cosine] = [d.int(1, 3), d.pick([fr(-1, 4), fr(1, 4), fr(1, 2), fr(-1, 2), fr(0), fr(3, 4), fr(-3, 4), fr(1, 3), fr(-1, 3), fr(1, 8), fr(-1, 8)])];
    return { q: `$|${A}|=|${B}|=${r}$，$${A}\\cdot${B}=${cosine.times(r * r)}$，$\\lambda$ 为实数，求 $|\\lambda${A}+(1-\\lambda)${B}|$ 的最小值`, a: rootOf(cosine.plus(1).times(r * r).over(2)), note: `终点在直线 $AB$ 上，且两向量的模相等，所以 $\\lambda=\\frac{1}{2}$ 时最小，为 $\\frac{|${A}+${B}|}{2}$` };
  }, 120),
]);

/** A statement that is right or wrong, with its reason. */
export const facts = (name: string, title: string, rows: [string, boolean, string][]) =>
  quiz(name, title, YES_NO, 'word', (d) => {
    const [text, isTrue, note] = d.pick(rows);
    return { q: `正确吗？${text}`, a: yes(isTrue), note };
  }, 20);

const TURNS = [
  { text: '2\\pi-\\alpha', swaps: false, quadrant: 4 }, { text: '\\pi-\\alpha', swaps: false, quadrant: 2 }, { text: '\\pi+\\alpha', swaps: false, quadrant: 3 }, { text: '-\\alpha', swaps: false, quadrant: 4 },
  { text: '\\frac{\\pi}{2}-\\alpha', swaps: true, quadrant: 1 }, { text: '\\frac{\\pi}{2}+\\alpha', swaps: true, quadrant: 2 },
];

export const trigFacts = group('trig-facts', '判断三角函数的说法', [
  quiz('reduction-facts', '诱导公式的对错', YES_NO, 'word', (d) => {
    const { text, swaps, quadrant } = d.pick(TURNS);
    const name = swaps ? d.pick<Name>(['sin', 'cos']) : d.pick<Name>(['sin', 'cos', 'tan']);
    const result = swaps ? (name === 'sin' ? 'cos' : 'sin') : name;
    const [sign, isTrue] = [signOf(name, quadrant), d.is()];
    // A wrong one has the other sign, or the other function.
    const isSignWrong = !isTrue && (name === 'tan' || d.is());
    const shown = isTrue || isSignWrong ? result : result === 'sin' ? 'cos' : 'sin';
    const write = (minusSign: boolean, fn: string) => `${minusSign ? '-' : ''}\\${fn}\\alpha`;
    const asked = `\\${name}\\left(${text}\\right)`;
    return { q: `正确吗？$${asked}=${write(sign < 0 !== isSignWrong, shown)}$`, a: yes(isTrue), note: `$${asked}=${write(sign < 0, result)}$：奇变偶不变，符号看象限` };
  }, 20),
  facts('identity-facts', '同角关系的对错', [
    ['$\\sin^2x=1-\\cos^2x$', true, '$\\sin^2x+\\cos^2x=1$'], ['$\\sin^2x=1+\\cos^2x$', false, '$\\sin^2x=1-\\cos^2x$'], ['$\\sin x=1-\\cos x$', false, '只有平方和为 1'],
    ['$\\tan x=\\frac{\\sin x}{\\cos x}$', true, '这是正切的定义'], ['$\\tan x=\\frac{\\cos x}{\\sin x}$', false, '$\\tan x=\\frac{\\sin x}{\\cos x}$'], ['$\\sin^2x+\\cos^2y=1$', false, '两个角必须相同'],
    ['$\\sin^22x+\\cos^22x=1$', true, '对任何同一个角都成立'], ['$1+\\tan^2x=\\frac{1}{\\cos^2x}$', true, '$\\sin^2x+\\cos^2x=1$ 两边除以 $\\cos^2x$'], ['$\\sin x=\\sqrt{1-\\cos^2x}$', false, '$\\sin x$ 可能为负，要由象限定符号'],
    ['$(\\sin x+\\cos x)^2=1$', false, '$(\\sin x+\\cos x)^2=1+2\\sin x\\cos x$'],
  ]),
  quiz('trig-graph-facts', '图象性质的对错', YES_NO, 'word', (d) => {
    const [name, a, w, c] = [d.pick<'sin' | 'cos'>(['sin', 'cos']), d.int(1, 3), d.pick([fr(1), fr(1), fr(2), fr(1, 2), fr(3)]), d.int(-3, 3)];
    const isTrue = d.is();
    const inner = w.n === 1 && w.d === 1 ? ' x' : `\\left(${sum([w, 'x'])}\\right)`;
    const period = (more: number) => piTimes(2 * w.d * more, w.n);
    const [text, note] = d.pick<[string, string]>([
      [`最小正周期为 $${period(isTrue ? 1 : d.pick([2, 3]))}$`, `$T=\\frac{2\\pi}{\\omega}=${period(1)}$`],
      [`最大值为 $${a + c + (isTrue ? 0 : d.other(-2, 2))}$`, `最大值为 $A+b=${a + c}$`],
      [`最小值为 $${c - a + (isTrue ? 0 : d.other(-2, 2))}$`, `最小值为 $-A+b=${c - a}$`],
      [`值域为 $${interval(c - a, c + a + (isTrue ? 0 : d.other(1, 2)), true, true)}$`, `值域为 $${interval(c - a, c + a, true, true)}$`],
    ]);
    return { q: `正确吗？函数 $y=${sum([a, `\\${name}${inner}`], [c, ''])}$ 的${text}`, a: yes(isTrue), note };
  }, 30),
]);
