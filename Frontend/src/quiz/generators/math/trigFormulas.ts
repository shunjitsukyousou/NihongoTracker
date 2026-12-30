import { facts, group, INTERVAL, NUMBER, quiz, VALUE } from '../quiz';
import { closed, fr, piTimes, signed, sum, sumOfRoots, surd, type Dice, type Fraction } from '../tools';
import { ALL_K, INTERVALS_K, inner, radians, repeated, sineParts, waveOf } from './trigEquations';
import { ALL, anyAngle, type Name } from './trigonometry';

const ACUTE = '$\\alpha$、$\\beta$ 都是锐角';
/** Two factors with the angles that make their tangents add up to 1 or to -1. */
const PAIRS_45: [Fraction, Fraction][] = [[fr(1, 2), fr(1, 3)], [fr(1, 4), fr(3, 5)], [fr(1, 5), fr(2, 3)], [fr(1, 7), fr(3, 4)], [fr(2, 5), fr(3, 7)]];
const PAIRS_135: [Fraction, Fraction][] = [[fr(2), fr(3)], [fr(4), fr(5, 3)], [fr(5), fr(3, 2)], [fr(7), fr(4, 3)], [fr(3, 2), fr(5)]];

export const moreFormulas = group('trig-more-formulas', '更多恒等变换', [
  quiz('product-to-sum', '积化和差', VALUE, 'value', (d) => {
    for (;;) {
      const [whole, difference] = [d.pick([30, 45, 60, 90, 120, 135, 150]), d.pick([30, 45, 60, 90, 120])];
      const [x, y] = [(whole + difference) / 2, (whole - difference) / 2];
      if (y <= 0 || !Number.isInteger(x) || (ALL.includes(x) && ALL.includes(y))) continue;
      const [first, second, a, b, note] = d.pick<[Name, Name, number, number, string]>([
        ['sin', 'cos', whole, difference, '$\\sin\\alpha\\cos\\beta=\\frac{1}{2}[\\sin(\\alpha+\\beta)+\\sin(\\alpha-\\beta)]$'],
        ['cos', 'cos', whole + 90, difference + 90, '$\\cos\\alpha\\cos\\beta=\\frac{1}{2}[\\cos(\\alpha+\\beta)+\\cos(\\alpha-\\beta)]$'],
        ['sin', 'sin', difference + 90, whole - 90, '$\\sin\\alpha\\sin\\beta=\\frac{1}{2}[\\cos(\\alpha-\\beta)-\\cos(\\alpha+\\beta)]$'],
      ]);
      const [[p, m], [q, n]] = [sineParts(a), sineParts(b)];
      const half = (sign: number, square: number): [Fraction, number] => (square === 4 ? [fr(sign, 2), 1] : [fr(sign, 4), square || 1]);
      return { q: `$\\${first}${x}^\\circ\\${second}${y}^\\circ$`, a: sumOfRoots([half(p, m), half(q, n)]), note };
    }
  }, 60),
  quiz('sum-to-product', '和差化积', VALUE, 'value', (d) => {
    for (;;) {
      const [middle, half] = [d.pick([30, 45, 60]), d.pick([30, 45, 60])];
      const [x, y] = [middle + half, middle - half];
      if (x === 90 || !y || y === -x) continue;
      const [fn, isMinus, p, q, factor, note] = d.pick<[Name, boolean, number, number, number, string]>([
        ['sin', false, middle, half + 90, 2, '$\\sin\\alpha+\\sin\\beta=2\\sin\\frac{\\alpha+\\beta}{2}\\cos\\frac{\\alpha-\\beta}{2}$'],
        ['sin', true, middle + 90, half, 2, '$\\sin\\alpha-\\sin\\beta=2\\cos\\frac{\\alpha+\\beta}{2}\\sin\\frac{\\alpha-\\beta}{2}$'],
        ['cos', false, middle + 90, half + 90, 2, '$\\cos\\alpha+\\cos\\beta=2\\cos\\frac{\\alpha+\\beta}{2}\\cos\\frac{\\alpha-\\beta}{2}$'],
        ['cos', true, middle, half, -2, '$\\cos\\alpha-\\cos\\beta=-2\\sin\\frac{\\alpha+\\beta}{2}\\sin\\frac{\\alpha-\\beta}{2}$'],
      ]);
      const write = (angle: number) => (angle < 0 ? `\\left(${angle}^\\circ\\right)` : `${angle}^\\circ`);
      return { q: `$\\${fn}${write(x)}${isMinus ? '-' : '+'}\\${fn}${write(y)}$`, a: surd(fr(factor, 4), sineParts(p)[1] * sineParts(q)[1]), note };
    }
  }, 60),
  quiz('power-reduction', '降幂公式', '输入 A, B。', 'parts', (d) => {
    const [name, w, k] = [d.pick(['sin', 'cos']), d.int(1, 5), d.int(1, 6)];
    return { q: `$${k === 1 ? '' : k}\\${name}^2${w === 1 ? ' x' : `${w}x`}=A+B\\cos ${2 * w}x$，求 $A$、$B$`, a: `A=${fr(k, 2)},\\,B=${fr(name === 'sin' ? -k : k, 2)}`, note: `$\\${name}^2\\alpha=\\frac{1${name === 'sin' ? '-' : '+'}\\cos2\\alpha}{2}$` };
  }, 25),
  ...(['sin', 'cos'] as const).map((name) =>
    quiz(`${name}-triple`, `三倍角的${name === 'sin' ? '正弦' : '余弦'}`, NUMBER, 'number', (d) => {
      const [top, below] = d.pick([[1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5]]);
      const value = fr(top * d.sign(), below);
      const cubed = value.times(value).times(value).times(4);
      return { q: `$\\${name}\\alpha=${value}$，求 $\\${name}3\\alpha$`, a: name === 'sin' ? value.times(3).minus(cubed) : cubed.minus(value.times(3)), note: name === 'sin' ? '$\\sin3\\alpha=3\\sin\\alpha-4\\sin^3\\alpha$' : '$\\cos3\\alpha=4\\cos^3\\alpha-3\\cos\\alpha$' };
    }, 60)),
  ...(['sin', 'cos', 'tan'] as const).map((name) =>
    quiz(`${name}-from-half-tan`, `由 tan(a/2) 求 ${name} a`, NUMBER, 'number', (d) => {
      for (;;) {
        const t = fr(d.other(-5, 5), d.int(1, 4));
        const square = t.times(t);
        if (square.n === square.d) continue;
        const a = { sin: t.times(2).over(square.plus(1)), cos: fr(1).minus(square).over(square.plus(1)), tan: t.times(2).over(fr(1).minus(square)) }[name];
        return { q: `$\\tan\\frac{\\alpha}{2}=${t}$，求 $\\${name}\\alpha$`, a, note: { sin: '设 $t=\\tan\\frac{\\alpha}{2}$，$\\sin\\alpha=\\frac{2t}{1+t^2}$', cos: '设 $t=\\tan\\frac{\\alpha}{2}$，$\\cos\\alpha=\\frac{1-t^2}{1+t^2}$', tan: '设 $t=\\tan\\frac{\\alpha}{2}$，$\\tan\\alpha=\\frac{2t}{1-t^2}$' }[name] };
      }
    }, 50)),
  quiz('tan-sum-trick', '正切和公式的变形', VALUE, 'value', (d) => {
    const x = d.int(2, 21);
    const [text, a, note] = d.pick<[string, string, string]>([
      [`\\tan${x}^\\circ+\\tan${45 - x}^\\circ+\\tan${x}^\\circ\\tan${45 - x}^\\circ`, '1', '$\\tan\\alpha+\\tan\\beta=\\tan(\\alpha+\\beta)(1-\\tan\\alpha\\tan\\beta)$'],
      [`\\tan${x}^\\circ+\\tan${60 - x}^\\circ+\\sqrt{3}\\tan${x}^\\circ\\tan${60 - x}^\\circ`, '\\sqrt{3}', '$\\tan\\alpha+\\tan\\beta=\\tan(\\alpha+\\beta)(1-\\tan\\alpha\\tan\\beta)$'],
      [`\\left(1+\\tan${x}^\\circ\\right)\\left(1+\\tan${45 - x}^\\circ\\right)`, '2', '$\\alpha+\\beta=45^\\circ$ 时，$\\tan\\alpha+\\tan\\beta+\\tan\\alpha\\tan\\beta=1$'],
      ['\\frac{1+\\tan15^\\circ}{1-\\tan15^\\circ}', '\\sqrt{3}', '$1=\\tan45^\\circ$，原式 $=\\tan60^\\circ$'],
      ['\\frac{1-\\tan15^\\circ}{1+\\tan15^\\circ}', '\\frac{\\sqrt{3}}{3}', '$1=\\tan45^\\circ$，原式 $=\\tan30^\\circ$'],
    ]);
    return { q: `$${text}$`, a, note };
  }, 60),
  quiz('trig-chains', '特殊角的连乘', VALUE, 'value', (d) => {
    const [text, a, note] = d.pick<[string, string, string]>([
      ['\\cos20^\\circ\\cos40^\\circ\\cos80^\\circ', '\\frac{1}{8}', '乘以并除以 $2\\sin20^\\circ$，连用 $\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$'], ['\\sin10^\\circ\\sin50^\\circ\\sin70^\\circ', '\\frac{1}{8}', '化为 $\\cos80^\\circ\\cos40^\\circ\\cos20^\\circ$'],
      ['\\cos36^\\circ\\cos72^\\circ', '\\frac{1}{4}', '乘以并除以 $2\\sin36^\\circ$'], ['\\sin18^\\circ\\sin54^\\circ', '\\frac{1}{4}', '化为 $\\cos72^\\circ\\cos36^\\circ$'],
      ['\\cos36^\\circ-\\cos72^\\circ', '\\frac{1}{2}', '和差化积得 $2\\sin54^\\circ\\sin18^\\circ$'], ['\\sin10^\\circ\\sin30^\\circ\\sin50^\\circ\\sin70^\\circ', '\\frac{1}{16}', '$\\sin10^\\circ\\sin50^\\circ\\sin70^\\circ=\\frac{1}{8}$'],
      ['\\cos\\frac{\\pi}{7}\\cos\\frac{2\\pi}{7}\\cos\\frac{4\\pi}{7}', '-\\frac{1}{8}', '乘以并除以 $2\\sin\\frac{\\pi}{7}$，且 $\\sin\\frac{8\\pi}{7}=-\\sin\\frac{\\pi}{7}$'], ['\\sin15^\\circ\\sin30^\\circ\\sin75^\\circ', '\\frac{1}{8}', '$\\sin15^\\circ\\sin75^\\circ=\\sin15^\\circ\\cos15^\\circ=\\frac{1}{4}$'],
      ['\\frac{1}{\\sin10^\\circ}-\\frac{\\sqrt{3}}{\\cos10^\\circ}', '4', '通分后用辅助角公式'], ['\\sin50^\\circ\\left(1+\\sqrt{3}\\tan10^\\circ\\right)', '1', '切化弦，再用辅助角公式'],
    ]);
    return { q: `$${text}$`, a, note };
  }, 120),
  quiz('trig-simplify', '化简为一个三角函数', '用 sin、cos 或 tan 表示，不含分数。', 'value', (d) => {
    const x = d.pick(['x', 'a', 'b', 't']);
    const [text, a, note] = d.pick<[string, string, string]>([
      [`\\frac{1-\\cos2${x}}{\\sin2${x}}`, `\\tan ${x}`, '$1-\\cos2x=2\\sin^2x$'], [`\\frac{\\sin2${x}}{1+\\cos2${x}}`, `\\tan ${x}`, '$1+\\cos2x=2\\cos^2x$'], [`\\frac{\\sin2${x}}{2\\sin ${x}}`, `\\cos ${x}`, '$\\sin2x=2\\sin x\\cos x$'],
      [`\\frac{1-\\sin^2${x}}{\\cos ${x}}`, `\\cos ${x}`, '$1-\\sin^2x=\\cos^2x$'], [`\\frac{\\sin2${x}}{2\\cos ${x}}`, `\\sin ${x}`, '$\\sin2x=2\\sin x\\cos x$'], [`\\cos ${x}\\tan ${x}`, `\\sin ${x}`, '$\\tan x=\\frac{\\sin x}{\\cos x}$'],
      [`\\cos^4${x}-\\sin^4${x}`, `\\cos2${x}`, '平方差：$(\\cos^2x+\\sin^2x)(\\cos^2x-\\sin^2x)$'], [`\\frac{2\\tan ${x}}{1+\\tan^2${x}}`, `\\sin2${x}`, '分子、分母同乘以 $\\cos^2x$'], [`\\frac{1-\\tan^2${x}}{1+\\tan^2${x}}`, `\\cos2${x}`, '分子、分母同乘以 $\\cos^2x$'],
      [`\\left(\\sin ${x}+\\cos ${x}\\right)^2-1`, `\\sin2${x}`, '$\\sin^2x+\\cos^2x=1$'], [`\\frac{\\cos2${x}}{\\cos ${x}-\\sin ${x}}-\\cos ${x}`, `\\sin ${x}`, '$\\cos2x=(\\cos x-\\sin x)(\\cos x+\\sin x)$'],
    ]);
    return { q: `$${text}$`, a, note };
  }, 45),
  facts('trig-formula-facts', '恒等变换的对错', [
    ['$\\sin(\\alpha+\\beta)=\\sin\\alpha+\\sin\\beta$', false, '$\\sin(\\alpha+\\beta)=\\sin\\alpha\\cos\\beta+\\cos\\alpha\\sin\\beta$'], ['$\\cos(\\alpha-\\beta)=\\cos\\alpha\\cos\\beta+\\sin\\alpha\\sin\\beta$', true, '余弦公式的符号相反'],
    ['$\\cos2\\alpha=2\\cos\\alpha$', false, '$\\cos2\\alpha=2\\cos^2\\alpha-1$'], ['$\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$', true, '二倍角公式'], ['$\\cos2\\alpha=1-2\\sin^2\\alpha$', true, '二倍角公式'], ['$\\sin^2\\alpha=\\frac{1+\\cos2\\alpha}{2}$', false, '$\\sin^2\\alpha=\\frac{1-\\cos2\\alpha}{2}$'],
    ['$\\tan\\frac{\\alpha}{2}=\\frac{\\sin\\alpha}{1+\\cos\\alpha}$', true, '$\\sin\\alpha=2\\sin\\frac{\\alpha}{2}\\cos\\frac{\\alpha}{2}$，$1+\\cos\\alpha=2\\cos^2\\frac{\\alpha}{2}$'], ['$\\tan2\\alpha=\\frac{2\\tan\\alpha}{1+\\tan^2\\alpha}$', false, '分母为 $1-\\tan^2\\alpha$'],
    ['$\\cos\\alpha\\cos\\beta=\\frac{1}{2}[\\cos(\\alpha+\\beta)+\\cos(\\alpha-\\beta)]$', true, '积化和差公式'], ['$1+\\sin2\\alpha=(\\sin\\alpha+\\cos\\alpha)^2$', true, '$1=\\sin^2\\alpha+\\cos^2\\alpha$'],
  ]),
]);

