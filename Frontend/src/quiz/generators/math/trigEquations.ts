import { facts, group, INTERVAL, quiz, VALUE } from '../quiz';
import { closed, fr, interval, open, piTimes, sum, sumOfRoots, surd, term, type Dice, type Fraction, type Real } from '../tools';
import { ALL, anyAngle, exact, inQuadrant, NAMES, type Name } from './trigonometry';

export const ONE_TURN = '输入 0≤x<2pi 内的所有解。';
export const ALL_K = '输入所有解，用 k 表示整数，例如 pi/6+2kpi。';
export const INTERVALS_K = '输入区间，用 k 表示整数，例如 [kpi, pi/2+kpi]。';

/** Degrees as a multiple of pi. The degrees can be a fraction, such as 30/4. */
export const radians = (angle: Real) => {
  const { n, d } = fr(1, 180).times(angle);
  return piTimes(n, d);
};

/** An angle that comes back after `period` degrees: \frac{\pi}{6}+2k\pi. */
export function repeated(angle: Real, period: Real) {
  const { n, d } = fr(1, 180).times(period);
  const turn = `${n === 1 ? '' : n}k\\pi`;
  const [start, more] = [radians(angle), d === 1 ? turn : `\\frac{${turn}}{${d}}`];
  return start === '0' ? more : `${start}+${more}`;
}

/** 4 times the square of the sine and its sign, so the value is sign * sqrt(square) / 2. */
export function sineParts(angle: number): [sign: number, square: number] {
  const value = Math.sin((angle * Math.PI) / 180);
  return [Math.abs(value) < 1e-9 ? 0 : Math.sign(value), Math.round(4 * value * value)];
}

/** A factor times the sine of a multiple of 30 or 45 degrees. */
export const timesSine = (factor: Real, angle: number) => {
  const [sign, square] = sineParts(angle);
  return surd(fr(sign, 2).times(factor), square);
};

const QUARTER = ALL.filter((angle) => angle % 90);
export const HALF_ONLY = [30, 45, 60, -30, -45, -60];
const turned = (angle: number) => ((angle % 360) + 360) % 360;

/** The angles from 0 to 360 degrees with this value. */
const anglesOf = (name: Name, value: string) => ALL.filter((angle) => exact(name, angle) === value);
const list = (angles: Real[]) => angles.map(radians).join(',\\,');
const inOrder = (angles: Fraction[]) => angles.sort((a, b) => a.value - b.value);

/** All x from 0 to 360 degrees with wx + shift at one of the angles. */
function solutions(angles: number[], w: number, shift: number, period = 360) {
  const found: Fraction[] = [];
  for (const angle of angles) {
    for (let turn = -3; turn <= 3 * w + 3; turn += 1) {
      const x = fr(angle - shift + turn * period, w);
      if (x.value >= 0 && x.value < 360 && !found.some(({ value }) => value === x.value)) found.push(x);
    }
  }
  return inOrder(found);
}

export const inner = (w: Real, shift = 0) => {
  const x = term(w, 'x');
  const phase = shift ? `${shift < 0 ? '-' : '+'}${radians(Math.abs(shift))}` : '';
  return phase || x.startsWith('\\frac') ? `\\left(${x}${phase}\\right)` : ` ${x}`;
};

const RULES: Record<Name, string> = {
  sin: '$\\sin x=\\sin\\alpha$ 时，$x=\\alpha+2k\\pi$ 或 $x=\\pi-\\alpha+2k\\pi$',
  cos: '$\\cos x=\\cos\\alpha$ 时，$x=\\pm\\alpha+2k\\pi$',
  tan: '$\\tan x=\\tan\\alpha$ 时，$x=\\alpha+k\\pi$',
};
const CHINESE: Record<Name, string> = { sin: '正弦', cos: '余弦', tan: '正切' };

/** The general solution for sin, cos, or tan of an angle. */
const general = (name: Name, angles: number[]) =>
  name === 'tan' ? repeated(Math.min(...angles.map((angle) => angle % 180)), 180) : angles.map((angle) => repeated(angle, 360)).join(',\\,');

/** The values of a quadratic equation in sin x or cos x, as the factors of (p t - q). */
const ROOTS: [p: number, q: number, value: string][] = [[2, 1, '\\frac{1}{2}'], [2, -1, '-\\frac{1}{2}'], [1, 1, '1'], [1, -1, '-1'], [1, 0, '0'], [1, 2, ''], [1, -2, ''], [1, 3, ''], [1, -3, '']];

