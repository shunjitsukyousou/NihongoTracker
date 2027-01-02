import { group, POINT, quiz } from '../quiz';
import { fr, poly, signed, sum, term, type Dice, type Fraction } from '../tools';
import { claims } from './write';

/** Shifts, stretches, and reflections of any graph. `trigGraphs.ts` has the ones of sine and cosine. */

const FORMULA = '输入 y = ...';
type Rule = (x: string) => string;
const RULES: Record<'root' | 'inverse' | 'power' | 'logarithm' | 'absolute' | 'cube', Rule> = {
  root: (x) => `\\sqrt{${x}}`,
  inverse: (x) => `\\frac{1}{${x}}`,
  power: (x) => `2^{${x}}`,
  logarithm: (x) => (x === 'x' ? '\\ln x' : `\\ln(${x})`),
  absolute: (x) => `|${x}|`,
  cube: (x) => (x === 'x' ? 'x^3' : `(${x})^3`),
};
const any = (d: Dice, ...names: (keyof typeof RULES)[]) => RULES[d.pick(names)];
/** x-3 for a shift of 3 to the right. */
const moved = (right: number) => `x${signed(-right)}`;
const sideways = (right: number) => `向${right > 0 ? '右' : '左'}平移 ${Math.abs(right)} 个单位`;
const upwards = (up: number) => `向${up > 0 ? '上' : '下'}平移 ${Math.abs(up)} 个单位`;
const resized = (size: Fraction | number) => `变为原来的 $${size}$ 倍`;
/** A number before a formula. Two numbers beside each other need a point. */
const multiple = (size: number, text: string) => (/^\d/.test(text) ? `${size}\\cdot ${text}` : `${size}${text}`);
const stretch = (d: Dice) => (d.is() ? fr(d.int(2, 4)) : fr(1, d.int(2, 4)));