export const angleSplits = group('angle-splits', '拆角与求角', [
  quiz('split-angle', '用 a+b 与 a 表示 b', NUMBER, 'number', (d) => {
    for (;;) {
      const [a, both] = [anyAngle(d, [1]), anyAngle(d, [1, 2])];
      const beta = Math.atan2(both.s, both.c) - Math.atan2(a.s, a.c);
      if (beta <= 1e-6 || beta >= Math.PI / 2 - 1e-6) continue;
      const isSin = d.is();
      const below = a.r * both.r;
      return {
        q: `${ACUTE}，$\\sin\\alpha=${fr(a.s, a.r)}$，$\\cos(\\alpha+\\beta)=${fr(both.c, both.r)}$，求 $\\${isSin ? 'sin' : 'cos'}\\beta$`,
        a: isSin ? fr(both.s * a.c - both.c * a.s, below) : fr(both.c * a.c + both.s * a.s, below), note: `$\\beta=(\\alpha+\\beta)-\\alpha$，先求 $\\cos\\alpha=${fr(a.c, a.r)}$，$\\sin(\\alpha+\\beta)=${fr(both.s, both.r)}$`,
      };
    }
  }, 150),
  quiz('split-tangent', '用 a+b 与 a-b 表示 2a', NUMBER, 'number', (d) => {
    for (;;) {
      const [p, q, isSum] = [fr(d.other(-4, 5), d.int(1, 3)), fr(d.other(-4, 5), d.int(1, 3)), d.is()];
      const below = fr(1).minus(p.times(q).times(isSum ? 1 : -1));
      if (below.n) return { q: `$\\tan(\\alpha+\\beta)=${p}$，$\\tan(\\alpha-\\beta)=${q}$，求 $\\tan2\\${isSum ? 'alpha' : 'beta'}$`, a: (isSum ? p.plus(q) : p.minus(q)).over(below), note: isSum ? '$2\\alpha=(\\alpha+\\beta)+(\\alpha-\\beta)$' : '$2\\beta=(\\alpha+\\beta)-(\\alpha-\\beta)$' };
    }
  }, 60),
  quiz('split-tangent-one', '用 a+b 与 b 表示 a', NUMBER, 'number', (d) => {
    for (;;) {
      const [p, q] = [fr(d.other(-4, 5), d.int(1, 3)), fr(d.other(-4, 5), d.int(1, 3))];
      const below = p.times(q).plus(1);
      if (below.n) return { q: `$\\tan(\\alpha+\\beta)=${p}$，$\\tan\\beta=${q}$，求 $\\tan\\alpha$`, a: p.minus(q).over(below), note: '$\\alpha=(\\alpha+\\beta)-\\beta$' };
    }
  }, 60),
  quiz('angle-from-tangents', '由正切求两角之和', '输入弧度，例如 pi/4。', 'value', (d) => {
    const is45 = d.is();
    const [p, q] = d.shuffled(d.pick(is45 ? PAIRS_45 : PAIRS_135));
    return { q: `${ACUTE}，$\\tan\\alpha=${p}$，$\\tan\\beta=${q}$，求 $\\alpha+\\beta$`, a: piTimes(is45 ? 1 : 3, 4), note: `$\\tan(\\alpha+\\beta)=${is45 ? 1 : -1}$，再看 $0<\\alpha+\\beta<\\pi$` };
  }, 75),
  quiz('angle-from-roots', '由根与系数的关系求角', '输入弧度，例如 pi/4。', 'value', (d) => {
    const is45 = d.is();
    const [p, q] = d.pick(is45 ? PAIRS_45 : PAIRS_135);
    const below = p.d * q.d;
    const equation = sum([below, 'x^2'], [p.plus(q).times(-below), 'x'], [p.times(q).times(below), '']);
    return { q: `${ACUTE}，$\\tan\\alpha$、$\\tan\\beta$ 是方程 $${equation}=0$ 的两个根，求 $\\alpha+\\beta$`, a: piTimes(is45 ? 1 : 3, 4), note: `两根之和为 $${p.plus(q)}$，积为 $${p.times(q)}$，所以 $\\tan(\\alpha+\\beta)=${is45 ? 1 : -1}$` };
  }, 90),
  quiz('double-from-shift', '由 45° 差求二倍角', NUMBER, 'number', (d) => {
    const [below, isPlus] = [d.int(3, 9), d.is()];
    const value = fr(d.int(1, below - 1) * d.sign(), below);
    const twice = value.times(value).times(2).minus(1);
    return isPlus
      ? { q: `$\\sin\\left(\\alpha+\\frac{\\pi}{4}\\right)=${value}$，求 $\\sin2\\alpha$`, a: twice, note: '$\\sin2\\alpha=-\\cos2\\left(\\alpha+\\frac{\\pi}{4}\\right)=2\\sin^2\\left(\\alpha+\\frac{\\pi}{4}\\right)-1$' }
      : { q: `$\\cos\\left(\\alpha-\\frac{\\pi}{4}\\right)=${value}$，求 $\\sin2\\alpha$`, a: twice, note: '$\\sin2\\alpha=\\cos2\\left(\\alpha-\\frac{\\pi}{4}\\right)=2\\cos^2\\left(\\alpha-\\frac{\\pi}{4}\\right)-1$' };
  }, 75),
]);