/** Two factors, and at least one of them with solutions. */
function factors(d: Dice) {
  const first = d.pick(ROOTS.slice(0, 5));
  const second = d.pick(ROOTS.filter((other) => other[1] / other[0] !== first[1] / first[0]));
  const [[p, q, a], [m, n, b]] = [first, second];
  return { squared: p * m, single: -(p * n + q * m), alone: q * n, values: [a, b].filter(Boolean), roots: [fr(q, p), fr(n, m)] };
}

export const trigEquations = group('trig-equations', '三角方程', [
  ...NAMES.map((name) =>
    quiz(`${name}-equation`, `${CHINESE[name]}方程（一个周期内）`, ONE_TURN, 'list', (d) => {
      const value = d.pick(ALL.map((angle) => exact(name, angle)).filter((text) => text !== null));
      return { q: `$\\${name} x=${value}$`, a: list(anglesOf(name, value)), note: RULES[name] };
    }, 40)),
  ...NAMES.map((name) =>
    quiz(`${name}-equation-all`, `${CHINESE[name]}方程的通解`, ALL_K, 'periodic', (d) => {
      const value = d.pick(ALL.map((angle) => exact(name, angle)).filter((text) => text !== null));
      return { q: `$\\${name} x=${value}$`, a: general(name, anglesOf(name, value)), note: RULES[name] };
    }, 45)),
  quiz('trig-equation-linear', '先移项再求解', ONE_TURN, 'list', (d) => {
    const [name, angle] = [d.pick<Name>(['sin', 'cos']), d.pick(QUARTER)];
    const [sign, square] = sineParts(name === 'sin' ? angle : angle + 90);
    const [k, text] = square === 1 ? [d.int(1, 3), '1'] : [1, `\\sqrt{${square}}`];
    const right = square === 1 ? `${k}` : text;
    return { q: `$${2 * k}\\${name} x${sign > 0 ? '-' : '+'}${right}=0$`, a: list(anglesOf(name, exact(name, angle)!)), note: `$\\${name} x=${exact(name, angle)}$。${RULES[name]}` };
  }, 50),
  quiz('trig-equation-multiple', '倍角的方程', ONE_TURN, 'list', (d) => {
    const [name, angle, w] = [d.pick(NAMES), d.pick(ALL), d.pick([2, 2, 3])];
    const value = exact(name, angle) ?? '1';
    return { q: `$\\${name}${inner(w)}=${value}$`, a: list(solutions(anglesOf(name, value), w, 0)), note: `$0\\le ${w}x<${2 * w}\\pi$，先求 $${w}x$ 的所有值，再除以 ${w}` };
  }, 80),
  quiz('trig-equation-shift', '含相位的方程', ONE_TURN, 'list', (d) => {
    const [name, angle, shift] = [d.pick<Name>(['sin', 'cos']), d.pick(ALL), d.pick(HALF_ONLY)];
    const value = exact(name, angle)!;
    return { q: `$\\${name}${inner(1, shift)}=${value}$`, a: list(solutions(anglesOf(name, value), 1, shift)), note: `把 $x${shift < 0 ? '-' : '+'}${radians(Math.abs(shift))}$ 看成一个角，先求它的范围` };
  }, 70),
  quiz('trig-equation-inner-all', '一般角的通解', ALL_K, 'periodic', (d) => {
    const [name, angle, w, shift] = [d.pick(NAMES), d.pick(ALL), d.int(1, 3), d.pick(HALF_ONLY)];
    const value = exact(name, angle) ?? '1';
    const period = name === 'tan' ? 180 : 360;
    const angles = name === 'tan' ? [Math.min(...anglesOf(name, value))] : anglesOf(name, value);
    return { q: `$\\${name}${inner(w, shift)}=${value}$`, a: angles.map((each) => repeated(fr(each - shift, w), fr(period, w))).join(',\\,'), note: `${RULES[name]}。周期也要除以 $\\omega$` };
  }, 80),
  ...(['sin', 'cos'] as const).map((name) =>
    quiz(`${name}-quadratic-equation`, `关于${CHINESE[name]}的二次方程`, ONE_TURN, 'list', (d) => {
      const { squared, single, alone, values, roots } = factors(d);
      const angles = values.flatMap((value) => anglesOf(name, value)).sort((a, b) => a - b);
      return { q: `$${sum([squared, `\\${name}^2x`], [single, `\\${name} x`], [alone, ''])}=0$`, a: list(angles), note: `设 $t=\\${name} x$，得 $t=${roots[0]}$ 或 $t=${roots[1]}$，且 $-1\\le t\\le1$` };
    }, 90)),
  quiz('trig-equation-mixed', '先化为同一个函数', ONE_TURN, 'list', (d) => {
    const { squared, single, alone, values } = factors(d);
    const [name, other] = d.is() ? (['sin', 'cos'] as const) : (['cos', 'sin'] as const);
    const angles = values.flatMap((value) => anglesOf(name, value)).sort((a, b) => a - b);
    return { q: `$${sum([squared, `\\${other}^2x`], [-single, `\\${name} x`], [-alone - squared, ''])}=0$`, a: list(angles), note: `用 $\\${other}^2x=1-\\${name}^2x$，得 $${sum([squared, `\\${name}^2x`], [single, `\\${name} x`], [alone, ''])}=0$` };
  }, 110),
  quiz('trig-equation-product', '提取公因式', ONE_TURN, 'list', (d) => {
    const [f, g, angle] = [d.pick<Name>(['sin', 'cos']), d.pick<Name>(['sin', 'cos']), d.pick(QUARTER)];
    const [sign, square] = sineParts(g === 'sin' ? angle : angle + 90);
    const angles = [...new Set([...anglesOf(f, '0'), ...anglesOf(g, exact(g, angle)!)])].sort((a, b) => a - b);
    const double = f === g ? `2\\${f}^2x` : '2\\sin x\\cos x';
    return { q: `$${double}${sign > 0 ? '-' : '+'}${square === 1 ? '' : `\\sqrt{${square}}`}\\${f} x=0$`, a: list(angles), note: `提取 $\\${f} x$：$\\${f} x=0$ 或 $\\${g} x=${exact(g, angle)}$。不能两边同除以 $\\${f} x$` };
  }, 90),
  quiz('trig-equation-double', '含二倍角的方程', ONE_TURN, 'list', (d) => {
    const [text, angles, note] = d.pick<[string, number[], string]>([
      ['\\sin2x=\\sin x', [0, 60, 180, 300], '$\\sin x(2\\cos x-1)=0$'], ['\\sin2x=\\cos x', [30, 90, 150, 270], '$\\cos x(2\\sin x-1)=0$'],
      ['\\sin2x+\\sin x=0', [0, 120, 180, 240], '$\\sin x(2\\cos x+1)=0$'], ['\\sin2x+\\cos x=0', [90, 210, 270, 330], '$\\cos x(2\\sin x+1)=0$'],
      ['\\cos2x=\\cos x', [0, 120, 240], '$2\\cos^2x-\\cos x-1=0$'], ['\\cos2x+\\cos x=0', [60, 180, 300], '$2\\cos^2x+\\cos x-1=0$'],
      ['\\cos2x=\\sin x', [30, 150, 270], '$2\\sin^2x+\\sin x-1=0$'], ['\\cos2x+\\sin x=0', [90, 210, 330], '$2\\sin^2x-\\sin x-1=0$'],
      ['\\sin2x=\\sqrt{2}\\sin x', [0, 45, 180, 315], '$\\sin x(2\\cos x-\\sqrt{2})=0$'], ['\\sin2x=\\sqrt{3}\\cos x', [60, 90, 120, 270], '$\\cos x(2\\sin x-\\sqrt{3})=0$'],
      ['\\cos2x=3\\sin x-1', [30, 150], '$2\\sin^2x+3\\sin x-2=0$'], ['\\cos2x=3\\cos x-2', [0, 60, 300], '$2\\cos^2x-3\\cos x+1=0$'],
    ]);
    return { q: `$${text}$`, a: list(angles), note };
  }, 100),
  quiz('trig-equation-ratio', 'a sin x = b cos x', ONE_TURN, 'list', (d) => {
    const [angle, k] = [d.pick([30, 45, 60, 120, 135, 150]), d.int(1, 5)];
    const minus = angle > 90 ? '-' : '';
    const [left, right] = { 45: [k, k], 60: [k, `${k === 1 ? '' : k}\\sqrt{3}`], 30: [`${k === 1 ? '' : k}\\sqrt{3}`, k] }[angle > 90 ? 180 - angle : angle]!;
    const write = (factor: number | string) => (factor === 1 ? '' : factor);
    return { q: `$${write(left)}\\sin x=${minus}${write(right)}\\cos x$`, a: list([angle, angle + 180]), note: `两边除以 $\\cos x$：$\\tan x=${exact('tan', angle)}$` };
  }, 50),
  quiz('trig-equation-wave', '用辅助角公式解方程', ONE_TURN, 'list', (d) => {
    const { text, size, square, phase } = waveOf(d);
    const target = d.pick(square === 1 ? [30, 90, 150, 0, 210, 60, 240] : [45, 90, 0, 225]);
    const angles = solutions(anglesOf('sin', exact('sin', target)!), 1, phase);
    return { q: `$${text}=${timesSineOfWave(size, square, target)}$`, a: list(angles), note: `左边 $=${surd(size, square)}\\sin${inner(1, phase)}$` };
  }, 110),
  quiz('trig-solution-count', '解的个数', '输入解的个数。', 'number', (d) => {
    const [name, w, top] = [d.pick<Name>(['sin', 'cos']), d.int(1, 4), d.pick([1, 2])];
    const value = d.pick(['0', '\\frac{1}{3}', '-\\frac{1}{4}', '1', '-1', '\\frac{2}{3}', '\\frac{3}{2}']);
    // The open interval has w waves for each 2 pi.
    const waves = (w * top) / 2;
    const special: Record<string, number> = { '\\frac{3}{2}': 0, 0: 2 * waves - (name === 'sin' ? 1 : 0) };
    const count = special[value] ?? countOn(name, value, w, top * Math.PI);
    return { q: `方程 $\\${name}${inner(w)}=${value}$ 在 $${open('0', piTimes(top))}$ 内有几个解？`, a: count, note: `在这个区间内，图象有 $${fr(w * top, 2)}$ 个周期。画图，数与直线的交点` };
  }, 60),
]);

