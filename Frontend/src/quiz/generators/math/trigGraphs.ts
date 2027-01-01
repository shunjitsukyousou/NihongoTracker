import { figureMark } from '../../figures';
import { group, INTERVAL, NUMBER, quiz } from '../quiz';
import { closed, fr, open, signed, term, type Dice, type Real } from '../tools';
import { ALL_K, HALF_ONLY, inner, radians, repeated, timesSine } from './trigEquations';
import type { Name } from './trigonometry';

const rise = '$\\sin$ 在 $\\left[-\\frac{\\pi}{2}+2k\\pi,\\frac{\\pi}{2}+2k\\pi\\right]$ 上递增，在 $\\left[\\frac{\\pi}{2}+2k\\pi,\\frac{3\\pi}{2}+2k\\pi\\right]$ 上递减';
const fall = '$\\cos$ 在 $[2k\\pi,\\pi+2k\\pi]$ 上递减，在 $[-\\pi+2k\\pi,2k\\pi]$ 上递增';

/** The interval where sin or cos goes up or down. */
const slope = (name: string, title: string, fn: 'sin' | 'cos', isUp: boolean) =>
  quiz(name, title, `输入${isUp ? '增' : '减'}区间，用 k 表示整数，例如 [kpi, pi/2+kpi]。`, 'periodic', (d) => {
    const [w, shift, isMinus] = [d.int(1, 3), d.pick([0, ...HALF_ONLY]), d.is(0.25)];
    const isRising = isUp !== isMinus;
    const start = (fn === 'sin' ? -90 : -180) + (isRising ? 0 : 180);
    const ends = [repeated(fr(start - shift, w), fr(360, w)), repeated(fr(start + 180 - shift, w), fr(360, w))] as const;
    return { q: `$y=${isMinus ? '-' : ''}\\${fn}${inner(w, shift)}$`, a: [closed(...ends), open(...ends)], note: `${fn === 'sin' ? rise : fall}${isMinus ? '。前面的负号使增减互换' : ''}` };
  }, 80);

/** A formula without a factor of 1: 2\sin\left(2x+\frac{\pi}{3}\right). */
const waveText = (size: Real, name: string, w: Real, shift: number) => `${term(size, `\\${name}${inner(w, shift)}`)}`;

