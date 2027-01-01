import { group, INTERVAL, NUMBER, quiz, VALUE } from '../quiz';
import { fr, interval, piTimes, root, rootOf, signed, sum, surd, term, TRIPLES, type Dice } from '../tools';
import { degrees } from './geometry';

export type Name = 'sin' | 'cos' | 'tan';
export const NAMES: Name[] = ['sin', 'cos', 'tan'];
const DEGREES = '输入角度（度）。';
const RADIANS = '输入弧度，例如 2pi/3。';

/** The exact values for the multiples of 30 and 45 degrees, or null where tan has none. */
export function exact(name: Name, angle: number): string | null {
  const turned = ((angle % 360) + 360) % 360;
  if (name === 'cos') return exact('sin', turned + 90);
  if (name === 'tan') {
    if (turned % 180 === 90) return null;
    const [value, isMinus] = [turned % 180, turned % 180 > 90];
    const text = { 0: '0', 30: '\\frac{\\sqrt{3}}{3}', 45: '1', 60: '\\sqrt{3}' }[isMinus ? 180 - value : value];
    return `${isMinus ? '-' : ''}${text}`;
  }
  const near = turned % 180 > 90 ? 180 - (turned % 180) : turned % 180;
  const text = { 0: '0', 30: '\\frac{1}{2}', 45: '\\frac{\\sqrt{2}}{2}', 60: '\\frac{\\sqrt{3}}{2}', 90: '1' }[near];
  return `${turned > 180 ? '-' : ''}${text}`;
}

export const ALL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const quadrantOf = (angle: number) => Math.floor((((angle % 360) + 360) % 360) / 90) + 1;
export const inRadians = (angle: number) => piTimes(angle, 180);
const written = (d: Dice, angle: number) => (d.is() ? `${angle}^\\circ` : inRadians(angle));

const special = (name: string, title: string, fn: Name, angles: number[], note: string) =>
  quiz(name, title, VALUE, 'value', (d) => {
    for (;;) {
      const angle = d.pick(angles);
      const value = exact(fn, angle);
      if (value !== null) return { q: `$\\${fn}${angle < 0 ? `\\left(${written(d, angle)}\\right)` : ` ${written(d, angle)}`}$`, a: value, note };
    }
  }, 16);

const FIRST = [0, 30, 45, 60, 90];
const LATER = ALL.filter((angle) => angle > 90);

/** Signs of sin, cos, and tan in a quadrant. */
export const signOf = (name: Name, quadrant: number) => {
  if (name === 'sin') return quadrant <= 2 ? 1 : -1;
  if (name === 'cos') return quadrant === 1 || quadrant === 4 ? 1 : -1;
  return quadrant % 2 ? 1 : -1;
};

/** An angle in a quadrant with a sine and a cosine that are fractions. */
export function anyAngle(d: Dice, quadrants = [1, 2, 3, 4]) {
  const [m, n, r] = d.pick(TRIPLES);
  const [s, c] = d.is() ? [m, n] : [n, m];
  const quadrant = d.pick(quadrants);
  return { quadrant, r, s: s * signOf('sin', quadrant), c: c * signOf('cos', quadrant) };
}
const IN = ['', '一', '二', '三', '四'];
export const inQuadrant = (quadrant: number) => `$\\alpha$ 是第${IN[quadrant]}象限角`;

/** One rule such as sin(180° - a) = sin a, with an answer in sin, cos, or tan of the letter. */
const reduction = (name: string, title: string, turn: string, results: [Name, string][], note: string) =>
  quiz(name, title, '用该字母的 sin、cos 或 tan 表示。', 'value', (d) => {
    const [[fn, result], letter] = [d.pick(results), d.pick(['a', 'b', 'x', 'y'])];
    return { q: `$\\${fn}\\left(${turn}${letter}\\right)$`, a: `${result} ${letter}`, note };
  }, 16);

const s = '\\sin';
const c = '\\cos';
const t = '\\tan';