/** Counts the places where the curve crosses or touches the line. */
function countOn(name: Name, value: string, w: number, end: number) {
  const [, minus, top, below] = /^(-?)(?:\\frac\{(\d)\}\{(\d)\}|1)$/.exec(value)!;
  const wanted = (minus ? -1 : 1) * (top ? Number(top) / Number(below) : 1);
  const first = name === 'sin' ? [Math.asin(wanted), Math.PI - Math.asin(wanted)] : [Math.acos(wanted), -Math.acos(wanted)];
  const places = new Set<string>();
  for (const angle of first) {
    for (let turn = -2; turn <= 6; turn += 1) {
      const x = (angle + 2 * Math.PI * turn) / w;
      if (x > 1e-9 && x < end - 1e-9) places.add(x.toFixed(6));
    }
  }
  return places.size;
}

/** A sum of sine and cosine that is one wave: size * sqrt(square) * sin(x + phase). */
export function waveOf(d: Dice, w = 1, phases = [30, 45, 60, -30, -45, -60, 120, 135, 150]) {
  const [phase, size] = [d.pick(phases), d.int(1, 3)];
  const near = Math.abs(phase) > 90 ? 180 - Math.abs(phase) : Math.abs(phase);
  const x = w === 1 ? ' x' : `${w}x`;
  const part = (isRoot: boolean, sign: number, name: Name): [number, string] => [sign * size, `${isRoot ? '\\sqrt{3}' : ''}\\${name}${x}`];
  const [a, b] = [part(near === 30, Math.abs(phase) > 90 ? -1 : 1, 'sin'), part(near === 60, Math.sign(phase), 'cos')];
  return { text: sum(a, b), size: near === 45 ? size : 2 * size, square: near === 45 ? 2 : 1, phase };
}

