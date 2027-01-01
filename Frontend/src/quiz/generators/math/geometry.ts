import { group, INTERVAL, NUMBER, POINT, quiz, VALUE, yes, YES_NO } from '../quiz';
import { below, fr, gcd, INF, interval, isSquare, open, root, rootOf, signed, sum, surd, TRIPLES, type Dice, type Fraction } from '../tools';

export const LINE = '输入方程。';
const DEGREES = '输入角度（度）。';
export const degrees = (value: number) => [`${value}^\\circ`, value];

/** A line ax+by+c=0 with whole numbers in lowest terms, and with a positive start. */
export function line(a: number, b: number, c: number) {
  const divisor = gcd(gcd(a, b), c) * (a < 0 || (!a && b < 0) ? -1 : 1);
  return `${sum([a / divisor, 'x'], [b / divisor, 'y'], [c / divisor, ''])}=0`;
}

/** (x-2)^2, or x^2 for 0. */
const squared = (letter: string, middle: number) => (middle ? `(${letter}${signed(-middle)})^2` : `${letter}^2`);
export const circle = (x: number, y: number, square: number | Fraction) => `${squared('x', x)}+${squared('y', y)}=${square}`;
export const generalCircle = (x: number, y: number, square: number) =>
  `${sum([1, 'x^2'], [1, 'y^2'], [-2 * x, 'x'], [-2 * y, 'y'], [x * x + y * y - square, ''])}=0`;

const place = (d: Dice, size = 6): [number, number] => [d.int(-size, size), d.int(-size, size)];
/** Two points with other values of x and of y. */
function twoPoints(d: Dice, size = 6) {
  const [x1, y1] = place(d, size);
  return { x1, y1, x2: d.pick([1, 2, 3, 4, 5, -1, -2, -3, -4].map((step) => x1 + step)), y2: y1 + d.other(-6, 6) };
}
export const SLOPES = [['\\sqrt{3}', 60], ['\\frac{\\sqrt{3}}{3}', 30], ['1', 45], ['-1', 135], ['-\\sqrt{3}', 120], ['-\\frac{\\sqrt{3}}{3}', 150]] as const;

const mirror = (name: string, title: string, about: string, make: (x: number, y: number) => [number, number], note: string) =>
  quiz(name, title, POINT, 'tuple', (d) => {
    const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
    const [a, b] = make(x, y);
    return { q: `求点 $(${x},${y})$ 关于${about}的对称点`, a: `(${a},${b})`, note };
  }, 16);