export const graphTransforms = group('transformations', '图象的变换', [
  quiz('curve-shift', '一般函数的平移', FORMULA, 'value', (d) => {
    const [rule, right, up] = [any(d, 'root', 'inverse', 'power', 'logarithm', 'absolute', 'cube'), d.other(-6, 6), d.other(-6, 6)];
    return { q: `把 $y=${rule('x')}$ 的图象${sideways(right)}，再${upwards(up)}，求所得函数`, a: `y=${rule(moved(right))}${signed(up)}`, note: `左加右减在 $x$ 上：用 $${moved(right)}$ 代替 $x$。上加下减在整个式子上` };
  }, 30),
  quiz('curve-stretch-y', '纵坐标的伸缩', FORMULA, 'value', (d) => {
    const size = stretch(d);
    const text = d.is() ? poly([1, d.other(-6, 6), d.other(-9, 9)]) : `${any(d, 'root', 'power', 'logarithm', 'absolute')('x')}${signed(d.other(-6, 6))}`;
    return { q: `把 $y=${text}$ 图象上各点的纵坐标${resized(size)}，横坐标不变，求所得函数`, a: `y=${size}\\left(${text}\\right)`, note: `整个式子乘以 $${size}$，常数项也要乘` };
  }, 30),
  quiz('curve-stretch-x', '横坐标的伸缩', FORMULA, 'value', (d) => {
    const [size, b, c, rule] = [stretch(d), d.other(-6, 6), d.other(-9, 9), any(d, 'root', 'power', 'logarithm', 'absolute')];
    const k = fr(1).over(size);
    const [before, after] = d.is() ? [poly([1, b, c]), poly([k.times(k), k.times(b), c])] : [`${rule('x')}${signed(c)}`, `${rule(term(k, 'x'))}${signed(c)}`];
    return { q: `把 $y=${before}$ 图象上各点的横坐标${resized(size)}，纵坐标不变，求所得函数`, a: `y=${after}`, note: `横坐标变为 $m$ 倍时，用 $\\frac{x}{m}$ 代替每一个 $x$，这里是 $${term(k, 'x')}$` };
  }, 40),
  quiz('curve-reflect', '关于坐标轴或原点对称', FORMULA, 'value', (d) => {
    const [name, x, y] = d.pick<[string, number, number]>([['x 轴', 1, -1], ['y 轴', -1, 1], ['原点', -1, -1]]);
    const [a, b, c, size] = [d.other(-3, 3), d.other(-6, 6), d.other(-6, 6), d.int(1, 6)];
    const front = y < 0 ? '-' : '';
    const [before, after] = d.pick<[string, string]>([
      [poly([a, b, c]), poly([y * a, x * y * b, y * c])],
      [`\\sqrt{x+${size}}`, `${front}\\sqrt{${sum([x, 'x'], [size, ''])}}`],
      [`\\frac{${size}}{x${signed(b)}}`, `${front}\\frac{${size}}{${sum([x, 'x'], [b, ''])}}`],
      [`2^{x}${signed(c)}`, `${front}2^{${term(x, 'x')}}${signed(y * c)}`],
      [`\\ln x${signed(c)}`, `${front}${RULES.logarithm(term(x, 'x'))}${signed(y * c)}`],
    ]);
    return { q: `求与 $y=${before}$ 的图象关于${name.endsWith('轴') ? ` ${name}` : name}对称的图象的函数`, a: `y=${after}`, note: '关于 x 轴：$y=-f(x)$；关于 y 轴：$y=f(-x)$；关于原点：$y=-f(-x)$' };
  }, 40),
  quiz('curve-absolute', '翻折与绝对值', FORMULA, 'value', (d) => {
    const [[p, q], isWhole, isLine, k, b] = [d.several(2, 1, 6), d.is(), d.is(0.3), d.int(1, 4), d.int(1, 9)];
    const before = isLine ? sum([k, 'x'], [-b, '']) : poly([1, -p - q, p * q]);
    if (isWhole) return { q: `把 $y=${before}$ 的图象在 x 轴下方的部分沿 x 轴翻折到上方，其余部分不变，求所得函数`, a: `y=|${before}|`, note: '$y=|f(x)|$：函数值为负时变为相反数' };
    return { q: `保留 $y=${before}$ 的图象在 y 轴及其右侧的部分，把左侧的部分换成右侧部分关于 y 轴的对称图形，求所得函数`, a: `y=${isLine ? sum([k, '|x|'], [-b, '']) : sum([1, 'x^2'], [-p - q, '|x|'], [p * q, ''])}`, note: '$y=f(|x|)$：它是偶函数，$x\\ge0$ 时与 $f(x)$ 相同' };
  }, 40),
  quiz('transform-order', '两次变换的次序', FORMULA, 'value', (d) => {
    const [kind, isFirst, move, k] = [d.int(0, 2), d.is(), d.other(-5, 5), d.int(2, 4)];
    const ordered = (one: string, other: string) => (isFirst ? `先${one}，再${other}` : `先${other}，再${one}`);
    if (kind === 0) {
      const rule = any(d, 'power', 'inverse');
      return { q: `对 $y=${rule('x')}$ 的图象，${ordered('作它关于 y 轴的对称图形', sideways(move))}，求所得函数`, a: `y=${rule(`-x${signed(isFirst ? move : -move)}`)}`, note: isFirst ? `① $y=${rule('-x')}$；② 用 $${moved(move)}$ 代替 $x$，负号要乘进括号` : `① $y=${rule(moved(move))}$；② 只把 $x$ 换成 $-x$` };
    }
    if (kind === 1) {
      const text = any(d, 'root', 'power', 'logarithm', 'absolute')('x');
      return { q: `对 $y=${text}$ 的图象，${ordered(`把各点的纵坐标${resized(k)}`, upwards(move))}，求所得函数`, a: `y=${multiple(k, text)}${signed(isFirst ? move : move * k)}`, note: isFirst ? '先伸缩后平移：平移的距离不乘倍数' : '先平移后伸缩：平移的距离也要乘倍数' };
    }
    const rule = any(d, 'root', 'power', 'absolute');
    return { q: `对 $y=${rule('x')}$ 的图象，${ordered(`把各点的横坐标${resized(fr(1, k))}`, sideways(move))}，求所得函数`, a: `y=${rule(`${k}x${signed(isFirst ? -move * k : -move)}`)}`, note: isFirst ? `① $y=${rule(`${k}x`)}$；② 用 $${moved(move)}$ 代替 $x$，要乘以 ${k}` : `① $y=${rule(moved(move))}$；② 只把 $x$ 换成 $${k}x$` };
  }, 60),
  quiz('shift-after-stretch', '由结果求平移的距离', '输入 h，向左平移时为负数。', 'number', (d) => {
    const [k, h] = [d.pick([fr(2), fr(3), fr(4), fr(5), fr(1, 2), fr(1, 3)]), d.other(-6, 6)];
    return { q: `把 $y=f(x)$ 图象上各点的横坐标${resized(fr(1).over(k))}，再向右平移 $h$ 个单位，得到 $y=f\\left(${sum([k, 'x'], [k.times(-h), ''])}\\right)$，求 $h$`, a: h, note: `提出 $x$ 的系数：$f\\left(${k}(${moved(h)})\\right)$` };
  }, 40),
  quiz('transform-point', '图象上的点的去向', POINT, 'tuple', (d) => {
    const [x, y, A, B, C, D] = [d.int(-5, 5), d.int(-5, 5), d.pick([1, 2, 3, -1, -2]), d.pick([1, 1, 2, 3, -1]), d.int(-5, 5), d.other(-6, 6)];
    const inner = sum([B, 'x'], [C, '']);
    return { q: `点 $(${B * x + C},${y})$ 在 $y=f(x)$ 的图象上，则 $y=${sum([A, `f(${inner})`], [D, ''])}$ 的图象必过哪个点？`, a: `(${x},${A * y + D})`, note: `令 $${inner}=${B * x + C}$，求横坐标；再把 $f$ 的值 ${y} 代入，求纵坐标` };
  }, 50),
  claims('transform-facts', '变换与式子', [
    ['$y=f(-x)$ 与 $y=f(x)$ 的图象关于 y 轴对称', true, '横坐标变为相反数'],
    ['$y=-f(x)$ 与 $y=f(x)$ 的图象关于 y 轴对称', false, '纵坐标变为相反数，关于 x 轴对称'],
    ['$y=f(x+2)$ 的图象由 $y=f(x)$ 的图象向右平移 2 个单位得到', false, '左加右减，是向左平移'],
    ['$y=f(2x)$ 的图象由 $y=f(x)$ 的图象把横坐标变为原来的 2 倍得到', false, '横坐标变为原来的 $\\frac{1}{2}$'],
    ['$y=3f(x)$ 与 $y=f(x)$ 的图象与 x 轴的交点相同', true, '$3f(x)=0$ 与 $f(x)=0$ 的解相同'],
    ['若 $f$ 的定义域为 $\\mathbb{R}$，则 $y=f(|x|)$ 是偶函数', true, '$|-x|=|x|$'],
    ['若 $f$ 的定义域为 $\\mathbb{R}$，则 $y=|f(x)|$ 是偶函数', false, '例如 $f(x)=x+1$'],
    ['$y=-f(-x)$ 与 $y=f(x)$ 的图象关于原点对称', true, '两个坐标都变为相反数'],
    ['先向右平移 1 再向上平移 2，与先向上平移 2 再向右平移 1，结果相同', true, '一个改横坐标，一个改纵坐标，互不影响'],
    ['先把纵坐标变为 2 倍再向上平移 3，与先向上平移 3 再把纵坐标变为 2 倍，结果相同', false, '$2f(x)+3$ 与 $2f(x)+6$'],
    ['$y=f(2x-6)$ 的图象由 $y=f(2x)$ 的图象向右平移 6 个单位得到', false, '$2x-6=2(x-3)$，平移 3 个单位'],
    ['若 $f$ 的值域为 $[0,1]$，则 $y=f(x-5)$ 的值域也为 $[0,1]$', true, '左右平移不改变值域'],
  ], 30),
]);