/** size * sqrt(square) * sin(angle), for the angles that give one root. */
const timesSineOfWave = (size: number, square: number, angle: number) => {
  const [sign, inside] = sineParts(angle);
  return surd(fr(sign * size, 2), inside * square);
};

/** Where sin u, cos u, or tan u is above or below a value, in degrees. The low end can be negative. */
function reach(name: Name, angle: number, isAbove: boolean): [number, number] {
  if (name === 'tan') return isAbove ? [angle, 90] : [-90, angle];
  const near = name === 'sin' ? angle : 90 - angle;
  // sin u is above sin(near) from near to 180 - near.
  const [low, high] = isAbove ? [near, 180 - near] : [180 - near, 360 + near];
  return name === 'sin' ? [low, high] : [low - 90, high - 90];
}
const LIMITS = { sin: [-60, -45, -30, 0, 30, 45, 60], cos: [30, 45, 60, 90, 120, 135, 150], tan: [-60, -45, -30, 0, 30, 45, 60] };
const relation = (isAbove: boolean, hasEnd: boolean) => (isAbove ? (hasEnd ? '\\ge' : '>') : hasEnd ? '\\le' : '<');

export const trigInequalities = group('trig-inequalities', '三角不等式', [
  ...(['sin', 'cos'] as const).map((name) =>
    quiz(`${name}-inequality`, `${CHINESE[name]}不等式（一个周期内）`, `${INTERVAL}只求 0≤x<2pi 内的解。`, 'set', (d) => {
      const [angle, isAbove] = [d.pick(LIMITS[name]), d.is()];
      // The solution of sin x <= 0 also has x = 0 alone, so it is left out.
      const hasEnd = d.is() && (angle !== 0 || isAbove);
      const [low, high] = reach(name, angle, isAbove).map((end) => turned(end));
      const a = low < high
        ? interval(radians(low), radians(high), hasEnd, hasEnd)
        : [interval('0', radians(high), true, hasEnd), interval(radians(low), '2\\pi', hasEnd, false)].filter((_, place) => place || high).join('\\cup');
      return { q: `求 $\\${name} x${relation(isAbove, hasEnd)}${exact(name, angle)}$ 的解`, a, note: `画出 $y=\\${name} x$ 的图象，或用单位圆看${name === 'sin' ? '纵坐标' : '横坐标'}` };
    }, 60)),
  ...NAMES.map((name) =>
    quiz(`${name}-inequality-all`, `${CHINESE[name]}不等式的通解`, INTERVALS_K, 'periodic', (d) => {
      const [angle, isAbove, hasEnd] = [d.pick(LIMITS[name]), d.is(), d.is()];
      const [low, high] = reach(name, angle, isAbove);
      const period = name === 'tan' ? 180 : 360;
      const hasLow = hasEnd && (name !== 'tan' || isAbove);
      const hasHigh = hasEnd && (name !== 'tan' || !isAbove);
      return { q: `$\\${name} x${relation(isAbove, hasEnd)}${exact(name, angle)}$`, a: interval(repeated(low, period), repeated(high, period), hasLow, hasHigh), note: name === 'tan' ? '$\\tan$ 在 $\\left(-\\frac{\\pi}{2},\\frac{\\pi}{2}\\right)$ 上递增，两端无意义，周期为 $\\pi$' : '先求一个周期内的解，再加 $2k\\pi$' };
    }, 60)),
  quiz('trig-inequality-inner', '一般角的不等式', INTERVALS_K, 'periodic', (d) => {
    const [name, w, shift, isAbove, hasEnd] = [d.pick<'sin' | 'cos'>(['sin', 'cos']), d.int(1, 3), d.pick(HALF_ONLY), d.is(), d.is()];
    const angle = d.pick(LIMITS[name]);
    const [low, high] = reach(name, angle, isAbove).map((end) => repeated(fr(end - shift, w), fr(360, w)));
    return { q: `$\\${name}${inner(w, shift)}${relation(isAbove, hasEnd)}${exact(name, angle)}$`, a: interval(low, high, hasEnd, hasEnd), note: '把括号内看成一个角，解出后再求 $x$，周期也要除以 $\\omega$' };
  }, 100),
  quiz('trig-root-domain', '含根号的定义域', INTERVALS_K, 'periodic', (d) => {
    const [name, isAbove] = [d.pick<'sin' | 'cos'>(['sin', 'cos']), d.is()];
    const angle = d.pick(LIMITS[name]);
    const [sign, square] = sineParts(name === 'sin' ? angle : 90 - angle);
    const [low, high] = reach(name, angle, isAbove);
    const number = square === 1 ? '1' : `\\sqrt{${square}}`;
    const minus = isAbove === sign > 0;
    const text = !sign ? `${isAbove ? '' : '-'}\\${name} x` : isAbove ? `2\\${name} x${minus ? '-' : '+'}${number}` : `${sign < 0 ? '-' : ''}${number}-2\\${name} x`;
    return { q: `求 $y=\\sqrt{${text}}$ 的定义域`, a: closed(repeated(low, 360), repeated(high, 360)), note: `根号内不小于零：$\\${name} x${isAbove ? '\\ge' : '\\le'}${exact(name, angle)}$` };
  }, 75),
]);