export const graphProperties = group('trig-graph-properties', '一般正弦型函数的性质', [
  slope('sin-rise-intervals', '正弦型的增区间', 'sin', true),
  slope('sin-fall-intervals', '正弦型的减区间', 'sin', false),
  slope('cos-rise-intervals', '余弦型的增区间', 'cos', true),
  slope('cos-fall-intervals', '余弦型的减区间', 'cos', false),
  quiz('tan-rise-intervals', '正切型的增区间', '输入增区间，用 k 表示整数，例如 [kpi, pi/2+kpi]。', 'periodic', (d) => {
    const [w, shift] = [d.int(1, 3), d.pick([0, ...HALF_ONLY])];
    return { q: `$y=\\tan${inner(w, shift)}$`, a: open(repeated(fr(-90 - shift, w), fr(180, w)), repeated(fr(90 - shift, w), fr(180, w))), note: '$\\tan$ 在 $\\left(-\\frac{\\pi}{2}+k\\pi,\\frac{\\pi}{2}+k\\pi\\right)$ 上递增，开区间' };
  }, 60),
  quiz('trig-axes-all', '所有对称轴', ALL_K, 'periodic', (d) => {
    const [fn, w, shift] = [d.pick<Name>(['sin', 'cos']), d.int(1, 3), d.pick(HALF_ONLY)];
    return { q: `求 $y=\\${fn}${inner(w, shift)}$ 的对称轴`, a: repeated(fr((fn === 'sin' ? 90 : 0) - shift, w), fr(180, w)), note: '在对称轴处取最大值或最小值：$\\sin$ 内为 $\\frac{\\pi}{2}+k\\pi$，$\\cos$ 内为 $k\\pi$' };
  }, 60),
  quiz('trig-centers-all', '对称中心的横坐标', ALL_K, 'periodic', (d) => {
    const [fn, w, shift] = [d.pick<Name>(['sin', 'cos', 'tan']), d.int(1, 3), d.pick(HALF_ONLY)];
    return { q: `求 $y=\\${fn}${inner(w, shift)}$ 的对称中心的横坐标`, a: repeated(fr((fn === 'cos' ? 90 : 0) - shift, w), fr(fn === 'tan' ? 90 : 180, w)), note: '$\\sin$ 内为 $k\\pi$，$\\cos$ 内为 $\\frac{\\pi}{2}+k\\pi$，$\\tan$ 内为 $\\frac{k\\pi}{2}$' };
  }, 60),
  quiz('tan-undefined-all', '正切型无意义的 x', ALL_K, 'periodic', (d) => {
    const [w, shift] = [d.int(1, 4), d.pick(HALF_ONLY)];
    return { q: `$y=\\tan${inner(w, shift)}$ 在哪些 $x$ 处无意义？`, a: repeated(fr(90 - shift, w), fr(180, w)), note: '$\\tan$ 内不能为 $\\frac{\\pi}{2}+k\\pi$' };
  }, 50),
  quiz('trig-range-part', '闭区间上的值域', INTERVAL, 'set', (d) => {
    const [size, w, shift] = [d.other(-3, 4), d.pick([1, 2]), d.pick(HALF_ONLY)];
    // Both ends of the inner angle have an exact value.
    const whole = d.pick([90, 120, 150, 180].filter((angle) => [30, 45].some((part) => (angle + shift) % part === 0)));
    const [end, from, to] = [whole / w, shift, whole + shift];
    const inside = [-90, 90, 270].filter((angle) => angle > from && angle < to);
    const angles = [from, to, ...inside].sort((a, b) => size * (Math.sin((a * Math.PI) / 180) - Math.sin((b * Math.PI) / 180)));
    return { q: `求 $y=${waveText(size, 'sin', w, shift)}$ 在 $${closed('0', radians(end))}$ 上的值域`, a: closed(timesSine(size, angles[0]), timesSine(size, angles[angles.length - 1])), note: `括号内从 $${radians(from)}$ 到 $${radians(to)}$，看中间有没有最高点或最低点` };
  }, 90),
  quiz('omega-from-axes', '由对称轴或零点的距离求 ω', '输入正数 ω。', 'number', (d) => {
    const w = fr(d.int(1, 6), d.pick([1, 1, 2, 3]));
    const [text, part] = d.pick<[string, number]>([['相邻两条对称轴之间的距离', 180], ['相邻两个零点之间的距离', 180], ['相邻的对称轴与对称中心之间的距离', 90], ['相邻两个最高点之间的距离', 360]]);
    return { q: `$y=\\sin(\\omega x+\\varphi)$ 的图象上，${text}为 $${radians(fr(part).over(w))}$，求 $\\omega$`, a: w, note: `这个距离是${{ 90: '四分之一个', 180: '半个', 360: '一个' }[part]}周期` };
  }, 40),
  quiz('phase-for-parity', '由奇偶性求 φ', '输入 φ，其中 0≤φ<pi。', 'value', (d) => {
    const [fn, w, isOdd, more] = [d.pick<Name>(['sin', 'cos']), d.int(1, 5), d.is(), d.pick(HALF_ONLY)];
    const needed = (fn === 'sin') === isOdd ? 0 : 90;
    const value = (((needed - more) % 180) + 180) % 180;
    return { q: `$y=\\${fn}\\left(${w === 1 ? '' : w}x${more < 0 ? '-' : '+'}${radians(Math.abs(more))}+\\varphi\\right)$ 是${isOdd ? '奇' : '偶'}函数，求 $\\varphi$`, a: radians(value), note: '$\\sin(\\omega x+\\theta)$ 为奇函数时 $\\theta=k\\pi$，为偶函数时 $\\theta=\\frac{\\pi}{2}+k\\pi$；$\\cos$ 相反' };
  }, 60),
  quiz('trig-compare', '比较大小', '输入 > 或 <。', 'word', (d) => {
    for (;;) {
      const [fn, a, b, isWhole] = [d.pick<Name>(['sin', 'cos', 'tan']), d.int(5, 350), d.int(5, 350), d.is(0.3)];
      const [x, y] = isWhole ? [d.int(1, 6), d.int(1, 6)] : [a, b];
      const size = isWhole ? 1 : Math.PI / 180;
      const [left, right] = [x, y].map((angle) => Math[fn](angle * size));
      if (Math.abs(left - right) < 0.03 || (!isWhole && (x % 90 === 0 || y % 90 === 0))) continue;
      const mark = isWhole ? '' : '^\\circ';
      return { q: `$\\${fn} ${x}${mark}\\;\\square\\;\\${fn} ${y}${mark}$`, a: left > right ? ['>', '大于'] : ['<', '小于'], note: '先看符号，再化到同一个单调区间内' };
    }
  }, 35),
]);

const FORMULA = '输入函数，例如 y=sin(2x+pi/3)。';
const way = (shift: number) => (shift > 0 ? '左' : '右');