export const geometry = group('analytic-geometry', '直线与圆', [
  group('quadrants', '象限与坐标轴', [
    quiz('point-quadrant', '点所在的象限', '在第几象限？输入 1、2、3 或 4。', 'number', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$(${x},${y})$`, a: x > 0 ? (y > 0 ? 1 : 4) : y > 0 ? 2 : 3, note: '1: $(+,+)$, 2: $(-,+)$, 3: $(-,-)$, 4: $(+,-)$' };
    }, 12),
    quiz('point-quadrant-roots', '含根号与 π 的点', '输入象限：1、2、3 或 4。', 'number', (d) => {
      const positive = ['\\pi-3', '\\sqrt{2}-1', 'a^2+1', '\\sqrt{5}-2', '2^{-1}'];
      const negative = ['3-\\pi', '1-\\sqrt{3}', '-a^2-1', '2-\\sqrt{5}', '-|a|-1'];
      const [isRight, isUp] = [d.is(), d.is()];
      return { q: `$(${d.pick(isRight ? positive : negative)},\\;${d.pick(isUp ? positive : negative)})$`, a: isRight ? (isUp ? 1 : 4) : isUp ? 2 : 3, note: '估算：$\\sqrt{2}\\approx1.41$，$\\sqrt{3}\\approx1.73$，$\\sqrt{5}\\approx2.24$，且 $a^2\\ge0$' };
    }, 25),
    quiz('point-quadrant-scaled', '坐标变号后的象限', '输入象限：1、2、3 或 4。', 'number', (d) => {
      const [from, a, b] = [d.int(1, 4), d.pick([2, 3, -1, -2, -3]), d.pick([2, 3, -1, -2, -3])];
      const isRight = (from === 1 || from === 4) === a > 0;
      const isUp = from <= 2 === b > 0;
      return { q: `点 $(x,y)$ 在第${'一二三四'[from - 1]}象限，则点 $(${sum([a, 'x'])},${sum([b, 'y'])})$ 在第几象限？`, a: isRight ? (isUp ? 1 : 4) : isUp ? 2 : 3, note: '乘以负数会改变符号' };
    }, 20),
    quiz('point-on-axis', '坐标轴上的点', POINT, 'tuple', (d) => {
      const [p, k, s, isOnY] = [d.other(-5, 5), d.pick([2, 3, -2, 4]), d.other(-5, 5), d.is()];
      const start = `点 $A(a${signed(-p)},\\,${sum([k, 'a'], [s, ''])})$ 在 ${isOnY ? 'y' : 'x'} 轴上，求 $A$`;
      return { q: start, a: isOnY ? `(0,${k * p + s})` : `(${fr(-s, k).minus(p)},0)`, wrong: isOnY ? [`(${p},0)`, `(0,${s})`, `(0,${s - k * p})`] : [`(0,${k * p + s})`, `(${fr(-s, k)},0)`, `(${fr(-s, k).plus(p)},0)`], note: 'x 轴上 $y=0$，y 轴上 $x=0$' };
    }, 45),
    quiz('distance-to-axis', '点到坐标轴的距离', NUMBER, 'number', (d) => {
      const [x, y, isX] = [d.other(-9, 9), d.other(-9, 9), d.is()];
      return { q: `求点 $(${x},${y})$ 到 ${isX ? 'x' : 'y'} 轴的距离`, a: Math.abs(isX ? y : x), wrong: [Math.abs(isX ? x : y), isX ? y : x, Math.abs(x) + Math.abs(y)], note: '到 x 轴的距离为 $|y|$，到 y 轴的距离为 $|x|$' };
    }, 12),
  ]),
  group('point-mirrors', '点的对称', [
    mirror('mirror-x', '关于 x 轴对称', ' x 轴', (x, y) => [x, -y], '$(x,y)\\to(x,-y)$'),
    mirror('mirror-y', '关于 y 轴对称', ' y 轴', (x, y) => [-x, y], '$(x,y)\\to(-x,y)$'),
    mirror('mirror-origin', '关于原点对称', '原点', (x, y) => [-x, -y], '$(x,y)\\to(-x,-y)$'),
    mirror('mirror-diagonal', '关于直线 y = x 对称', '直线 $y=x$ ', (x, y) => [y, x], '$(x,y)\\to(y,x)$'),
    mirror('mirror-other-diagonal', '关于直线 y = -x 对称', '直线 $y=-x$ ', (x, y) => [-y, -x], '$(x,y)\\to(-y,-x)$'),
    quiz('mirror-point', '关于另一点对称', POINT, 'tuple', (d) => {
      const [[x, y], [a, b]] = [place(d), place(d)];
      return { q: `求点 $(${x},${y})$ 关于点 $(${a},${b})$ 的对称点`, a: `(${2 * a - x},${2 * b - y})`, wrong: [`(${2 * x - a},${2 * y - b})`, `(${fr(x + a, 2)},${fr(y + b, 2)})`, `(${a - x},${b - y})`], note: '$(x,y)\\to(2a-x,2b-y)$' };
    }),
    quiz('mirror-vertical', '关于直线 x = a 对称', POINT, 'tuple', (d) => {
      const [[x, y], a, isVertical] = [place(d), d.other(-6, 6), d.is()];
      return { q: `求点 $(${x},${y})$ 关于直线 $${isVertical ? 'x' : 'y'}=${a}$ 的对称点`, a: isVertical ? `(${2 * a - x},${y})` : `(${x},${2 * a - y})`, wrong: [isVertical ? `(${a - x},${y})` : `(${x},${a - y})`, isVertical ? `(${x},${2 * a - y})` : `(${2 * a - x},${y})`, `(${-x},${-y})`], note: '关于 $x=a$ 对称：$(x,y)\\to(2a-x,y)$' };
    }),
  ]),
  group('distance-midpoint', '距离与中点', [
    quiz('distance', '两点间的距离', VALUE, 'value', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d);
      return { q: `求点 $(${x1},${y1})$ 与 $(${x2},${y2})$ 的距离`, a: root((x1 - x2) ** 2 + (y1 - y2) ** 2), wrong: [root((x1 + x2) ** 2 + (y1 + y2) ** 2), Math.abs(x1 - x2) + Math.abs(y1 - y2), (x1 - x2) ** 2 + (y1 - y2) ** 2, root(Math.abs((x1 - x2) ** 2 - (y1 - y2) ** 2))], note: '$\\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}$' };
    }, 45),
    quiz('distance-origin', '点到原点的距离', '输入到原点的距离。', 'value', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$(${x},${y})$`, a: root(x * x + y * y), wrong: [Math.abs(x) + Math.abs(y), x * x + y * y, root(Math.abs(x * x - y * y)), root(Math.abs(x) + Math.abs(y))], note: '$\\sqrt{x^2+y^2}$' };
    }),
    quiz('distance-letters', '含字母的两点', VALUE, 'value', (d) => {
      const [m, n] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `求点 $(a,b)$ 与 $(a${signed(m)},\\,b${signed(n)})$ 的距离`, a: root(m * m + n * n), wrong: [Math.abs(m) + Math.abs(n), m * m + n * n, root(Math.abs(m * m - n * n)), Math.abs(m + n)], note: '字母相消' };
    }),
    quiz('distance-parameter', '由距离求坐标', '输入 a 的所有值。', 'list', (d) => {
      const [m, n, r] = d.pick(TRIPLES.slice(0, 2));
      const [x, y, s] = [d.int(-6, 6), d.int(-6, 6), d.sign()];
      return { q: `已知 $A(${x},${y})$，$B(a,${y + s * n})$，且 $|AB|=${r}$，求 $a$`, a: `${x - m},\\,${x + m}`, wrong: [`${-x - m},\\,${-x + m}`, `${x - r},\\,${x + r}`, `${x + m}`, `${x - n},\\,${x + n}`], note: '两边平方，有两个值' };
    }, 60),
    quiz('midpoint', '中点坐标', POINT, 'tuple', (d) => {
      const [[x1, y1], [x2, y2]] = [place(d, 9), place(d, 9)];
      return { q: `求点 $(${x1},${y1})$ 与 $(${x2},${y2})$ 的中点`, a: `\\left(${fr(x1 + x2, 2)},${fr(y1 + y2, 2)}\\right)`, wrong: [`(${x1 + x2},${y1 + y2})`, `\\left(${fr(x2 - x1, 2)},${fr(y2 - y1, 2)}\\right)`, `(${x2 - x1},${y2 - y1})`], note: '$\\left(\\frac{x_1+x_2}{2},\\frac{y_1+y_2}{2}\\right)$' };
    }),
    quiz('midpoint-other-end', '由中点求另一端点', POINT, 'tuple', (d) => {
      const [[x, y], [a, b]] = [place(d), place(d)];
      return { q: `$M(${a},${b})$ 是线段 $AB$ 的中点，且 $A(${x},${y})$，求 $B$`, a: `(${2 * a - x},${2 * b - y})`, wrong: [`\\left(${fr(x + a, 2)},${fr(y + b, 2)}\\right)`, `(${2 * x - a},${2 * y - b})`, `(${a - x},${b - y})`], note: '$B=2M-A$' };
    }),
  ]),
  group('slopes', '斜率与倾斜角', [
    quiz('slope-points', '由两点求斜率', NUMBER, 'number', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d);
      return { q: `求过点 $(${x1},${y1})$ 与 $(${x2},${y2})$ 的直线的斜率`, a: fr(y2 - y1, x2 - x1), wrong: [fr(x2 - x1, y2 - y1), fr(y1 - y2, x2 - x1), fr(y1 + y2, x1 + x2 || 1)], note: '$k=\\frac{y_2-y_1}{x_2-x_1}$' };
    }),
    quiz('slope-general', '由 ax+by+c=0 求斜率', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.other(-7, 7), d.other(-7, 7), d.other(-9, 9)];
      return { q: `求直线 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 的斜率`, a: fr(-a, b), wrong: [fr(a, b), fr(-b, a), fr(b, a)], note: '$k=-\\frac{a}{b}$' };
    }, 16),
    quiz('slope-from-angle', '由倾斜角求斜率', VALUE, 'value', (d) => {
      const [slope, angle] = d.pick([...SLOPES, ['0', 0]] as const);
      return { q: `直线的倾斜角为 $${angle}^\\circ$，求它的斜率`, a: slope, note: '$k=\\tan\\alpha$' };
    }, 16),
    quiz('angle-from-slope', '由斜率求倾斜角', DEGREES, 'number', (d) => {
      const [slope, angle] = d.pick([...SLOPES, ['0', 0]] as const);
      return { q: `直线的斜率为 $${slope}$，求它的倾斜角`, a: degrees(angle), note: '$k=\\tan\\alpha$，其中 $0^\\circ\\le\\alpha<180^\\circ$' };
    }, 16),
    quiz('angle-from-equation', '由方程求倾斜角', DEGREES, 'number', (d) => {
      const [slope, angle] = d.pick(SLOPES);
      const front = slope === '1' ? '' : slope === '-1' ? '-' : slope;
      return { q: `求直线 $y=${front}x${signed(d.other(-9, 9))}$ 的倾斜角`, a: degrees(angle), note: '先读出斜率，再用 $k=\\tan\\alpha$' };
    }, 16),
    quiz('slope-parameter', '三点共线', '输入 a。', 'number', (d) => {
      const [[x, y], k, m, n] = [place(d, 4), d.other(-3, 3), d.other(-4, 4), d.int(5, 7)];
      return { q: `点 $(${x},${y})$，$(${x + m},${y + k * m})$，$(${x + n},a)$ 共线，求 $a$`, a: y + k * n, note: '斜率相等' };
    }, 60),
  ]),
  group('line-equations', '直线的方程', [
    quiz('line-point-slope', '点斜式', LINE, 'value', (d) => {
      const [[x, y], k] = [place(d), fr(d.other(-5, 5), d.int(1, 3))];
      return { q: `求过点 $(${x},${y})$ 且斜率为 $${k}$ 的直线方程`, a: line(k.n, -k.d, k.d * y - k.n * x), wrong: [line(k.n, -k.d, k.d * y + k.n * x), line(k.n, k.d, -k.d * y - k.n * x), line(k.n, -k.d, k.d * x - k.n * y), line(k.d, k.n, -k.d * x - k.n * y)], note: '$y-y_0=k(x-x_0)$' };
    }, 45),
    quiz('line-two-points', '两点式', LINE, 'value', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d);
      return { q: `求过点 $(${x1},${y1})$ 与 $(${x2},${y2})$ 的直线方程`, a: line(y2 - y1, x1 - x2, (x2 - x1) * y1 - (y2 - y1) * x1), wrong: [line(y2 - y1, x2 - x1, -(x2 - x1) * y1 - (y2 - y1) * x1), line(x2 - x1, y1 - y2, (y2 - y1) * y1 - (x2 - x1) * x1), line(y2 - y1, x1 - x2, (x2 - x1) * y1 + (y2 - y1) * x1)], note: '$k=\\frac{y_2-y_1}{x_2-x_1}$，再用 $y-y_1=k(x-x_1)$' };
    }, 75),
    quiz('line-slope-intercept', '斜截式', LINE, 'value', (d) => {
      const [k, b] = [fr(d.other(-5, 5), d.int(1, 3)), d.other(-9, 9)];
      return { q: `求斜率为 $${k}$、在 y 轴上的截距为 $${b}$ 的直线方程`, a: `y=${sum([k, 'x'], [b, ''])}`, wrong: [`y=${sum([k, 'x'], [-b, ''])}`, `y=${sum([k.times(-1), 'x'], [b, ''])}`, `y=${sum([b, 'x'], [k, ''])}`], note: '$y=kx+b$' };
    }, 20),
    quiz('line-intercepts', '截距式', LINE, 'value', (d) => {
      const [a, b] = [d.other(-7, 7), d.other(-7, 7)];
      return { q: `求在 x 轴、y 轴上的截距分别为 $${a}$、$${b}$ 的直线方程`, a: line(b, a, -a * b), wrong: [line(a, b, -a * b), line(b, a, a * b), line(b, -a, -a * b), line(a, -b, -a * b)], note: '$\\frac{x}{a}+\\frac{y}{b}=1$' };
    }, 45),
    quiz('line-angle-point', '由倾斜角与一点', LINE, 'value', (d) => {
      const [[x, y], k] = [place(d), d.sign()];
      return { q: `求过点 $(${x},${y})$ 且倾斜角为 $${k > 0 ? 45 : 135}^\\circ$ 的直线方程`, a: line(k, -1, y - k * x), wrong: [line(-k, -1, y + k * x), line(k, -1, y + k * x), line(k, -1, x - k * y)], note: '$k=\\tan\\alpha$' };
    }, 45),
    quiz('line-parallel', '过一点的平行线', LINE, 'value', (d) => {
      const [[x, y], a, b, c] = [place(d), d.int(1, 4), d.other(-4, 4), d.other(-9, 9)];
      return { q: `求过点 $(${x},${y})$ 且与 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 平行的直线方程`, a: line(a, b, -a * x - b * y), wrong: [line(b, -a, a * y - b * x), line(a, b, a * x + b * y), line(a, b, -a * y - b * x), line(a, -b, b * y - a * x)], note: '$ax+by$ 不变，只改常数项' };
    }, 45),
    quiz('line-perpendicular', '过一点的垂线', LINE, 'value', (d) => {
      const [[x, y], a, b, c] = [place(d), d.int(1, 4), d.other(-4, 4), d.other(-9, 9)];
      return { q: `求过点 $(${x},${y})$ 且与 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 垂直的直线方程`, a: line(b, -a, a * y - b * x), wrong: [line(a, b, -a * x - b * y), line(b, a, -a * y - b * x), line(b, -a, b * x - a * y), line(a, -b, b * y - a * x)], note: '$ax+by+c=0$ 与 $bx-ay+m=0$ 垂直' };
    }, 60),
    quiz('line-bisector', '垂直平分线', LINE, 'value', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d, 5);
      return { q: `求以 $(${x1},${y1})$，$(${x2},${y2})$ 为端点的线段的垂直平分线方程`, a: line(2 * (x2 - x1), 2 * (y2 - y1), x1 ** 2 + y1 ** 2 - x2 ** 2 - y2 ** 2), wrong: [line(y2 - y1, x1 - x2, (x2 - x1) * y1 - (y2 - y1) * x1), line(2 * (y2 - y1), 2 * (x2 - x1), -(y2 - y1) * (x1 + x2) - (x2 - x1) * (y1 + y2)), line(x2 - x1, y2 - y1, (y1 - y2) * y1 + (x1 - x2) * x1), line(x2 - x1, y2 - y1, (y1 - y2) * y2 + (x1 - x2) * x2)], note: '过中点，斜率为 $-\\frac{1}{k}$' };
    }, 100),
    quiz('intercept-x', 'x 轴上的截距', '输入 x。', 'number', (d) => {
      const [a, b, c] = [d.other(-6, 6), d.other(-6, 6), d.other(-12, 12)];
      return { q: `求直线 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 在 x 轴上的截距`, a: fr(-c, a), wrong: [fr(c, a), fr(-c, b), fr(-a, c)], note: '令 $y=0$' };
    }, 20),
    quiz('intercept-y', 'y 轴上的截距', '输入 y。', 'number', (d) => {
      const [a, b, c] = [d.other(-6, 6), d.other(-6, 6), d.other(-12, 12)];
      return { q: `求直线 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 在 y 轴上的截距`, a: fr(-c, b), wrong: [fr(c, b), fr(-c, a), fr(-b, c)], note: '令 $x=0$' };
    }, 20),
  ]),
  group('line-relations', '两条直线', [
    quiz('lines-intersection', '交点', POINT, 'tuple', (d) => {
      const [[x, y], a, b] = [place(d), d.int(1, 3), d.other(-3, 3)];
      for (;;) {
        const [m, n] = [d.int(1, 3), d.other(-3, 3)];
        if (a * n - b * m) return { q: `求 $${sum([a, 'x'], [b, 'y'], [-a * x - b * y, ''])}=0$ 与 $${sum([m, 'x'], [n, 'y'], [-m * x - n * y, ''])}=0$ 的交点`, a: `(${x},${y})` };
      }
    }, 90),
    quiz('lines-concurrent', '三线共点', '输入 a。', 'number', (d) => {
      const [x, y, a, b] = [d.other(-4, 4), d.other(-6, 6), d.other(-5, 5), d.pick([1, -1, 2, -2])];
      return { q: `直线 $x+y=${x + y}$，$x-y=${x - y}$，$ax${signed(b)}y=${a * x + b * y}$ 交于一点，求 $a$`.replace(/([+-])1y/, '$1y'), a, note: '先求前两条直线的交点，再代入第三条' };
    }, 75),
    quiz('perpendicular-slope', '垂线的斜率', NUMBER, 'number', (d) => {
      const k = fr(d.other(-7, 7), d.int(1, 5));
      return { q: `直线的斜率为 $${k}$，求与它垂直的直线的斜率`, a: fr(-1).over(k), wrong: [fr(1).over(k), k.times(-1), k], note: '$k_1k_2=-1$' };
    }, 12),
    quiz('parallel-parameter', '由平行求参数', '输入 a。', 'number', (d) => {
      const [b, m, n] = [d.other(-4, 4), d.other(-5, 5), d.other(-4, 4)];
      return { q: `直线 $ax${signed(b)}y+${d.int(11, 19)}=0$ 与 $${sum([m, 'x'], [n, 'y'], [1, ''])}=0$ 平行，求 $a$`.replace(/([+-])1y/, '$1y'), a: fr(m * b, n), wrong: [fr(-m * b, n), fr(-b * n, m), fr(m * n, b)], note: '$\\frac{a_1}{a_2}=\\frac{b_1}{b_2}\\ne\\frac{c_1}{c_2}$' };
    }),
    quiz('perpendicular-parameter', '由垂直求参数', '输入 a。', 'number', (d) => {
      const [b, m, n] = [d.other(-4, 4), d.other(-5, 5), d.other(-4, 4)];
      return { q: `直线 $ax${signed(b)}y+${d.int(1, 9)}=0$ 与 $${sum([m, 'x'], [n, 'y'], [1, ''])}=0$ 垂直，求 $a$`.replace(/([+-])1y/, '$1y'), a: fr(-b * n, m), wrong: [fr(b * n, m), fr(m * b, n), fr(-m * n, b)], note: '$a_1a_2+b_1b_2=0$' };
    }),
    quiz('lines-relation', '判断平行或垂直', '输入“平行”“垂直”或“都不是”（也可输入 par / perp / n）。', 'word', (d) => {
      const [a, b, c, kind] = [d.int(1, 5), d.other(-5, 5), d.other(-9, 9), d.int(0, 2)];
      const k = d.pick([1, 2, -1]);
      const [m, n] = kind === 0 ? [a * k, b * k] : kind === 1 ? [b * k, -a * k] : [a, -b];
      const isParallel = a * n === b * m;
      const isPerpendicular = a * m + b * n === 0;
      return {
        q: `直线 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 与 $${sum([m, 'x'], [n, 'y'], [d.int(20, 29), ''])}=0$`,
        a: isParallel ? ['平行', 'parallel', 'par'] : isPerpendicular ? ['垂直', 'perpendicular', 'perp'] : ['都不是', 'neither', 'n'], note: '平行：$a_1b_2=a_2b_1$；垂直：$a_1a_2+b_1b_2=0$',
      };
    }, 25),
    quiz('point-line-distance', '点到直线的距离', VALUE, 'value', (d) => {
      const [[x, y], [a, b], c] = [place(d), d.pick([[3, 4], [4, -3], [1, 1], [1, -1], [5, 12], [1, 2], [2, -1], [1, -3]]), d.other(-9, 9)];
      const [top, square] = [Math.abs(a * x + b * y + c), a * a + b * b];
      return { q: `求点 $(${x},${y})$ 到直线 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 的距离`, a: isSquare(square) ? fr(top, Math.sqrt(square)) : surd(fr(top, square), square), wrong: [fr(top, square), top, isSquare(square) ? fr(Math.abs(a * x + b * y), Math.sqrt(square)) : surd(fr(Math.abs(a * x + b * y), square), square), fr(top, Math.abs(a) + Math.abs(b))], note: '$\\frac{|ax_0+by_0+c|}{\\sqrt{a^2+b^2}}$' };
    }, 60),
    quiz('parallel-distance', '平行线间的距离', VALUE, 'value', (d) => {
      const [[a, b], c] = [d.pick([[3, 4], [4, -3], [1, 1], [1, -1], [5, 12], [1, 2]]), d.other(-9, 9)];
      const other = d.other(-9, 9, c);
      const [top, square] = [Math.abs(c - other), a * a + b * b];
      return { q: `求直线 $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ 与 $${sum([a, 'x'], [b, 'y'], [other, ''])}=0$ 的距离`, a: isSquare(square) ? fr(top, Math.sqrt(square)) : surd(fr(top, square), square), wrong: [top, fr(top, square), isSquare(square) ? fr(Math.abs(c + other), Math.sqrt(square)) : surd(fr(Math.abs(c + other), square), square), fr(top, Math.abs(a) + Math.abs(b))], note: '$\\frac{|c_1-c_2|}{\\sqrt{a^2+b^2}}$' };
    }, 45),
  ]),
  group('circles', '圆', [
    quiz('circle-center', '由标准方程求圆心', '输入圆心的坐标。', 'tuple', (d) => {
      const [x, y] = [d.other(-9, 9), d.int(-9, 9)];
      return { q: `$${circle(x, y, d.int(1, 30))}$`, a: `(${x},${y})`, note: '$(x-a)^2+(y-b)^2=r^2$ 的圆心为 $(a,b)$' };
    }, 16),
    quiz('circle-radius', '由标准方程求半径', '输入半径。', 'value', (d) => {
      const square = d.is() ? d.int(1, 10) ** 2 : d.int(2, 40);
      return { q: `$${circle(d.int(-9, 9), d.int(-9, 9), square)}$`, a: root(square), note: '等号右边是 $r^2$' };
    }, 16),
    quiz('circle-write', '由圆心与半径写方程', LINE, 'value', (d) => {
      const [[x, y], r] = [place(d), d.int(1, 9)];
      return { q: `求圆心为 $(${x},${y})$、半径为 ${r} 的圆的方程`, a: circle(x, y, r * r), note: '$(x-a)^2+(y-b)^2=r^2$' };
    }, 45),
    quiz('circle-through', '由圆心与圆上一点写方程', LINE, 'value', (d) => {
      const [[x, y], m, n] = [place(d, 5), d.int(-4, 4), d.other(-4, 4)];
      return { q: `求圆心为 $(${x},${y})$ 且过点 $(${x + m},${y + n})$ 的圆的方程`, a: circle(x, y, m * m + n * n), wrong: [circle(-x, -y, m * m + n * n), circle(x, y, Math.abs(m) + Math.abs(n)), circle(x + m, y + n, m * m + n * n)], note: '$r^2$ 等于距离的平方' };
    }, 60),
    quiz('circle-diameter', '由直径写方程', LINE, 'value', (d) => {
      const [[x, y], m, n] = [place(d, 4), d.int(-4, 4), d.other(-4, 4)];
      return { q: `求以 $(${x - m},${y - n})$，$(${x + m},${y + n})$ 为直径端点的圆的方程`, a: circle(x, y, m * m + n * n), wrong: [circle(x, y, 4 * (m * m + n * n)), circle(-x, -y, m * m + n * n), circle(2 * x, 2 * y, m * m + n * n)], note: '圆心是直径的中点' };
    }, 75),
    quiz('circle-general-center', '由一般方程求圆心', '输入圆心的坐标。', 'tuple', (d) => {
      const [x, y] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${generalCircle(x, y, d.int(1, 20))}$`, a: `(${x},${y})`, wrong: [`(${-x},${-y})`, `(${-2 * x},${-2 * y})`, `(${2 * x},${2 * y})`, `(${x},${-y})`], note: '$x^2+y^2+Dx+Ey+F=0$ 的圆心为 $\\left(-\\frac{D}{2},-\\frac{E}{2}\\right)$' };
    }),
    quiz('circle-general-radius', '由一般方程求半径', '输入半径。', 'value', (d) => {
      const [x, y, square] = [d.int(-5, 5), d.other(-5, 5), d.is() ? d.int(1, 6) ** 2 : d.int(2, 20)];
      return { q: `$${generalCircle(x, y, square)}$`, a: root(square), wrong: [square, surd(2, square), root(2 * square), root(Math.abs(x * x + y * y - square))], note: '$r=\\frac{1}{2}\\sqrt{D^2+E^2-4F}$' };
    }, 60),
    quiz('circle-exists', '是否表示圆', YES_NO, 'word', (d) => {
      const [x, y, square] = [d.int(-4, 4), d.other(-4, 4), d.pick([-6, -3, -1, 0, 1, 2, 4, 7])];
      return { q: `方程 $${generalCircle(x, y, square)}$ 表示圆吗？`, a: yes(square > 0), note: '要求 $D^2+E^2-4F>0$' };
    }, 45),
    quiz('circle-parameter', '表示圆的条件', INTERVAL, 'set', (d) => {
      const [x, y] = [d.other(-5, 5), d.int(-5, 5)];
      return { q: `方程 $${sum([1, 'x^2'], [1, 'y^2'], [-2 * x, 'x'], [-2 * y, 'y'], [1, 'm'])}=0$ 表示圆，求 $m$ 的取值范围`, a: below(x * x + y * y), note: '要求 $D^2+E^2-4F>0$' };
    }, 45),
    quiz('point-in-circle', '点与圆的位置关系', '输入“圆内”“圆上”或“圆外”（也可输入 in / on / out）。', 'word', (d) => {
      const [[x, y], m, n] = [place(d, 5), d.int(-4, 4), d.other(-4, 4)];
      const difference = d.pick([-2, -1, 0, 0, 1, 3]);
      const square = Math.max(1, m * m + n * n + difference);
      const text = m * m + n * n < square ? ['圆内', '内', 'in'] : m * m + n * n > square ? ['圆外', '外', 'out'] : ['圆上', '上', 'on'];
      return { q: `点 $(${x + m},${y + n})$ 与圆 $${circle(x, y, square)}$ 的位置关系`, a: text, note: '比较距离的平方与 $r^2$' };
    }),
    quiz('line-circle', '直线与圆的位置关系', '输入公共点的个数。', 'number', (d) => {
      const [[a, b, r], c] = [d.pick([[3, 4, 5], [4, -3, 5]]), d.int(1, 4)];
      const far = d.pick([-1, 0, 0, 1]);
      return { q: `直线 $${sum([a, 'x'], [b, 'y'], [r * (c + far) * d.sign(), ''])}=0$ 与圆 $x^2+y^2=${c * c}$`, a: 1 - far, wrong: [0, 1, 2, 3], note: '比较圆心到直线的距离与 $r$' };
    }, 45),
    quiz('chord-length', '弦长', VALUE, 'value', (d) => {
      const [distance, half] = [d.int(1, 4), d.int(1, 5)];
      return { q: `求直线 $${d.is() ? 'x' : 'y'}=${distance * d.sign()}$ 被圆 $x^2+y^2=${distance ** 2 + half ** 2}$ 截得的弦长`, a: 2 * half, wrong: [half, surd(2, distance ** 2 + half ** 2), 2 * distance, root(distance ** 2 + half ** 2)], note: '$2\\sqrt{r^2-d^2}$' };
    }),
    quiz('tangent-at-point', '圆上一点处的切线', LINE, 'value', (d) => {
      const [m, n, r] = d.pick(TRIPLES.slice(0, 2));
      const [x, y] = [m * d.sign(), n * d.sign()];
      return { q: `求圆 $x^2+y^2=${r * r}$ 在点 $(${x},${y})$ 处的切线方程`, a: line(x, y, -r * r), wrong: [line(x, -y, -r * r), line(x, y, r * r), line(y, -x, 0), line(x, y, -r)], note: '$x_0x+y_0y=r^2$' };
    }, 45),
  ]),
]);

/** (x^2)/a + (y^2)/b = 1, or with a minus. */
export const over = (letter: string, square: number) => (square === 1 ? `${letter}^2` : `\\frac{${letter}^2}{${square}}`);
export const ellipse = (x: number, y: number) => `${over('x', x)}+${over('y', y)}=1`;
const hyperbola = (real: number, imaginary: number, isX: boolean) =>
  isX ? `${over('x', real)}-${over('y', imaginary)}=1` : `${over('y', real)}-${over('x', imaginary)}=1`;

/** The squares of the half axes and of c, with the long axis on x or y. */
function anyEllipse(d: Dice) {
  const [a2, b2] = d.pick([[25, 9], [25, 16], [9, 4], [9, 5], [16, 7], [16, 12], [4, 3], [4, 1], [12, 3], [8, 4], [10, 6], [20, 4], [6, 2], [9, 8], [36, 20], [49, 24]]);
  const isX = d.is();
  return { a2, b2, c2: a2 - b2, isX, text: isX ? ellipse(a2, b2) : ellipse(b2, a2) };
}
function anyHyperbola(d: Dice) {
  const [a2, b2] = d.pick([[9, 16], [16, 9], [4, 5], [1, 3], [3, 1], [4, 12], [25, 16], [9, 3], [16, 7], [4, 9], [1, 1], [5, 4], [8, 8], [25, 144]]);
  const isX = d.is(0.6);
  return { a2, b2, c2: a2 + b2, isX, text: hyperbola(a2, b2, isX) };
}
/** Both points on the axis at this distance. */
const onAxis = (distance: string, isX: boolean) => (isX ? `(\\pm${distance},0)` : `(0,\\pm${distance})`);
const TWO_FOCI = '已知 $F_1$，$F_2$ 是曲线';

const ellipseWith = (d: Dice) => d.pick([[4, 1, 2], [9, 1, 3], [9, 4, 3], [16, 1, 4], [16, 4, 4], [16, 9, 4], [25, 9, 5], [25, 16, 5], [25, 4, 5], [36, 4, 6], [36, 16, 6]]);

export const conics = group('conics', '圆锥曲线', [
  group('ellipse', '椭圆', [
    quiz('ellipse-axis', '长轴在哪条轴上', '长轴在哪条轴上？输入 x 或 y。', 'word', (d) => {
      const { isX, text } = anyEllipse(d);
      return { q: `$${text}$`, a: isX ? ['x'] : ['y'], note: '分母大的对应长轴' };
    }, 10),
    quiz('ellipse-c', '半焦距', '输入 c。', 'value', (d) => {
      const { c2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: root(c2), note: '$c^2=a^2-b^2$' };
    }, 20),
    quiz('ellipse-foci', '焦点', '输入两个焦点，可以用 ±，例如 (±3,0)。', 'list', (d) => {
      const { a2, b2, c2, isX, text } = anyEllipse(d);
      return { q: `$${text}$`, a: onAxis(root(c2), isX), wrong: [onAxis(root(c2), !isX), onAxis(root(a2), isX), onAxis(root(b2), !isX), onAxis(root(a2 + b2), isX)], note: '$c^2=a^2-b^2$，焦点在长轴上' };
    }),
    quiz('ellipse-vertices', '长轴端点', '输入长轴的两个端点，可以用 ±，例如 (±3,0)。', 'list', (d) => {
      const { a2, b2, isX, text } = anyEllipse(d);
      return { q: `$${text}$`, a: onAxis(root(a2), isX), wrong: [onAxis(root(a2), !isX), onAxis(root(b2), !isX), onAxis(root(a2 - b2), isX), onAxis(root(b2), isX)], note: '$(\\pm a,0)$ 或 $(0,\\pm a)$' };
    }, 20),
    quiz('ellipse-long', '长轴长', '输入长轴长。', 'value', (d) => {
      const { a2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: surd(2, a2), note: '长轴长为 $2a$，不是 $a$' };
    }, 16),
    quiz('ellipse-short', '短轴长', '输入短轴长。', 'value', (d) => {
      const { b2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: surd(2, b2), note: '短轴长为 $2b$，不是 $b$' };
    }, 16),
    quiz('ellipse-eccentricity', '离心率', '输入离心率。', 'value', (d) => {
      const { a2, c2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: rootOf(fr(c2, a2)), note: '$e=\\frac{c}{a}=\\sqrt{1-\\frac{b^2}{a^2}}$' };
    }),
    quiz('ellipse-sum', '到两焦点的距离之和', VALUE, 'value', (d) => {
      const { a2, text } = anyEllipse(d);
      return { q: `${TWO_FOCI} $${text}$ 的两个焦点，点 $P$ 在曲线上，求 $|PF_1|+|PF_2|$`, a: surd(2, a2), note: '$|PF_1|+|PF_2|=2a$' };
    }, 20),
    quiz('ellipse-other-distance', '到另一焦点的距离', NUMBER, 'number', (d) => {
      const [a2, c2, a] = ellipseWith(d);
      const near = d.int(a - Math.floor(Math.sqrt(c2)), a);
      return { q: `${TWO_FOCI} $${ellipse(a2, a2 - c2)}$ 的两个焦点，点 $P$ 在曲线上，且 $|PF_1|=${near}$，求 $|PF_2|$`, a: 2 * a - near, note: '$|PF_1|+|PF_2|=2a$' };
    }, 20),
    quiz('ellipse-perimeter', '焦点三角形的周长', VALUE, 'value', (d) => {
      const [a2, c2, a] = ellipseWith(d);
      return { q: `${TWO_FOCI} $${ellipse(a2, a2 - c2)}$ 的两个焦点，点 $P$ 在曲线上，求 $\\triangle PF_1F_2$ 的周长`, a: 2 * a + 2 * Math.sqrt(c2), note: '$2a+2c$' };
    }),
    quiz('ellipse-chord', '过焦点的弦与周长', VALUE, 'value', (d) => {
      const { a2, text } = anyEllipse(d);
      return { q: `${TWO_FOCI} $${text}$ 的两个焦点，过 $F_1$ 的直线交曲线于 $A$，$B$ 两点，求 $\\triangle ABF_2$ 的周长`, a: surd(4, a2), note: '$4a$，因为 $A$，$B$ 各贡献 $2a$' };
    }),
    quiz('ellipse-write', '由长轴与短轴写方程', LINE, 'value', (d) => {
      const [b, a] = d.several(2, 1, 8);
      const isX = d.is();
      return { q: `中心在原点，长轴长 ${2 * a}，在 ${isX ? 'x' : 'y'} 轴上，短轴长 ${2 * b}，求椭圆的方程`, a: isX ? ellipse(a * a, b * b) : ellipse(b * b, a * a), note: '先取轴长的一半，再平方' };
    }, 45),
    quiz('ellipse-write-foci', '由焦点与长轴写方程', LINE, 'value', (d) => {
      const [[a2, c2, a], isX] = [ellipseWith(d), d.is()];
      return { q: `焦点为 $${onAxis(`${Math.sqrt(c2)}`, isX)}$，长轴长 ${2 * a}，求椭圆的方程`, a: isX ? ellipse(a2, a2 - c2) : ellipse(a2 - c2, a2), note: '$b^2=a^2-c^2$' };
    }, 60),
    quiz('ellipse-write-e', '由焦点与离心率写方程', LINE, 'value', (d) => {
      const [[a2, c2, a], isX] = [ellipseWith(d), d.is()];
      const c = Math.sqrt(c2);
      return { q: `中心在原点，一个焦点为 $${isX ? `(${c},0)` : `(0,${c})`}$，$e=${fr(c, a)}$，求椭圆的方程`, a: isX ? ellipse(a2, a2 - c2) : ellipse(a2 - c2, a2), note: '$a=\\frac{c}{e}$，再用 $b^2=a^2-c^2$' };
    }, 75),
    quiz('ellipse-same-foci', '共焦点的椭圆', LINE, 'value', (d) => {
      const { b2, c2, isX, text } = anyEllipse(d);
      const b = d.pick([1, 2, 3, 4, 5].filter((value) => value * value !== b2));
      return { q: `求与 $${text}$ 有相同焦点且短轴长为 ${2 * b} 的椭圆的方程`, a: isX ? ellipse(b * b + c2, b * b) : ellipse(b * b, b * b + c2), note: '$c$ 不变，$a^2=b^2+c^2$' };
    }, 75),
  ]),
  group('hyperbola', '双曲线', [
    quiz('hyperbola-axis', '焦点在哪条轴上', '焦点在哪条轴上？输入 x 或 y。', 'word', (d) => {
      const { isX, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: isX ? ['x'] : ['y'], note: '看哪一项为正，而不是看分母大小' };
    }, 10),
    quiz('hyperbola-c', '半焦距', '输入 c。', 'value', (d) => {
      const { c2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: root(c2), note: '$c^2=a^2+b^2$' };
    }, 20),
    quiz('hyperbola-foci', '焦点', '输入两个焦点，可以用 ±，例如 (±3,0)。', 'list', (d) => {
      const { a2, b2, c2, isX, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: onAxis(root(c2), isX), wrong: [onAxis(root(c2), !isX), onAxis(root(a2), isX), onAxis(root(b2), !isX), onAxis(root(4 * c2), isX)], note: '$c^2=a^2+b^2$，焦点在正项对应的轴上' };
    }),
    quiz('hyperbola-focal', '焦距', '输入焦距。', 'value', (d) => {
      const { c2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: surd(2, c2), note: '焦距为 $2c$，其中 $c^2=a^2+b^2$' };
    }, 20),
    quiz('hyperbola-real', '实轴长', '输入实轴长。', 'value', (d) => {
      const { a2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: surd(2, a2), note: '实轴长为 $2a$，$a^2$ 是正项的分母' };
    }, 16),
    quiz('hyperbola-imaginary', '虚轴长', '输入虚轴长。', 'value', (d) => {
      const { b2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: surd(2, b2), note: '虚轴长为 $2b$，$b^2$ 是负项的分母' };
    }, 16),
    quiz('hyperbola-eccentricity', '离心率', '输入离心率。', 'value', (d) => {
      const { a2, c2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: rootOf(fr(c2, a2)), note: '$e=\\frac{c}{a}=\\sqrt{1+\\frac{b^2}{a^2}}$' };
    }),
    quiz('hyperbola-asymptote', '渐近线', '输入渐近线的正斜率。', 'value', (d) => {
      const { a2, b2, isX, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: rootOf(isX ? fr(b2, a2) : fr(a2, b2)), note: '焦点在 x 轴：$y=\\pm\\frac{b}{a}x$；焦点在 y 轴：$y=\\pm\\frac{a}{b}x$' };
    }),
    quiz('hyperbola-difference', '到两焦点的距离之差', VALUE, 'value', (d) => {
      const { a2, text } = anyHyperbola(d);
      return { q: `${TWO_FOCI} $${text}$ 的两个焦点，点 $P$ 在曲线上，求 $\\left||PF_1|-|PF_2|\\right|$`, a: surd(2, a2), note: '$2a$' };
    }, 20),
    quiz('hyperbola-write', '由焦点与实轴写方程', LINE, 'value', (d) => {
      const [a, isX] = [d.int(1, 5), d.is()];
      const c = a + d.int(1, 4);
      return { q: `焦点为 $${onAxis(`${c}`, isX)}$，实轴长 ${2 * a}，求双曲线的方程`, a: hyperbola(a * a, c * c - a * a, isX), note: '$b^2=c^2-a^2$' };
    }, 60),
  ]),
  group('parabola', '抛物线', [
    quiz('parabola-focus', '由 y^2=kx 求焦点', POINT, 'tuple', (d) => {
      const [k, isX] = [d.other(-24, 24), d.is()];
      return { q: `求抛物线 $${isX ? 'y' : 'x'}^2=${sum([k, isX ? 'x' : 'y'])}$ 的焦点`, a: isX ? `\\left(${fr(k, 4)},0\\right)` : `\\left(0,${fr(k, 4)}\\right)`, note: '$y^2=2px$ 的焦点为 $\\left(\\frac{p}{2},0\\right)$，即一次项系数的四分之一' };
    }, 20),
    quiz('parabola-directrix', '由 y^2=kx 求准线', LINE, 'value', (d) => {
      const [k, isX] = [d.other(-24, 24), d.is()];
      return { q: `求抛物线 $${isX ? 'y' : 'x'}^2=${sum([k, isX ? 'x' : 'y'])}$ 的准线`, a: `${isX ? 'x' : 'y'}=${fr(-k, 4)}`, note: '$y^2=2px$ 的准线为 $x=-\\frac{p}{2}$' };
    }, 20),
    quiz('parabola-graph-focus', '由 y=ax^2 求焦点', POINT, 'tuple', (d) => {
      const a = d.is() ? fr(d.other(-6, 6)) : fr(d.sign(), d.int(2, 12));
      return { q: `求抛物线 $y=${sum([a, 'x^2'])}$ 的焦点`, a: `\\left(0,${fr(a.d, 4 * a.n)}\\right)`, note: '先化为 $x^2=\\frac{1}{a}y$，焦点为 $\\left(0,\\frac{1}{4a}\\right)$' };
    }),
    quiz('parabola-graph-directrix', '由 y=ax^2 求准线', LINE, 'value', (d) => {
      const a = d.is() ? fr(d.other(-6, 6)) : fr(d.sign(), d.int(2, 12));
      return { q: `求抛物线 $y=${sum([a, 'x^2'])}$ 的准线`, a: `y=${fr(-a.d, 4 * a.n)}`, note: '先化为 $x^2=\\frac{1}{a}y$，准线为 $y=-\\frac{1}{4a}$' };
    }),
    quiz('parabola-through', '由一点求 p', '输入 p。', 'number', (d) => {
      const [x, y] = [d.int(1, 6), d.other(-8, 8)];
      return { q: `抛物线 $y^2=2px$ 过点 $(${x},${y})$，求 $p$`, a: fr(y * y, 2 * x), note: '把点代入方程' };
    }, 20),
    quiz('parabola-radius', '焦半径', NUMBER, 'number', (d) => {
      const [k, value, isX] = [d.int(1, 12) * 2, d.int(1, 9), d.is()];
      return { q: `点 $P$ 在抛物线 $${isX ? 'y' : 'x'}^2=${k}${isX ? 'x' : 'y'}$ 上，且 $P$ 的 $${isX ? 'x' : 'y'}$ 坐标为 ${value}，$F$ 为焦点，求 $|PF|$`, a: fr(k, 4).plus(value), note: '$|PF|=x_0+\\frac{p}{2}$，即到准线的距离' };
    }),
    quiz('parabola-radius-back', '由焦半径求坐标', NUMBER, 'number', (d) => {
      const [k, value, isX] = [d.int(1, 8) * 4, d.int(1, 9), d.is()];
      const letter = isX ? 'x' : 'y';
      return { q: `点 $P$ 在抛物线 $${isX ? 'y' : 'x'}^2=${k}${letter}$ 上，$F$ 为焦点，$|PF|=${k / 4 + value}$，求 $P$ 的 $${letter}$ 坐标`, a: value, note: '$x_0=|PF|-\\frac{p}{2}$' };
    }),
    quiz('parabola-write', '由焦点写方程', LINE, 'value', (d) => {
      const [p, isX] = [fr(d.other(-12, 12), d.pick([1, 1, 2])), d.is()];
      return { q: `求顶点在原点、焦点为 $${isX ? `\\left(${p},0\\right)` : `\\left(0,${p}\\right)`}$ 的抛物线方程`, a: `${isX ? 'y' : 'x'}^2=${sum([p.times(4), isX ? 'x' : 'y'])}`, note: '$y^2=2px$，焦点为 $\\left(\\frac{p}{2},0\\right)$' };
    }, 45),
    quiz('parabola-chord', '焦点弦', NUMBER, 'number', (d) => {
      const k = d.int(1, 6) * 2;
      // The sum of a focal chord is at least p.
      const total = d.int(Math.max(5, k / 2), 15);
      return { q: `过抛物线 $y^2=${k}x$ 焦点的直线交抛物线于 $A$，$B$ 两点，且 $x_A+x_B=${total}$，求 $|AB|$`, a: fr(k, 2).plus(total), note: '$|AB|=x_A+x_B+p$' };
    }),
  ]),
  group('conic-types', '曲线类型的判断', [
    quiz('conic-type', '由 mx^2+ny^2=1 判断', '输入“圆”“椭圆”或“双曲线”（也可输入 c / e / h）。', 'word', (d) => {
      const [m, kind] = [d.int(1, 9), d.int(0, 2)];
      const n = kind === 0 ? m : kind === 1 ? d.other(1, 9, m) : -d.int(1, 9);
      const isTurned = d.is() && kind === 2;
      return { q: `$${isTurned ? sum([n, 'x^2'], [m, 'y^2']) : sum([m, 'x^2'], [n, 'y^2'])}=1$`, a: [['圆', 'circle', 'c'], ['椭圆', 'ellipse', 'e'], ['双曲线', 'hyperbola', 'h']][kind], note: '系数相等：圆；同为正：椭圆；异号：双曲线' };
    }, 12),
    quiz('conic-foci-axis', 'mx^2+ny^2=1 的焦点在哪条轴上', '焦点在哪条轴上？输入 x 或 y。', 'word', (d) => {
      const [m, isHyperbola] = [d.int(1, 9), d.is()];
      const n = isHyperbola ? -d.int(1, 9) : d.other(1, 9, m);
      const isTurned = d.is();
      const [x, y] = isTurned ? [n, m] : [m, n];
      const isX = isHyperbola ? x > 0 : x < y;
      return { q: `$${sum([x, 'x^2'], [y, 'y^2'])}=1$`, a: isX ? ['x'] : ['y'], note: '先化为 $\\frac{x^2}{1/m}+\\frac{y^2}{1/n}=1$' };
    }, 25),
    quiz('hyperbola-parameter', '表示双曲线的条件', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      return { q: `方程 $\\frac{x^2}{k${p ? signed(-p) : ''}}+\\frac{y^2}{${q || ''}-k}=1$ 表示双曲线，求 $k$ 的取值范围`, a: `${below(p)}\\cup${open(q, INF)}`, note: '两个分母异号' };
    }, 60),
    quiz('ellipse-parameter', '表示椭圆的条件', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      const middle = fr(p + q, 2);
      return { q: `方程 $\\frac{x^2}{k${p ? signed(-p) : ''}}+\\frac{y^2}{${q || ''}-k}=1$ 表示椭圆（不是圆），求 $k$ 的取值范围`, a: `${open(p, middle)}\\cup${open(middle, q)}`, note: '两个分母都为正且不相等' };
    }, 75),
    quiz('ellipse-axis-parameter', '焦点在 x 轴上的条件', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      return { q: `方程 $\\frac{x^2}{k${p ? signed(-p) : ''}}+\\frac{y^2}{${q || ''}-k}=1$ 表示焦点在 x 轴上的椭圆，求 $k$ 的取值范围`, a: interval(fr(p + q, 2), q, false, false), note: '$x^2$ 的分母较大，且两个分母都为正' };
    }, 75),
  ]),
]);