const ARC: Record<Name, { angles: number[]; range: string }> = {
  sin: { angles: [-90, -60, -45, -30, 0, 30, 45, 60, 90], range: '$\\arcsin$ 的值域为 $\\left[-\\frac{\\pi}{2},\\frac{\\pi}{2}\\right]$' },
  cos: { angles: [0, 30, 45, 60, 90, 120, 135, 150, 180], range: '$\\arccos$ 的值域为 $[0,\\pi]$' },
  tan: { angles: [-60, -45, -30, 0, 30, 45, 60], range: '$\\arctan$ 的值域为 $\\left(-\\frac{\\pi}{2},\\frac{\\pi}{2}\\right)$' },
};
const ratioOf = (name: Name, a: { s: number; c: number; r: number }) => ({ sin: fr(a.s, a.r), cos: fr(a.c, a.r), tan: fr(a.s, a.c) })[name];
/** An angle that an inverse function gives, with fractions for all three functions. */
const arcAngle = (d: Dice, name: Name) => anyAngle(d, name === 'cos' ? [1, 2] : [1, 4]);
/** \arcsin\frac{3}{5}, with brackets for a negative number. */
const arc = (name: Name, value: Fraction) => `\\arc${name}${value.n < 0 ? `\\left(${value}\\right)` : value.d === 1 ? ` ${value}` : `${value}`}`;