export const graphMoves = group('trig-graph-moves', '图象的变换', [
  quiz('trig-shift-result', '平移后的函数', FORMULA, 'value', (d) => {
    const [fn, w, shift] = [d.pick(['sin', 'cos']), d.int(2, 4), d.pick([...HALF_ONLY, 90, -90])];
    return { q: `把 $y=\\${fn} ${w}x$ 的图象向${way(shift)}平移 $${radians(Math.abs(shift))}$ 个单位，求所得函数`, a: `y=\\${fn}\\left(${w}x${shift < 0 ? '-' : '+'}${radians(Math.abs(shift * w))}\\right)`, note: `用 $x${shift < 0 ? '-' : '+'}${radians(Math.abs(shift))}$ 代替 $x$，$\\omega$ 也要乘进去` };
  }, 45),
  quiz('trig-stretch-result', '伸缩后的函数', FORMULA, 'value', (d) => {
    const [fn, w, shift, k, isLonger] = [d.pick(['sin', 'cos']), d.int(1, 4), d.pick(HALF_ONLY), d.pick([2, 3]), d.is()];
    return { q: `把 $y=\\${fn}${inner(w, shift)}$ 图象上各点的横坐标变为原来的 $${isLonger ? k : fr(1, k)}$ 倍，纵坐标不变，求所得函数`, a: `y=\\${fn}${inner(isLonger ? fr(w, k) : w * k, shift)}`, note: `横坐标变为 $m$ 倍时，用 $\\frac{x}{m}$ 代替 $x$，$\\varphi$ 不变` };
  }, 45),
  quiz('trig-stretch-y', '纵坐标的伸缩与平移', FORMULA, 'value', (d) => {
    const [fn, w, k, up] = [d.pick(['sin', 'cos']), d.int(1, 4), d.int(2, 6), d.other(-5, 5)];
    return { q: `把 $y=\\${fn}${inner(w)}$ 图象上各点的纵坐标变为原来的 ${k} 倍，再向${up > 0 ? '上' : '下'}平移 ${Math.abs(up)} 个单位，求所得函数`, a: `y=${k}\\${fn}${inner(w)}${signed(up)}`, note: '纵坐标的倍数是 $A$，上下平移是 $b$' };
  }, 35),
  quiz('shift-then-stretch', '先平移后伸缩', FORMULA, 'value', (d) => {
    const [fn, shift, k] = [d.pick(['sin', 'cos']), d.pick(HALF_ONLY), d.int(2, 4)];
    return { q: `把 $y=\\${fn} x$ 的图象向${way(shift)}平移 $${radians(Math.abs(shift))}$ 个单位，再把横坐标变为原来的 $${fr(1, k)}$ 倍，求所得函数`, a: `y=\\${fn}${inner(k, shift)}`, note: `① $\\${fn}${inner(1, shift)}$；② 只把 $x$ 换为 $${k}x$` };
  }, 50),
  quiz('stretch-then-shift', '先伸缩后平移', FORMULA, 'value', (d) => {
    const [fn, shift, k] = [d.pick(['sin', 'cos']), d.pick(HALF_ONLY), d.int(2, 4)];
    return { q: `把 $y=\\${fn} x$ 图象上各点的横坐标变为原来的 $${fr(1, k)}$ 倍，再向${way(shift)}平移 $${radians(Math.abs(shift))}$ 个单位，求所得函数`, a: `y=\\${fn}\\left(${k}x${shift < 0 ? '-' : '+'}${radians(Math.abs(shift * k))}\\right)`, note: `① $\\${fn} ${k}x$；② 把 $x$ 换为 $x${shift < 0 ? '-' : '+'}${radians(Math.abs(shift))}$，要乘以 ${k}` };
  }, 50),
  quiz('shift-between', '两个图象之间的平移', '输入平移的距离，向左为正，向右为负。取绝对值最小的一个。', 'value', (d) => {
    for (;;) {
      const [fn, w, from, to] = [d.pick(['sin', 'cos']), d.int(1, 4), d.pick(HALF_ONLY), d.pick(HALF_ONLY)];
      if (from === to) continue;
      return { q: `由 $y=\\${fn}${inner(w, from)}$ 的图象得到 $y=\\${fn}${inner(w, to)}$ 的图象`, a: radians(fr(to - from, w)), note: '两个括号内的差除以 $\\omega$' };
    }
  }, 60),
]);