export const trigonometry = group('trigonometry', '三角函数', [
  group('angles', '角', [
    quiz('degrees-to-radians', '角度化弧度', RADIANS, 'value', (d) => {
      const angle = d.pick([...ALL.slice(1), 15, 75, 20, 36, 72, 105, -30, -45, -60, -90, 360]);
      return { q: `$${angle}^\\circ$`, a: inRadians(angle), note: '乘以 $\\frac{\\pi}{180}$' };
    }, 16),
    quiz('radians-to-degrees', '弧度化角度', DEGREES, 'number', (d) => {
      const angle = d.pick([...ALL.slice(1), 15, 75, 20, 36, 72, 105, -30, -45, -60, -90, 360]);
      return { q: `$${inRadians(angle)}$`, a: degrees(angle), note: '乘以 $\\frac{180}{\\pi}$' };
    }, 16),
    quiz('coterminal-degrees', '终边相同的角（角度）', '输入 0 到 360 度之间的角。', 'number', (d) => {
      const angle = d.int(1, 23) * 15;
      return { q: `$${angle + 360 * d.pick([-3, -2, -1, 1, 2, 3, 5])}^\\circ$`, a: degrees(angle), note: '加上或减去 $360^\\circ$ 的整数倍' };
    }, 20),
    quiz('coterminal-radians', '终边相同的角（弧度）', '输入 0 到 2pi 之间的角。', 'value', (d) => {
      const below = d.pick([2, 3, 4, 6]);
      const top = d.int(1, 2 * below - 1);
      return { q: `$${piTimes(top + 2 * below * d.pick([-2, -1, 1, 2, 3]), below)}$`, a: piTimes(top, below), note: '加上或减去 $2\\pi$ 的整数倍' };
    }, 25),
    quiz('angle-quadrant', '角所在的象限', '在第几象限？输入 1、2、3 或 4。', 'number', (d) => {
      const angle = 90 * d.int(-9, 9) + d.pick([10, 30, 45, 60, 80]);
      return { q: `$${angle % 15 === 0 ? written(d, angle) : `${angle}^\\circ`}$`, a: quadrantOf(angle), note: '先化到 $0^\\circ$ 与 $360^\\circ$ 之间' };
    }, 20),
    quiz('radian-quadrant', '1、2、3 等弧度所在的象限', '在第几象限？输入 1、2、3 或 4。', 'number', (d) => {
      const angle = d.other(-6, 7);
      return { q: `${angle} 弧度的角`, a: quadrantOf((angle * 180) / Math.PI), note: '$1$ 弧度约为 $57.3^\\circ$' };
    }, 20),
    quiz('arc-length', '弧长', '输入弧长（用 pi 表示）。', 'value', (d) => {
      const [r, angle] = [d.int(1, 12), d.pick([30, 45, 60, 90, 120, 135, 150, 180, 240, 270])];
      return { q: `半径为 ${r}，圆心角为 $${written(d, angle)}$`, a: piTimes(r * angle, 180), note: '$l=\\alpha r$，$\\alpha$ 用弧度' };
    }),
    quiz('sector-area', '扇形面积', '输入面积（用 pi 表示）。', 'value', (d) => {
      const [r, angle] = [d.int(1, 12), d.pick([30, 45, 60, 90, 120, 135, 150, 180, 240, 270])];
      return { q: `半径为 ${r}，圆心角为 $${written(d, angle)}$`, a: piTimes(r * r * angle, 360), note: '$S=\\frac{1}{2}\\alpha r^2=\\frac{1}{2}lr$，$\\alpha$ 用弧度' };
    }),
    quiz('sector-angle', '由弧长与半径求圆心角', '输入弧度。', 'number', (d) => {
      const [r, l] = [d.int(1, 10), d.int(1, 20)];
      return { q: `扇形的半径为 ${r}，弧长为 ${l}，求圆心角`, a: fr(l, r), note: '$\\alpha=\\frac{l}{r}$' };
    }, 16),
  ]),
  group('trig-values', '特殊角的三角函数值', [
    special('sin-first', '0° 到 90° 的正弦', 'sin', FIRST, '$0^\\circ,30^\\circ,45^\\circ,60^\\circ,90^\\circ$ 的 $\\sin$ 依次为 $0,\\frac{1}{2},\\frac{\\sqrt{2}}{2},\\frac{\\sqrt{3}}{2},1$'),
    special('cos-first', '0° 到 90° 的余弦', 'cos', FIRST, '$0^\\circ,30^\\circ,45^\\circ,60^\\circ,90^\\circ$ 的 $\\cos$ 依次为 $1,\\frac{\\sqrt{3}}{2},\\frac{\\sqrt{2}}{2},\\frac{1}{2},0$'),
    special('tan-first', '0° 到 60° 的正切', 'tan', FIRST, '$0^\\circ,30^\\circ,45^\\circ,60^\\circ$ 的 $\\tan$ 依次为 $0,\\frac{\\sqrt{3}}{3},1,\\sqrt{3}$'),
    special('sin-any', '大于 90° 的正弦', 'sin', LATER, '先求与 x 轴所夹的锐角，再定符号。第一、二象限 $\\sin>0$'),
    special('cos-any', '大于 90° 的余弦', 'cos', LATER, '先求与 x 轴所夹的锐角，再定符号。第一、四象限 $\\cos>0$'),
    special('tan-any', '大于 90° 的正切', 'tan', LATER, '先求与 x 轴所夹的锐角，再定符号。第一、三象限 $\\tan>0$'),
    special('sin-negative', '负角的正弦', 'sin', ALL.slice(1).map((angle) => -angle), '$\\sin(-\\alpha)=-\\sin\\alpha$'),
    special('cos-negative', '负角的余弦', 'cos', ALL.slice(1).map((angle) => -angle), '$\\cos(-\\alpha)=\\cos\\alpha$'),
    special('sin-large', '大于 360° 的正弦', 'sin', ALL.map((angle) => angle + 360), '$\\sin(\\alpha+2\\pi)=\\sin\\alpha$'),
    special('cos-large', '大于 360° 的余弦', 'cos', ALL.map((angle) => angle + 360), '$\\cos(\\alpha+2\\pi)=\\cos\\alpha$'),
    quiz('trig-expression', '两个特殊值相乘', VALUE, 'value', (d) => {
      const [f, g] = [d.pick<Name>(['sin', 'cos']), d.pick(NAMES)];
      const [x, y] = [d.pick([30, 45, 60]), d.pick([30, 45, 60])];
      const text = `\\${f} ${x}^\\circ\\cdot\\${g} ${y}^\\circ`;
      return { q: `$${text}$`, a: productOf(exact(f, x)!, exact(g, y)!) };
    }),
    quiz('angle-from-value', '由函数值求角', '输入 0 到 180 度之间的角。', 'number', (d) => {
      const angle = d.pick([0, 30, 45, 60, 120, 135, 150, 180]);
      const fn = angle === 0 || angle === 180 ? 'cos' : d.pick<Name>(['cos', 'tan']);
      return { q: `已知 $\\${fn}\\alpha=${exact(fn, angle)}$，且 $0^\\circ\\le\\alpha\\le180^\\circ$，求 $\\alpha$`, a: degrees(angle) };
    }, 20),
  ]),
  group('trig-signs', '三角函数值的符号', [
    quiz('trig-sign', '判断符号', '输入 + 或 -。', 'word', (d) => {
      const [fn, angle] = [d.pick(NAMES), 90 * d.int(0, 3) + d.pick([10, 20, 40, 50, 70, 80])];
      return { q: `$\\${fn} ${angle}^\\circ$`, a: signOf(fn, quadrantOf(angle)) > 0 ? ['+', '正'] : ['-', '负'], note: '一全正，二正弦，三正切，四余弦' };
    }, 10),
    quiz('trig-sign-radians', '1、2、3 等弧度的符号', '输入 + 或 -。', 'word', (d) => {
      const [fn, angle] = [d.pick(NAMES), d.int(1, 7)];
      return { q: `$\\${fn} ${angle}$`, a: signOf(fn, quadrantOf((angle * 180) / Math.PI)) > 0 ? ['+', '正'] : ['-', '负'], note: '$\\frac{\\pi}{2}\\approx1.57$，$\\pi\\approx3.14$，$\\frac{3\\pi}{2}\\approx4.71$，$2\\pi\\approx6.28$' };
    }, 16),
    quiz('quadrant-from-signs', '由两个符号判断象限', '输入 1、2、3 或 4。', 'number', (d) => {
      const quadrant = d.int(1, 4);
      const [f, g] = d.shuffled(NAMES);
      const text = (fn: Name) => `\\${fn}\\alpha${signOf(fn, quadrant) > 0 ? '>' : '<'}0`;
      return { q: `已知 $${text(f)}$ 且 $${text(g)}$，$\\alpha$ 在第几象限？`, a: quadrant, note: '一全正，二正弦，三正切，四余弦' };
    }, 16),
  ]),
  group('trig-definition', '三角函数的定义', [
    ...NAMES.map((fn) =>
      quiz(`${fn}-from-point`, `由终边上的点求${{ sin: '正弦', cos: '余弦', tan: '正切' }[fn]}`, VALUE, 'value', (d) => {
        const [m, n] = d.pick<[number, number]>([[3, 4], [4, 3], [5, 12], [8, 15], [1, 2], [2, 1], [1, 1], [1, 3], [6, 8]]);
        const [x, y, square] = [m * d.sign(), n * d.sign(), m * m + n * n];
        const value = fn === 'tan' ? fr(y, x) : surd(fr(fn === 'sin' ? y : x, square), square);
        return { q: `角 $\\alpha$ 的终边过点 $(${x},${y})$，求 $\\${fn}\\alpha$`, a: value, note: `$\\${fn}\\alpha=${{ sin: '\\frac{y}{r}', cos: '\\frac{x}{r}', tan: '\\frac{y}{x}' }[fn]}$${fn === 'tan' ? '' : '，其中 $r=\\sqrt{x^2+y^2}$'}` };
      }, 30)),
    ...NAMES.map((fn) =>
      quiz(`${fn}-in-triangle`, `直角三角形中的${{ sin: '正弦', cos: '余弦', tan: '正切' }[fn]}`, VALUE, 'number', (d) => {
        const [m, n, r] = d.pick(TRIPLES);
        const [a, b] = d.is() ? [m, n] : [n, m];
        return { q: `在直角三角形中，$C$ 为直角，$BC=${a}$，$AC=${b}$，$AB=${r}$，求 $\\${fn} A$`, a: { sin: fr(a, r), cos: fr(b, r), tan: fr(a, b) }[fn], note: { sin: '对边比斜边', cos: '邻边比斜边', tan: '对边比邻边' }[fn] };
      }, 20)),
    quiz('point-from-tangent', '由正切求坐标', NUMBER, 'number', (d) => {
      const [x, k] = [d.other(-6, 6), fr(d.other(-5, 5), d.int(1, 3))];
      return { q: `点 $(${x},y)$ 在角 $\\alpha$ 的终边上，且 $\\tan\\alpha=${k}$，求 $y$`, a: k.times(x), note: '$\\tan\\alpha=\\frac{y}{x}$' };
    }, 20),
  ]),
  group('trig-one-angle', '同角三角函数的关系', [
    quiz('cos-from-sin', '由正弦求余弦', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$，${inQuadrant(a.quadrant)}，求 $\\cos\\alpha$`, a: fr(a.c, a.r), wrong: [fr(-a.c, a.r), fr(a.s, a.r), fr(a.s, a.c), fr(-a.s, a.r)], note: '$\\cos\\alpha=\\pm\\sqrt{1-\\sin^2\\alpha}$，符号由象限决定' };
    }, 45),
    quiz('sin-from-cos', '由余弦求正弦', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\cos\\alpha=${fr(a.c, a.r)}$，${inQuadrant(a.quadrant)}，求 $\\sin\\alpha$`, a: fr(a.s, a.r), wrong: [fr(-a.s, a.r), fr(a.c, a.r), fr(a.s, a.c), fr(-a.c, a.r)], note: '$\\sin\\alpha=\\pm\\sqrt{1-\\cos^2\\alpha}$，符号由象限决定' };
    }, 45),
    quiz('tan-from-sin', '由正弦求正切', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$，${inQuadrant(a.quadrant)}，求 $\\tan\\alpha$`, a: fr(a.s, a.c), wrong: [fr(-a.s, a.c), fr(a.c, a.s), fr(-a.c, a.s), fr(a.c, a.r)], note: '先求 $\\cos\\alpha$，再用 $\\tan\\alpha=\\frac{\\sin\\alpha}{\\cos\\alpha}$' };
    }, 45),
    quiz('sin-from-tan', '由正切求正弦', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\tan\\alpha=${fr(a.s, a.c)}$，${inQuadrant(a.quadrant)}，求 $\\sin\\alpha$`, a: fr(a.s, a.r), wrong: [fr(-a.s, a.r), fr(a.c, a.r), fr(-a.c, a.r)], note: '$|\\cos\\alpha|=\\frac{1}{\\sqrt{1+\\tan^2\\alpha}}$，再由象限定符号' };
    }, 60),
    quiz('cos-both-signs', '象限未知', '输入所有值。', 'list', (d) => {
      const a = anyAngle(d, [1]);
      const isSin = d.is();
      return { q: `$\\${isSin ? 'sin' : 'cos'}\\alpha=${fr(isSin ? a.s : a.c, a.r)}$，求 $\\${isSin ? 'cos' : 'sin'}\\alpha$`, a: `\\pm${fr(isSin ? a.c : a.s, a.r)}`, note: '象限未知时，正负都有可能' };
    }, 45),
    quiz('pythagorean-identity', 'sin² + cos²', NUMBER, 'number', (d) => {
      const [k, angle, m] = [d.int(1, 6), d.int(1, 89), d.int(-5, 5)];
      const kText = k === 1 ? '' : k;
      return { q: `$${kText}\\sin^2${angle}^\\circ+${kText}\\cos^2${angle}^\\circ${m ? signed(m) : ''}$`, a: k + m, note: '$\\sin^2\\alpha+\\cos^2\\alpha=1$' };
    }, 12),
    quiz('sin-plus-cos', '由 sin a + cos a 求值', '输入 sin a cos a 的值。', 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\sin\\alpha+\\cos\\alpha=${fr(a.s + a.c, a.r)}$`, a: fr(a.s * a.c, a.r * a.r), wrong: [fr(2 * a.s * a.c, a.r * a.r), fr(-a.s * a.c, a.r * a.r), fr((a.s + a.c) ** 2, a.r * a.r), fr(-2 * a.s * a.c, a.r * a.r)], note: '$(\\sin\\alpha+\\cos\\alpha)^2=1+2\\sin\\alpha\\cos\\alpha$' };
    }, 60),
  ]),
  group('trig-quotients', '已知正切求值', [
    quiz('homogeneous-value', '齐次分式', NUMBER, 'number', (d) => {
      for (;;) {
        const [k, a, b, m, n] = [fr(d.other(-4, 4), d.int(1, 3)), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3)];
        const below = k.times(m).plus(n);
        if (below.n && a * n !== b * m) return { q: `$\\tan\\alpha=${k}$，求 $\\frac{${sum([a, '\\sin\\alpha'], [b, '\\cos\\alpha'])}}{${sum([m, '\\sin\\alpha'], [n, '\\cos\\alpha'])}}$`, a: k.times(a).plus(b).over(below), wrong: [k.times(a).minus(b).over(k.times(m).minus(n).n ? k.times(m).minus(n) : 1), k.times(b).plus(a).over(k.times(n).plus(m).n ? k.times(n).plus(m) : 1), k.times(a).plus(b).over(below).times(-1)], note: '分子、分母同除以 $\\cos\\alpha$' };
      }
    }, 60),
    quiz('homogeneous-product', 'sin a cos a', NUMBER, 'number', (d) => {
      const k = fr(d.other(-4, 4), d.int(1, 3));
      return { q: `$\\tan\\alpha=${k}$，求 $\\sin\\alpha\\cos\\alpha$`, a: k.over(k.times(k).plus(1)), wrong: [k.over(k.times(k).plus(1)).times(-1), k, k.times(2).over(k.times(k).plus(1)), k.times(k).over(k.times(k).plus(1))], note: '$\\sin\\alpha\\cos\\alpha=\\frac{\\tan\\alpha}{1+\\tan^2\\alpha}$' };
    }, 45),
    quiz('homogeneous-squares', '正弦、余弦的平方', NUMBER, 'number', (d) => {
      const [k, isSin] = [fr(d.other(-4, 4), d.int(1, 3)), d.is()];
      const below = k.times(k).plus(1);
      return { q: `$\\tan\\alpha=${k}$，求 $\\${isSin ? 'sin' : 'cos'}^2\\alpha$`, a: (isSin ? k.times(k) : fr(1)).over(below), wrong: [(isSin ? fr(1) : k.times(k)).over(below), k.over(below), k.times(k)], note: '$\\sin^2\\alpha=\\frac{\\tan^2\\alpha}{1+\\tan^2\\alpha}$，$\\cos^2\\alpha=\\frac{1}{1+\\tan^2\\alpha}$' };
    }, 45),
    quiz('homogeneous-back', '反求正切', '输入 tan a。', 'number', (d) => {
      for (;;) {
        const [k, a, b, m, n] = [fr(d.other(-4, 4), d.int(1, 2)), d.other(-3, 3), d.other(-3, 3), d.int(1, 3), d.other(-3, 3)];
        const below = k.times(m).plus(n);
        const value = below.n ? k.times(a).plus(b).over(below) : null;
        if (value && a * n !== b * m) return { q: `$\\frac{${sum([a, '\\sin\\alpha'], [b, '\\cos\\alpha'])}}{${sum([m, '\\sin\\alpha'], [n, '\\cos\\alpha'])}}=${value}$，求 $\\tan\\alpha$`, a: k, note: '分子、分母同除以 $\\cos\\alpha$，再解出 $\\tan\\alpha$' };
      }
    }, 75),
  ]),
  group('trig-reductions', '诱导公式', [
    reduction('reduce-negative', '-a', '-', [['sin', `-${s}`], ['cos', `${c}`], ['tan', `-${t}`]], '只有 $\\cos$ 是偶函数'),
    reduction('reduce-pi-minus', 'π - a', '\\pi-', [['sin', `${s}`], ['cos', `-${c}`], ['tan', `-${t}`]], '第二象限：只有 $\\sin$ 为正'),
    reduction('reduce-pi-plus', 'π + a', '\\pi+', [['sin', `-${s}`], ['cos', `-${c}`], ['tan', `${t}`]], '第三象限：只有 $\\tan$ 为正'),
    reduction('reduce-two-pi-minus', '2π - a', '2\\pi-', [['sin', `-${s}`], ['cos', `${c}`], ['tan', `-${t}`]], '第四象限：只有 $\\cos$ 为正'),
    reduction('reduce-half-minus', 'π/2 - a', '\\frac{\\pi}{2}-', [['sin', `${c}`], ['cos', `${s}`]], '$\\frac{\\pi}{2}$ 使 $\\sin$ 与 $\\cos$ 互换'),
    reduction('reduce-half-plus', 'π/2 + a', '\\frac{\\pi}{2}+', [['sin', `${c}`], ['cos', `-${s}`]], '$\\sin$ 与 $\\cos$ 互换，符号看第二象限'),
    reduction('reduce-three-halves', '3π/2 - a', '\\frac{3\\pi}{2}-', [['sin', `-${c}`], ['cos', `-${s}`]], '$\\sin$ 与 $\\cos$ 互换，符号看第三象限'),
    quiz('reduce-given', '用诱导公式求值', NUMBER, 'number', (d) => {
      const [fn, value] = [d.pick(NAMES), fr(d.other(-4, 4), d.int(5, 7))];
      const [turn, quadrant] = d.pick<[string, number]>([['\\pi-\\alpha', 2], ['\\pi+\\alpha', 3], ['2\\pi-\\alpha', 4], ['-\\alpha', 4]]);
      return { q: `$\\${fn}\\alpha=${value}$，求 $\\${fn}(${turn})$`, a: value.times(signOf(fn, quadrant)), note: '把 $\\alpha$ 看成锐角，符号看象限' };
    }, 20),
  ]),
  group('angle-sums', '两角和与差', [
    quiz('sum-special', '15° 与 75° 等的值', VALUE, 'value', (d) => {
      const [fn, angle] = [d.pick(NAMES), d.pick([15, 75, 105, 165])];
      const sinText = angle === 15 || angle === 165 ? '\\frac{\\sqrt{6}-\\sqrt{2}}{4}' : '\\frac{\\sqrt{6}+\\sqrt{2}}{4}';
      const cosText = { 15: '\\frac{\\sqrt{6}+\\sqrt{2}}{4}', 75: '\\frac{\\sqrt{6}-\\sqrt{2}}{4}', 105: '\\frac{\\sqrt{2}-\\sqrt{6}}{4}', 165: '-\\frac{\\sqrt{6}+\\sqrt{2}}{4}' }[angle]!;
      const tanText = { 15: '2-\\sqrt{3}', 75: '2+\\sqrt{3}', 105: '-2-\\sqrt{3}', 165: '-2+\\sqrt{3}' }[angle]!;
      return { q: `$\\${fn} ${angle}^\\circ$`, a: { sin: sinText, cos: cosText, tan: tanText }[fn], wrong: [{ sin: cosText, cos: sinText, tan: tanText }[fn], ...['\\frac{\\sqrt{6}-\\sqrt{2}}{4}', '\\frac{\\sqrt{6}+\\sqrt{2}}{4}', '\\frac{\\sqrt{2}-\\sqrt{6}}{4}', '-\\frac{\\sqrt{6}+\\sqrt{2}}{4}'].filter(() => fn !== 'tan'), '2-\\sqrt{3}', '2+\\sqrt{3}', '-2-\\sqrt{3}', '-2+\\sqrt{3}'], note: '拆角：$75^\\circ=45^\\circ+30^\\circ$，$15^\\circ=45^\\circ-30^\\circ$' };
    }, 60),
    quiz('sin-sum-back', '逆用正弦的和差公式', VALUE, 'value', (d) => {
      const [total, x, isMinus] = [d.pick([30, 45, 60, 90, 120, 135, 150]), d.int(1, 8) * 5 + 1, d.is()];
      const y = isMinus ? x - total : total - x;
      const [a, b] = isMinus ? [total + x, x] : [x, y];
      return { q: `$\\sin ${a}^\\circ\\cos ${b}^\\circ${isMinus ? '-' : '+'}\\cos ${a}^\\circ\\sin ${b}^\\circ$`, a: exact('sin', total)!, note: '$\\sin(\\alpha\\pm\\beta)=\\sin\\alpha\\cos\\beta\\pm\\cos\\alpha\\sin\\beta$' };
    }, 20),
    quiz('cos-sum-back', '逆用余弦的和差公式', VALUE, 'value', (d) => {
      const [total, x, isMinus] = [d.pick([30, 45, 60, 90, 120, 135, 150]), d.int(1, 5) * 5 + 1, d.is()];
      const [a, b] = isMinus ? [total + x, x] : [x, total - x];
      return { q: `$\\cos ${a}^\\circ\\cos ${b}^\\circ${isMinus ? '+' : '-'}\\sin ${a}^\\circ\\sin ${b}^\\circ$`, a: exact('cos', total)!, note: '$\\cos(\\alpha\\pm\\beta)=\\cos\\alpha\\cos\\beta\\mp\\sin\\alpha\\sin\\beta$，符号相反' };
    }, 20),
    quiz('tan-sum', '正切的和差公式', NUMBER, 'number', (d) => {
      for (;;) {
        const [a, b, isMinus] = [fr(d.other(-4, 4), d.int(1, 3)), fr(d.other(-4, 4), d.int(1, 3)), d.is()];
        const below = fr(1).minus(a.times(b).times(isMinus ? -1 : 1));
        if (below.n) return { q: `$\\tan\\alpha=${a}$，$\\tan\\beta=${b}$，求 $\\tan(\\alpha${isMinus ? '-' : '+'}\\beta)$`, a: (isMinus ? a.minus(b) : a.plus(b)).over(below), note: '$\\tan(\\alpha\\pm\\beta)=\\frac{\\tan\\alpha\\pm\\tan\\beta}{1\\mp\\tan\\alpha\\tan\\beta}$' };
      }
    }, 45),
    quiz('sin-sum-given', '正弦的和差公式（45°）', VALUE, 'value', (d) => {
      const [a, isMinus] = [anyAngle(d), d.is()];
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$，${inQuadrant(a.quadrant)}，求 $\\sin\\left(\\alpha${isMinus ? '-' : '+'}\\frac{\\pi}{4}\\right)$`, a: surd(fr(a.s + (isMinus ? -a.c : a.c), 2 * a.r), 2), wrong: [surd(fr(a.s + (isMinus ? a.c : -a.c), 2 * a.r), 2), surd(fr(-a.s - (isMinus ? -a.c : a.c), 2 * a.r), 2), surd(fr(-a.s - (isMinus ? a.c : -a.c), 2 * a.r), 2), fr(a.s + (isMinus ? -a.c : a.c), a.r)], note: '$\\sin(\\alpha\\pm\\beta)=\\sin\\alpha\\cos\\beta\\pm\\cos\\alpha\\sin\\beta$' };
    }, 90),
    quiz('cos-sum-given', '余弦的和差公式（60°）', VALUE, 'value', (d) => {
      const [a, isMinus] = [anyAngle(d), d.is()];
      return { q: `$\\cos\\alpha=${fr(a.c, a.r)}$，${inQuadrant(a.quadrant)}，求 $\\cos\\left(\\alpha${isMinus ? '-' : '+'}\\frac{\\pi}{3}\\right)$`, a: `\\frac{${sum([a.c, ''], [isMinus ? a.s : -a.s, '\\sqrt{3}'])}}{${2 * a.r}}`, wrong: [`\\frac{${sum([a.c, ''], [isMinus ? -a.s : a.s, '\\sqrt{3}'])}}{${2 * a.r}}`, `\\frac{${sum([a.s, ''], [isMinus ? a.c : -a.c, '\\sqrt{3}'])}}{${2 * a.r}}`, `\\frac{${sum([-a.c, ''], [isMinus ? a.s : -a.s, '\\sqrt{3}'])}}{${2 * a.r}}`, `\\frac{${sum([-a.c, ''], [isMinus ? -a.s : a.s, '\\sqrt{3}'])}}{${2 * a.r}}`], note: '$\\cos(\\alpha\\pm\\beta)=\\cos\\alpha\\cos\\beta\\mp\\sin\\alpha\\sin\\beta$' };
    }, 90),
    quiz('one-wave', '辅助角公式', '输入最大值。', 'value', (d) => {
      const [a, b] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${sum([a, '\\sin x'], [b, '\\cos x'])}$`, a: root(a * a + b * b), wrong: [Math.abs(a) + Math.abs(b), Math.max(Math.abs(a), Math.abs(b)), a * a + b * b, root(Math.abs(a * a - b * b))], note: '$a\\sin x+b\\cos x=\\sqrt{a^2+b^2}\\,\\sin(x+\\varphi)$' };
    }, 20),
  ]),
  group('double-angles', '二倍角与半角', [
    quiz('cos-double-from-sin', '由 sin a 求 cos 2a', NUMBER, 'number', (d) => {
      const [n, m] = d.pick([[1, 3], [2, 3], [3, 5], [4, 5], [1, 4], [3, 4], [5, 13], [12, 13], [1, 2], [2, 5]]);
      const value = fr(n * d.sign(), m);
      return { q: `$\\sin\\alpha=${value}$，求 $\\cos2\\alpha$`, a: fr(1).minus(value.times(value).times(2)), wrong: [value.times(value).times(2).minus(1), value.times(2), fr(1).minus(value.times(value)), fr(1).plus(value.times(value).times(2))].filter((wrong) => Math.abs(wrong.value) <= 1), note: '$\\cos2\\alpha=1-2\\sin^2\\alpha$' };
    }),
    quiz('cos-double-from-cos', '由 cos a 求 cos 2a', NUMBER, 'number', (d) => {
      const [n, m] = d.pick([[1, 3], [2, 3], [3, 5], [4, 5], [1, 4], [3, 4], [5, 13], [12, 13], [1, 2], [2, 5]]);
      const value = fr(n * d.sign(), m);
      return { q: `$\\cos\\alpha=${value}$，求 $\\cos2\\alpha$`, a: value.times(value).times(2).minus(1), wrong: [fr(1).minus(value.times(value).times(2)), value.times(2), fr(1).minus(value.times(value)), value.times(value)].filter((wrong) => Math.abs(wrong.value) <= 1), note: '$\\cos2\\alpha=2\\cos^2\\alpha-1$' };
    }),
    quiz('sin-double', '求 sin 2a', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      const isSin = d.is();
      return { q: `$\\${isSin ? 'sin' : 'cos'}\\alpha=${fr(isSin ? a.s : a.c, a.r)}$，${inQuadrant(a.quadrant)}，求 $\\sin2\\alpha$`, a: fr(2 * a.s * a.c, a.r * a.r), wrong: [fr(-2 * a.s * a.c, a.r * a.r), fr(a.s * a.c, a.r * a.r), fr(a.c ** 2 - a.s ** 2, a.r * a.r), fr(-a.s * a.c, a.r * a.r)], note: '$\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$' };
    }, 60),
    quiz('tan-double', '求 tan 2a', NUMBER, 'number', (d) => {
      for (;;) {
        const k = fr(d.other(-5, 5), d.int(1, 4));
        if (Math.abs(k.n) !== k.d) return { q: `$\\tan\\alpha=${k}$，求 $\\tan2\\alpha$`, a: k.times(2).over(fr(1).minus(k.times(k))), wrong: [k.times(2).over(fr(1).plus(k.times(k))), k.times(2), k.times(-2).over(fr(1).minus(k.times(k))), k.over(fr(1).minus(k.times(k)))], note: '$\\tan2\\alpha=\\frac{2\\tan\\alpha}{1-\\tan^2\\alpha}$' };
      }
    }, 45),
    quiz('double-value', '逆用二倍角公式', VALUE, 'value', (d) => {
      const [text, fn, angle] = d.pick<[string, Name, number]>([
        ['2\\sin15^\\circ\\cos15^\\circ', 'sin', 30], ['2\\sin75^\\circ\\cos75^\\circ', 'sin', 150], ['1-2\\sin^2 15^\\circ', 'cos', 30], ['2\\cos^2 15^\\circ-1', 'cos', 30],
        ['\\cos^2 15^\\circ-\\sin^2 15^\\circ', 'cos', 30], ['2\\cos^2 75^\\circ-1', 'cos', 150], ['1-2\\sin^2\\frac{\\pi}{8}', 'cos', 45], ['2\\sin\\frac{\\pi}{8}\\cos\\frac{\\pi}{8}', 'sin', 45],
        ['\\cos^2\\frac{\\pi}{12}-\\sin^2\\frac{\\pi}{12}', 'cos', 30], ['2\\cos^2\\frac{\\pi}{8}-1', 'cos', 45], ['\\cos^2\\frac{3\\pi}{8}-\\sin^2\\frac{3\\pi}{8}', 'cos', 135],
      ]);
      return { q: `$${text}$`, a: exact(fn, angle)!, note: '$\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$，$\\cos2\\alpha=\\cos^2\\alpha-\\sin^2\\alpha=2\\cos^2\\alpha-1=1-2\\sin^2\\alpha$' };
    }, 25),
    ...(['sin', 'cos', 'tan'] as const).map((fn) =>
      quiz(`${fn}-half`, `由 cos a 求 ${fn}(a/2)`, VALUE, 'value', (d) => {
        const a = anyAngle(d);
        // The half of the angle is in the first or the second quadrant.
        const half = a.quadrant <= 2 ? 1 : 2;
        const [top, below] = { sin: [a.r - a.c, 2 * a.r], cos: [a.r + a.c, 2 * a.r], tan: [a.r - a.c, a.r + a.c] }[fn];
        const value = rootOf(fr(top, below));
        return {
          q: `$\\cos\\alpha=${fr(a.c, a.r)}$，$${piTimes(a.quadrant - 1, 2)}<\\alpha<${piTimes(a.quadrant, 2)}$，求 $\\${fn}\\frac{\\alpha}{2}$`,
          a: signOf(fn, half) > 0 ? value : `-${value}`,
          note: { sin: '$\\sin\\frac{\\alpha}{2}=\\pm\\sqrt{\\frac{1-\\cos\\alpha}{2}}$', cos: '$\\cos\\frac{\\alpha}{2}=\\pm\\sqrt{\\frac{1+\\cos\\alpha}{2}}$', tan: '$\\tan\\frac{\\alpha}{2}=\\pm\\sqrt{\\frac{1-\\cos\\alpha}{1+\\cos\\alpha}}$' }[fn],
        };
      }, 75)),
  ]),
  group('trig-graphs', '三角函数的图象', [
    quiz('period-sin', '正弦、余弦的周期', '输入最小正周期（用 pi 表示）。', 'value', (d) => {
      const w = fr(d.other(-6, 6), d.pick([1, 1, 2, 3]));
      return { q: `$y=${term(d.other(-4, 4), `\\${d.pick(['sin', 'cos'])}`)}\\left(${term(w, 'x')}${d.pick(['', '+\\frac{\\pi}{3}', '-\\frac{\\pi}{4}'])}\\right)$`, a: piTimes(2 * w.d, Math.abs(w.n)), wrong: [piTimes(w.d, Math.abs(w.n)), piTimes(2 * Math.abs(w.n), w.d), piTimes(4 * w.d, Math.abs(w.n)), '2\\pi'], note: '$T=\\frac{2\\pi}{|\\omega|}$' };
    }, 16),
    quiz('period-tan', '正切的周期', '输入最小正周期（用 pi 表示）。', 'value', (d) => {
      const w = fr(d.other(-6, 6), d.pick([1, 1, 2, 3]));
      return { q: `$y=\\tan\\left(${term(w, 'x')}${d.pick(['', '+\\frac{\\pi}{3}', '-\\frac{\\pi}{4}'])}\\right)$`, a: piTimes(w.d, Math.abs(w.n)), note: '$T=\\frac{\\pi}{|\\omega|}$' };
    }, 16),
    quiz('period-other', '变形后的周期', '输入最小正周期（用 pi 表示）。', 'value', (d) => {
      const [text, top, below] = d.pick<[string, number, number]>([['|\\sin x|', 1, 1], ['|\\cos x|', 1, 1], ['\\sin^2x', 1, 1], ['\\cos^2x', 1, 1], ['\\sin x\\cos x', 1, 1], ['|\\sin2x|', 1, 2], ['|\\tan x|', 1, 1], ['\\cos|x|', 2, 1], ['\\sin2x\\cos2x', 1, 2], ['\\cos^22x', 1, 2], ['\\sin x+\\cos x', 2, 1]]);
      return { q: `$y=${text}$`, a: piTimes(top, below), note: '平方、乘积和绝对值可能使周期减半' };
    }, 20),
    quiz('omega-from-period', '由周期求 ω', '输入正数 ω。', 'number', (d) => {
      const [w, isTan] = [fr(d.int(1, 6), d.pick([1, 1, 2, 3])), d.is(0.3)];
      return { q: `$y=\\${isTan ? 'tan' : 'sin'}(\\omega x)$ 的最小正周期为 $${piTimes((isTan ? 1 : 2) * w.d, w.n)}$`, a: w, note: '$\\omega=\\frac{2\\pi}{T}$，对 $\\tan$ 则为 $\\frac{\\pi}{T}$' };
    }, 20),
    quiz('trig-maximum', '三角函数的最值', NUMBER, 'number', (d) => {
      const [a, b, isMax] = [d.other(-6, 6), d.int(-6, 6), d.is()];
      return { q: `求 $${term(a, `\\${d.pick(['sin', 'cos'])} ${d.pick(['x', '2x', '3x'])}`)}${b ? signed(b) : ''}$ 的${isMax ? '最大值' : '最小值'}`, a: b + (isMax ? 1 : -1) * Math.abs(a), note: '最大值 $|A|+b$，最小值 $-|A|+b$' };
    }, 16),
    quiz('trig-range', '值域', INTERVAL, 'set', (d) => {
      const [a, b] = [d.other(-6, 6), d.int(-6, 6)];
      return { q: `函数 $y=${term(a, `\\${d.pick(['sin', 'cos'])} x`)}${b ? signed(b) : ''}$ 的值域`, a: interval(b - Math.abs(a), b + Math.abs(a), true, true), wrong: [interval(b - Math.abs(a), b + Math.abs(a), false, false), interval(-Math.abs(a), Math.abs(a), true, true), interval(Math.abs(a) - b - 2 * Math.abs(a), Math.abs(a) - b, true, true), interval(b - 1, b + 1, true, true), interval(b - 2 * Math.abs(a), b + 2 * Math.abs(a), true, true)], note: '$-1\\le\\sin x\\le1$' };
    }, 20),
    quiz('trig-monotone', '区间上的单调性', '输入“增”或“减”（也可输入 u / d）。', 'word', (d) => {
      const [fn, isMinus, quarter] = [d.pick<Name>(['sin', 'cos']), d.is(0.3), d.int(-2, 3)];
      // The slope of sin has the sign of cos, and the slope of cos the one of -sin.
      const place = (((quarter % 4) + 4) % 4) + 1;
      const isUp = (fn === 'sin' ? signOf('cos', place) > 0 : signOf('sin', place) < 0) !== isMinus;
      return { q: `$y=${isMinus ? '-' : ''}\\${fn} x$ 在 $${interval(piTimes(quarter, 2), piTimes(quarter + 1, 2), true, true)}$ 上`, a: isUp ? ['增', '递增', '单调递增', 'up', 'u'] : ['减', '递减', '单调递减', 'down', 'd'], note: '$\\sin$ 在 $\\left[-\\frac{\\pi}{2},\\frac{\\pi}{2}\\right]$ 上递增，$\\cos$ 在 $[0,\\pi]$ 上递减' };
    }, 16),
    quiz('trig-axis', '对称轴', '输入最小的正数 x。', 'value', (d) => {
      const [w, fn] = [d.int(1, 4), d.pick<Name>(['sin', 'cos'])];
      return { q: `求 $y=\\${fn} ${w === 1 ? '' : w}x$ 的对称轴`, a: fn === 'sin' ? piTimes(1, 2 * w) : piTimes(1, w), note: '$\\sin$ 的对称轴为 $x=\\frac{\\pi}{2}+k\\pi$，$\\cos$ 的为 $x=k\\pi$' };
    }, 20),
    quiz('trig-shift', '相位平移', '输入向左平移的距离。', 'value', (d) => {
      const [w, n, m] = [d.int(1, 4), d.int(1, 3), d.pick([3, 4, 6])];
      return { q: `由 $y=\\sin ${w === 1 ? '' : w}x$ 得到 $y=\\sin\\left(${w === 1 ? '' : w}x+${piTimes(n, m)}\\right)$`, a: piTimes(n, m * w), wrong: [piTimes(n, m), piTimes(n * w, m), piTimes(n, 2 * m * w), piTimes(2 * n, m * w)], note: '$\\omega x+\\varphi=\\omega\\left(x+\\frac{\\varphi}{\\omega}\\right)$' };
    }, 25),
    quiz('tan-domain', '正切函数无意义的点', '输入使函数无意义的最小正数 x。', 'value', (d) => {
      const w = d.int(1, 6);
      return { q: `$y=\\tan ${w === 1 ? '' : w}x$`, a: piTimes(1, 2 * w), note: '$\\tan$ 后的角不能为 $\\frac{\\pi}{2}+k\\pi$' };
    }, 16),
  ]),
  group('triangles-trig', '解三角形', [
    quiz('law-of-sines', '正弦定理', '输入 b。', 'value', (d) => {
      const [A, B] = d.shuffled([30, 45, 60]);
      const a = d.int(1, 10);
      const [top, below] = [exact('sin', B)!, exact('sin', A)!];
      const squares: Record<string, number> = { '\\frac{1}{2}': 1, '\\frac{\\sqrt{2}}{2}': 2, '\\frac{\\sqrt{3}}{2}': 3 };
      return { q: `在 $\\triangle ABC$ 中，$A=${A}^\\circ$，$B=${B}^\\circ$，$a=${a}$，求 $b$`, a: surd(fr(a, squares[below]), squares[top] * squares[below]), wrong: [surd(fr(a, squares[top]), squares[top] * squares[below]), a, surd(a, squares[top]), surd(fr(a, 2), squares[top] * squares[below])], note: '$\\frac{a}{\\sin A}=\\frac{b}{\\sin B}$' };
    }, 60),
    quiz('law-of-cosines-side', '余弦定理求边', '输入 c。', 'value', (d) => {
      const [a, b, C] = [d.int(1, 8), d.int(1, 8), d.pick([60, 120])];
      return { q: `在 $\\triangle ABC$ 中，$a=${a}$，$b=${b}$，$C=${C}^\\circ$，求 $c$`, a: root(a * a + b * b - (C === 60 ? 1 : -1) * a * b), wrong: [root(a * a + b * b + (C === 60 ? 1 : -1) * a * b), root(a * a + b * b), root(Math.abs(a * a + b * b - (C === 60 ? 2 : -2) * a * b)), a * a + b * b - (C === 60 ? 1 : -1) * a * b], note: '$c^2=a^2+b^2-2ab\\cos C$' };
    }, 60),
    quiz('law-of-cosines-angle', '余弦定理求角', '输入 cos C。', 'number', (d) => {
      const [a, b] = [d.int(2, 8), d.int(2, 8)];
      const c = d.int(Math.abs(a - b) + 1, a + b - 1);
      return { q: `在 $\\triangle ABC$ 中，$a=${a}$，$b=${b}$，$c=${c}$，求 $\\cos C$`, a: fr(a * a + b * b - c * c, 2 * a * b), wrong: [fr(c * c - a * a - b * b, 2 * a * b), fr(a * a + c * c - b * b, 2 * a * c), fr(b * b + c * c - a * a, 2 * b * c), fr(a * a + b * b - c * c, 4 * a * b)], note: '$\\cos C=\\frac{a^2+b^2-c^2}{2ab}$' };
    }, 60),
    quiz('triangle-area', '由两边及夹角求面积', '输入三角形的面积。', 'value', (d) => {
      const [a, b, C] = [d.int(1, 10), d.int(1, 10), d.pick([30, 45, 60, 90, 120, 135, 150])];
      const square = { 30: 1, 150: 1, 45: 2, 135: 2, 60: 3, 120: 3, 90: 4 }[C]!;
      return { q: `$a=${a}$，$b=${b}$，$C=${C}^\\circ$`, a: surd(fr(a * b, 4), square), wrong: [surd(fr(a * b, 2), square), surd(fr(a * b, 4), 4 - square), surd(fr(a * b, 8), square), a * b], note: '$S=\\frac{1}{2}ab\\sin C$' };
    }),
  ]),
]);

/** The product of two of the exact values of the first quadrant. */
function productOf(a: string, b: string) {
  const parts = (text: string): [number, number, number] => {
    const inner = /sqrt\{(\d)\}/.exec(text);
    const below = /\}\{(\d)\}$/.exec(text);
    return [inner || text === '1' || text.includes('frac{1}') ? 1 : 0, inner ? Number(inner[1]) : 1, below ? Number(below[1]) : 1];
  };
  const [[k, m, p], [l, n, q]] = [parts(a), parts(b)];
  return surd(fr(k * l, p * q), m * n);
}