/** An exact value as a fraction and the number below its root. */
function rootOfValue(name: Name, angle: number): [Fraction, number] {
  if (name === 'tan') return [fr(Math.sign(angle), Math.abs(angle) === 30 ? 3 : 1), angle % 45 ? 3 : 1];
  const [sign, square] = sineParts(name === 'sin' ? angle : angle + 90);
  return square === 4 ? [fr(sign), 1] : [fr(sign, 2), square || 1];
}

export const inverseTrig = group('inverse-trig', '反三角函数', [
  ...NAMES.map((name) =>
    quiz(`arc${name}-value`, `反${CHINESE[name]}的值`, '输入弧度，例如 -pi/6。', 'value', (d) => {
      const angle = d.pick(ARC[name].angles);
      const value = exact(name, angle)!;
      return { q: `$\\arc${name}${value.startsWith('-') ? `\\left(${value}\\right)` : ` ${value}`}$`, a: radians(angle), note: ARC[name].range };
    }, 20)),
  ...NAMES.map((name) =>
    quiz(`arc${name}-of-${name}`, `arc${name}(${name} x)`, '输入弧度，例如 -pi/6。', 'value', (d) => {
      for (;;) {
        const angle = d.pick(ALL) + d.pick([0, 0, -360, 360]);
        const value = exact(name, angle);
        if (value === null || ARC[name].angles.includes(angle)) continue;
        return { q: `$\\arc${name}\\left(\\${name}${angle < 0 ? `\\left(${radians(angle)}\\right)` : ` ${radians(angle)}`}\\right)$`, a: radians(ARC[name].angles.find((each) => exact(name, each) === value)!), note: `${ARC[name].range}，所以不一定等于原来的角` };
      }
    }, 35)),
  ...NAMES.map((name) =>
    quiz(`${name}-of-arc`, `反三角函数的${CHINESE[name]}`, VALUE, 'value', (d) => {
      const given = d.pick(NAMES.filter((other) => other !== name));
      const a = arcAngle(d, given);
      return { q: `$\\${name}\\left(${arc(given, ratioOf(given, a))}\\right)$`, a: ratioOf(name, a), note: `设 $\\alpha=${arc(given, ratioOf(given, a))}$，再用同角关系。${ARC[given].range}` };
    }, 60)),
  quiz('double-of-arc', '反三角函数的二倍角', VALUE, 'value', (d) => {
    const [name, given] = [d.pick<'sin' | 'cos'>(['sin', 'cos']), d.pick(NAMES)];
    const a = arcAngle(d, given);
    return { q: `$\\${name}\\left(2${arc(given, ratioOf(given, a))}\\right)$`, a: name === 'sin' ? fr(2 * a.s * a.c, a.r * a.r) : fr(a.c * a.c - a.s * a.s, a.r * a.r), note: name === 'sin' ? '$\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$' : '$\\cos2\\alpha=2\\cos^2\\alpha-1$' };
  }, 80),
  quiz('arc-sums', '反三角函数的和', '输入弧度，例如 pi/4。', 'value', (d) => {
    const value = fr(d.int(1, 6), 7);
    const [text, angle, note] = d.pick<[string, number, string]>([
      [`\\arcsin${value}+\\arccos${value}`, 90, '$\\arcsin x+\\arccos x=\\frac{\\pi}{2}$'], [`\\arccos${value}+\\arccos\\left(-${value}\\right)`, 180, '$\\arccos(-x)=\\pi-\\arccos x$'],
      ['\\arctan\\frac{1}{2}+\\arctan\\frac{1}{3}', 45, '求和的正切：$\\tan(\\alpha+\\beta)=1$'], ['\\arctan2+\\arctan3', 135, '和的正切为 $-1$，而和在 $\\frac{\\pi}{2}$ 与 $\\pi$ 之间'],
      ['\\arctan3-\\arctan\\frac{1}{2}', 45, '求差的正切：$\\tan(\\alpha-\\beta)=1$'], ['\\arctan\\frac{1}{4}+\\arctan\\frac{3}{5}', 45, '求和的正切：$\\tan(\\alpha+\\beta)=1$'],
      [`\\arctan${value}+\\arctan${fr(value.d, value.n)}`, 90, '$x>0$ 时，$\\arctan x+\\arctan\\frac{1}{x}=\\frac{\\pi}{2}$'],
    ]);
    return { q: `$${text}$`, a: radians(angle), note };
  }, 60),
  quiz('arc-domain', '反三角函数的定义域', INTERVAL, 'set', (d) => {
    const [name, a, b] = [d.pick(['sin', 'cos']), d.other(-5, 5), d.int(-6, 6)];
    const ends = [fr(-1 - b, a), fr(1 - b, a)].sort((x, y) => x.value - y.value);
    return { q: `函数 $y=\\arc${name}\\left(${sum([a, 'x'], [b, ''])}\\right)$ 的定义域`, a: closed(ends[0], ends[1]), note: `$-1\\le ${sum([a, 'x'], [b, ''])}\\le1$` };
  }, 40),
  quiz('arc-range', '反三角函数的值域', INTERVAL, 'set', (d) => {
    const [name, k, shift] = [d.pick(NAMES), d.other(-4, 4), d.pick([0, 0, 90, 180, -90])];
    const ends = (name === 'cos' ? [0, 180] : [-90, 90]).map((end) => end * k + shift).sort((a, b) => a - b).map(radians);
    const more = shift ? `${shift < 0 ? '-' : '+'}${radians(Math.abs(shift))}` : '';
    return { q: `求 $y=${term(k, `\\arc${name} x`)}${more}$ 的值域`, a: interval(ends[0], ends[1], name !== 'tan', name !== 'tan'), note: ARC[name].range };
  }, 40),
  quiz('arc-equation', '含反三角函数的方程', '输入 x。', 'value', (d) => {
    const [name, a, b] = [d.pick(NAMES), d.pick([1, 2, 3, -1, -2]), d.int(-3, 3)];
    const angle = d.pick(ARC[name].angles);
    const value = exact(name, angle)!;
    return { q: `$\\arc${name}\\left(${sum([a, 'x'], [b, ''])}\\right)=${radians(angle)}$`, a: sumOfRoots([[rootOfValue(name, angle)[0].over(a), rootOfValue(name, angle)[1]], [fr(-b, a), 1]]), note: `$${sum([a, 'x'], [b, ''])}=\\${name}${angle < 0 ? `\\left(${radians(angle)}\\right)` : ` ${radians(angle)}`}=${value}$` };
  }, 50),
  facts('inverse-trig-facts', '反三角函数的对错', [
    ['$\\arcsin(-x)=-\\arcsin x$', true, '$\\arcsin$ 是奇函数'], ['$\\arccos(-x)=\\arccos x$', false, '$\\arccos(-x)=\\pi-\\arccos x$'], ['$\\arctan(-x)=-\\arctan x$', true, '$\\arctan$ 是奇函数'],
    ['$\\sin(\\arcsin x)=x$，其中 $-1\\le x\\le1$', true, '先取反函数，再取原函数，得到原数'], ['$\\arcsin(\\sin x)=x$ 对任何 $x$ 成立', false, '只在 $-\\frac{\\pi}{2}\\le x\\le\\frac{\\pi}{2}$ 时成立'],
    ['$\\arccos(\\cos x)=x$，其中 $0\\le x\\le\\pi$', true, '$x$ 在 $\\arccos$ 的值域内'], ['$\\arcsin x=\\frac{1}{\\sin x}$', false, '反函数不是倒数'], ['$\\arctan x$ 的定义域为全体实数', true, '$\\tan$ 的值域为全体实数'],
    ['$\\arcsin2$ 有意义', false, '$\\arcsin$ 的定义域为 $[-1,1]$'], ['$\\arccos x$ 是减函数', true, '$\\cos$ 在 $[0,\\pi]$ 上递减'], ['$\\arctan x=\\frac{\\arcsin x}{\\arccos x}$', false, '反三角函数没有这样的商的关系'],
    ['$\\arctan x$ 的值可以等于 $\\frac{\\pi}{2}$', false, '$-\\frac{\\pi}{2}<\\arctan x<\\frac{\\pi}{2}$'],
  ]),
]);