/** Products and squares that become p sin 2x + q cos 2x + a number. */
const SQUARES: [text: string, size: number, square: number, phase: number, alone: [number, number]][] = [
  ['2\\sqrt{3}\\sin x\\cos x+2\\cos^2x', 2, 1, 30, [1, 1]], ['2\\sin x\\cos x+2\\sqrt{3}\\cos^2x', 2, 1, 60, [1, 3]], ['2\\sin x\\cos x+2\\cos^2x', 1, 2, 45, [1, 1]],
  ['2\\sqrt{3}\\sin x\\cos x+2\\sin^2x', 2, 1, -30, [1, 1]], ['2\\sin x\\cos x+2\\sqrt{3}\\sin^2x', 2, 1, -60, [1, 3]], ['2\\sin x\\cos x+2\\sin^2x', 1, 2, -45, [1, 1]],
  ['2\\sqrt{3}\\sin x\\cos x+\\cos^2x-\\sin^2x', 2, 1, 30, [0, 1]], ['2\\sin x\\cos x+\\cos^2x-\\sin^2x', 1, 2, 45, [0, 1]],
];
function squares(d: Dice) {
  const [[text, size, square, phase, alone], more] = [d.pick(SQUARES), d.int(-3, 3)];
  return { text: `${text}${more ? signed(more) : ''}`, size, square, phase, alone: [[fr(alone[0]), alone[1]], [fr(more), 1]] as [Fraction, number][] };
}