/** A graph with the x of two or three of its special places. They are in quarters of a wave from the start. */
function graph(d: Dice, isPlain = false) {
  for (;;) {
    const [size, w, shift, b] = [d.int(1, 5), d.pick([fr(1), fr(2), fr(2), fr(3), fr(1, 2)]), d.pick(HALF_ONLY), isPlain ? 0 : d.int(-3, 3)];
    if (Math.abs(b) >= size) continue;
    const first = d.pick([1, 2, 3]);
    const quarters = first === 2 ? [2, 3] : d.pick([[first, first + 1], [first, first + 2]]);
    const places = quarters.map((quarter) => fr(quarter * 90 - shift).over(w));
    const marks = quarters.map((quarter, place) => `${quarter}:${flat(places[place])}`);
    const [low, high] = quarters;
    const kinds = ['', '最高点', '下降时过中线的点', '最低点', '上升时过中线的点', '最高点'];
    return { size, w, shift, b, places, quarters: high - low, first, kind: kinds[first], figure: figureMark('sine', b + size, b - size, shift, ...marks) };
  }
}
/** A multiple of pi without LaTeX, for a picture. */
function flat(angle: Real) {
  const [top, below] = [fr(1, 180).times(angle).n, fr(1, 180).times(angle).d];
  return `${top === 1 ? '' : top}π${below === 1 ? '' : `/${below}`}`;
}

const LIMITS = '其中 $A>0$，$\\omega>0$，$|\\varphi|<\\frac{\\pi}{2}$';

export const graphReading = group('trig-graph-reading', '由图象求函数', [
  quiz('graph-amplitude', '求振幅 A', NUMBER, 'number', (d) => {
    const { figure, size, b } = graph(d);
    return { q: `${figure}函数 $y=A\\sin(\\omega x+\\varphi)+b$ 的图象如图，$A>0$，求 $A$`, a: size, note: `最大值减最小值，再除以 2：$\\frac{${b + size}${signed(size - b)}}{2}$` };
  }, 25),
  quiz('graph-midline', '求 b', NUMBER, 'number', (d) => {
    const { figure, size, b } = graph(d);
    return { q: `${figure}函数 $y=A\\sin(\\omega x+\\varphi)+b$ 的图象如图，求 $b$`, a: b, note: `最大值加最小值，再除以 2：$\\frac{${b + size}${signed(b - size)}}{2}$` };
  }, 25),
  quiz('graph-period', '求周期', '输入最小正周期（用 pi 表示）。', 'value', (d) => {
    const { figure, w, places, quarters } = graph(d);
    return { q: `${figure}函数 $y=A\\sin(\\omega x+\\varphi)+b$ 的图象如图，求最小正周期`, a: radians(fr(360).over(w)), note: `图中标出的两点相距 $${radians(places[1].minus(places[0]))}$，是${quarters === 1 ? '四分之一个' : '半个'}周期` };
  }, 40),
  quiz('graph-omega', '求 ω', '输入正数 ω。', 'number', (d) => {
    const { figure, w, places, quarters } = graph(d);
    return { q: `${figure}函数 $y=A\\sin(\\omega x+\\varphi)+b$ 的图象如图，$\\omega>0$，求 $\\omega$`, a: w, note: `① ${quarters === 1 ? '四分之一个' : '半个'}周期为 $${radians(places[1].minus(places[0]))}$；② $\\omega=\\frac{2\\pi}{T}$` };
  }, 50),
  quiz('graph-phase', '求 φ', '输入 φ。', 'value', (d) => {
    const { figure, w, shift, places, first, kind } = graph(d);
    return { q: `${figure}函数 $y=A\\sin(${w.n === 1 && w.d === 1 ? '' : w}x+\\varphi)+b$ 的图象如图，$A>0$，$|\\varphi|<\\frac{\\pi}{2}$，求 $\\varphi$`, a: radians(shift), note: `$x=${radians(places[0])}$ 是${kind}，此时括号内为 $${radians(first * 90)}$` };
  }, 60),
  quiz('graph-formula', '求整个函数', FORMULA, 'value', (d) => {
    const { figure, size, w, shift, places, quarters, first, kind } = graph(d, true);
    return { q: `${figure}函数 $y=A\\sin(\\omega x+\\varphi)$ 的图象如图，${LIMITS}，求这个函数`, a: `y=${waveText(size, 'sin', w, shift)}`, note: `① $A=${size}$；② ${quarters === 1 ? '四分之一个' : '半个'}周期为 $${radians(places[1].minus(places[0]))}$，$\\omega=${w}$；③ $x=${radians(places[0])}$ 是${kind}，括号内为 $${radians(first * 90)}$` };
  }, 110),
]);