const RECIPROCAL = { sec: ['cos', '$\\sec x=\\frac{1}{\\cos x}$'], csc: ['sin', '$\\csc x=\\frac{1}{\\sin x}$'], cot: ['tan', '$\\cot x=\\frac{\\cos x}{\\sin x}$'] } as const;

export const reciprocalTrig = group('trig-reciprocals', '正割、余割与余切', [
  ...(['sec', 'csc', 'cot'] as const).map((name) =>
    quiz(`${name}-value`, `特殊角的 ${name}`, VALUE, 'value', (d) => {
      for (;;) {
        const angle = d.pick(ALL);
        const text = `$\\${name} ${d.is() ? `${angle}^\\circ` : radians(angle)}$`;
        const [sign, square] = sineParts(name === 'sec' ? angle + 90 : angle);
        if (!sign) continue;
        if (name !== 'cot') return { q: text, a: surd(fr(2 * sign, square), square), note: RECIPROCAL[name][1] };
        return { q: text, a: exact('tan', 90 - angle)!, note: RECIPROCAL.cot[1] };
      }
    }, 25)),
  quiz('sec-from-tan', '由正切求正割', VALUE, 'value', (d) => {
    const a = anyAngle(d);
    return { q: `$\\tan\\alpha=${fr(a.s, a.c)}$，${inQuadrant(a.quadrant)}，求 $\\sec\\alpha$`, a: fr(a.r, a.c), note: '$\\sec^2\\alpha=1+\\tan^2\\alpha$，符号由象限决定' };
  }, 50),
  quiz('csc-from-cot', '由余切求余割', VALUE, 'value', (d) => {
    const a = anyAngle(d);
    return { q: `$\\cot\\alpha=${fr(a.c, a.s)}$，${inQuadrant(a.quadrant)}，求 $\\csc\\alpha$`, a: fr(a.r, a.s), note: '$\\csc^2\\alpha=1+\\cot^2\\alpha$，符号由象限决定' };
  }, 50),
  quiz('sec-squared', 'sec² 与 tan²', VALUE, 'value', (d) => {
    const [k, m] = [fr(d.other(-6, 6), d.int(1, 3)), d.int(1, 4)];
    const isSec = d.is();
    const [f, g] = isSec ? ['sec', 'tan'] : ['csc', 'cot'];
    return { q: `$\\${g}\\alpha=${k}$，求 $${m === 1 ? '' : m}\\${f}^2\\alpha$`, a: k.times(k).plus(1).times(m), note: `$\\${f}^2\\alpha=1+\\${g}^2\\alpha$` };
  }, 30),
  facts('reciprocal-facts', '正割、余割与余切的对错', [
    ['$\\sec x=\\frac{1}{\\sin x}$', false, '$\\sec x=\\frac{1}{\\cos x}$'], ['$\\csc x=\\frac{1}{\\sin x}$', true, '这是余割的定义'], ['$1+\\tan^2x=\\sec^2x$', true, '$\\sin^2x+\\cos^2x=1$ 两边除以 $\\cos^2x$'],
    ['$1+\\cot^2x=\\sec^2x$', false, '$1+\\cot^2x=\\csc^2x$'], ['$\\tan x\\cot x=1$', true, '互为倒数'], ['$|\\sec x|\\ge1$', true, '$|\\cos x|\\le1$'], ['$\\sec x$ 是奇函数', false, '$\\cos$ 是偶函数，所以 $\\sec$ 也是'],
    ['$\\cot x$ 的最小正周期为 $2\\pi$', false, '与 $\\tan$ 相同，为 $\\pi$'], ['$\\cot\\left(\\frac{\\pi}{2}-x\\right)=\\tan x$', true, '互余的角，正切与余切互换'], ['$\\csc x$ 在 $x=0$ 处有意义', false, '$\\sin0=0$'],
  ]),
]);