export const oneWave = group('one-wave-form', '辅助角公式的应用', [
  quiz('wave-phase', '求 φ', '输入 φ。', 'value', (d) => {
    const { text, size, square, phase } = waveOf(d);
    return { q: `$${text}=${surd(size, square)}\\sin(x+\\varphi)$，其中 $-\\pi<\\varphi\\le\\pi$，求 $\\varphi$`, a: radians(phase), note: '$\\cos\\varphi=\\frac{a}{\\sqrt{a^2+b^2}}$，$\\sin\\varphi=\\frac{b}{\\sqrt{a^2+b^2}}$，由两个符号定象限' };
  }, 45),
  quiz('wave-as-cosine', '化为余弦', '输入 φ。', 'value', (d) => {
    const { text, size, square, phase } = waveOf(d, 1, [30, 45, 60, 120, 135, 150]);
    return { q: `$${text}=${surd(size, square)}\\cos(x-\\varphi)$，其中 $-\\pi<\\varphi\\le\\pi$，求 $\\varphi$`, a: radians(90 - phase), note: '$\\cos\\varphi=\\frac{b}{\\sqrt{a^2+b^2}}$，$\\sin\\varphi=\\frac{a}{\\sqrt{a^2+b^2}}$' };
  }, 50),
  quiz('wave-top-place', '取最大值时的 x', ALL_K, 'periodic', (d) => {
    const [w, isMax] = [d.pick([1, 1, 2]), d.is()];
    const { text, size, square, phase } = waveOf(d, w);
    return { q: `$y=${text}$ 取${isMax ? '最大值' : '最小值'}时，求 $x$`, a: repeated(fr((isMax ? 90 : -90) - phase, w), fr(360, w)), note: `$y=${surd(size, square)}\\sin${inner(w, phase)}$，令括号内为 $${isMax ? '' : '-'}\\frac{\\pi}{2}+2k\\pi$` };
  }, 75),
  quiz('wave-rise', '单调递增区间', INTERVALS_K, 'periodic', (d) => {
    const w = d.pick([1, 1, 2]);
    const { text, size, square, phase } = waveOf(d, w);
    const ends = [repeated(fr(-90 - phase, w), fr(360, w)), repeated(fr(90 - phase, w), fr(360, w))] as const;
    return { q: `求 $y=${text}$ 的单调递增区间`, a: [closed(...ends), `\\left(${ends.join(',')}\\right)`], note: `$y=${surd(size, square)}\\sin${inner(w, phase)}$，令括号内在 $-\\frac{\\pi}{2}+2k\\pi$ 与 $\\frac{\\pi}{2}+2k\\pi$ 之间` };
  }, 90),
  quiz('squares-wave-top', '先降幂再求最值', VALUE, 'value', (d) => {
    const [{ text, size, square, phase, alone }, isMax] = [squares(d), d.is()];
    return { q: `求 $y=${text}$ 的${isMax ? '最大值' : '最小值'}`, a: sumOfRoots([...alone, [fr(isMax ? size : -size), square]]), note: `① 用 $2\\sin x\\cos x=\\sin2x$ 与降幂公式；② 含 $x$ 的部分为 $${surd(size, square)}\\sin${inner(2, phase)}$` };
  }, 110),
  quiz('squares-wave-rise', '先降幂再求增区间', INTERVALS_K, 'periodic', (d) => {
    const { text, size, square, phase } = squares(d);
    const ends = [repeated(fr(-90 - phase, 2), 180), repeated(fr(90 - phase, 2), 180)] as const;
    return { q: `求 $y=${text}$ 的单调递增区间`, a: [closed(...ends), `\\left(${ends.join(',')}\\right)`], note: `① 降幂；② 含 $x$ 的部分为 $${surd(size, square)}\\sin${inner(2, phase)}$；③ 令括号内在 $-\\frac{\\pi}{2}+2k\\pi$ 与 $\\frac{\\pi}{2}+2k\\pi$ 之间` };
  }, 130),
  quiz('wave-parameter-range', '方程有解的条件', INTERVAL, 'set', (d) => {
    const [a, b] = [d.other(-6, 6), d.other(-6, 6)];
    const text = sum([a, '\\sin x'], [b, '\\cos x']);
    const size = surd(1, a * a + b * b);
    return { q: `方程 $${text}=m$ 有实数解，求 $m$ 的取值范围`, a: closed(`-${size}`, size), note: `$|m|\\le\\sqrt{a^2+b^2}=${size}$` };
  }, 45),
  quiz('trig-quadratic-top', '化为二次函数求最值', NUMBER, 'number', (d) => {
    const [name, a, b, isMax] = [d.pick<Name>(['sin', 'cos']), d.other(-5, 5), d.int(-4, 4), d.is()];
    const other = name === 'sin' ? 'cos' : 'sin';
    // It is 1 - t^2 + at + b, with t from -1 to 1.
    const isInside = Math.abs(a) <= 2;
    return { q: `求 $y=${sum([1, `\\${other}^2x`], [a, `\\${name} x`], [b, ''])}$ 的${isMax ? '最大值' : '最小值'}`, a: isMax ? (isInside ? fr(a * a, 4).plus(1 + b) : Math.abs(a) + b) : b - Math.abs(a), note: `设 $t=\\${name} x$，$y=${sum([-1, 't^2'], [a, 't'], [b + 1, ''])}$，$-1\\le t\\le1$。看对称轴 $t=${fr(a, 2)}$ 是否在区间内` };
  }, 90),
  quiz('sin-cos-sum-range', '含 sin x+cos x 与 sin x cos x', VALUE, 'value', (d) => {
    const [k, b, isMax] = [d.int(1, 4), d.int(-3, 3), d.is()];
    // It is 2k sin x cos x + k (sin x + cos x) + b, so k (t^2 + t - 1) + b.
    const text = sum([2 * k, '\\sin x\\cos x'], [k, '\\left(\\sin x+\\cos x\\right)'], [b, '']);
    return { q: `求 $y=${text}$ 的${isMax ? '最大值' : '最小值'}`, a: isMax ? sumOfRoots([[fr(k + b), 1], [fr(k), 2]]) : fr(-5 * k, 4).plus(b), note: `设 $t=\\sin x+\\cos x$，$2\\sin x\\cos x=t^2-1$，$-\\sqrt{2}\\le t\\le\\sqrt{2}$，$y=${sum([k, 't^2'], [k, 't'], [b - k, ''])}$` };
  }, 110),
]);
