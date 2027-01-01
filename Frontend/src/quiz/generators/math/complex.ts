import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, isSquare, piTimes, poly, root, signed, sum, surd, type Dice, type Real } from '../tools';

const COMPLEX = '写成 a+bi 的形式。';
export type Pair = [number, number];
export const complexText = (re: Real, im: Real) => sum([re, ''], [im, 'i']);
export const z = ([re, im]: Pair) => complexText(re, im);
export const times = ([a, b]: Pair, [c, e]: Pair): Pair => [a * c - b * e, a * e + b * c];
const any = (d: Dice, size = 6): Pair => [d.other(-size, size), d.other(-size, size)];
export const power = (base: Pair, n: number) => Array.from({ length: n }).reduce<Pair>((result) => times(result, base), [1, 0]);
export const quotient = (top: Pair, below: Pair) => {
  const square = below[0] ** 2 + below[1] ** 2;
  const [re, im] = times(top, [below[0], -below[1]]);
  return complexText(fr(re, square), fr(im, square));
};
/** |z - a - bi| for a point. */
export const awayFrom = (re: number, im: number) => `|z${re ? signed(-re) : ''}${im ? signed(-im) : ''}i|`.replace(/([+-])1i/, '$1i');

/** The root of a number plus a whole number. */
const rootPlus = (square: number, more: number) => (isSquare(square) ? Math.sqrt(square) + more : `${root(square)}${signed(more)}`);

export const complex = group('complex-numbers', '复数', [
  group('complex-arithmetic', '四则运算', [
    quiz('complex-add', '加法与减法', COMPLEX, 'value', (d) => {
      const [a, b, isMinus] = [any(d, 9), any(d, 9), d.is()];
      return { q: `$(${z(a)})${isMinus ? '-' : '+'}(${z(b)})$`, a: z(isMinus ? [a[0] - b[0], a[1] - b[1]] : [a[0] + b[0], a[1] + b[1]]), note: '实部与虚部分别相加减' };
    }, 16),
    quiz('complex-times-i', '乘以 i', COMPLEX, 'value', (d) => {
      const [a, isMinus] = [any(d, 9), d.is()];
      return { q: `$${isMinus ? '-' : ''}i(${z(a)})$`, a: z(times(a, [0, isMinus ? -1 : 1])), note: '$i(a+bi)=-b+ai$' };
    }, 16),
    quiz('complex-multiply', '乘法', COMPLEX, 'value', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `$(${z(a)})(${z(b)})$`, a: z(times(a, b)), wrong: [z([a[0] * b[0] + a[1] * b[1], a[0] * b[1] + a[1] * b[0]]), z([a[0] * b[0], a[1] * b[1]]), z([a[0] * b[0] - a[1] * b[1], a[0] * b[1] - a[1] * b[0]])], note: '$(a+bi)(c+di)=(ac-bd)+(ad+bc)i$' };
    }, 45),
    quiz('complex-square', '平方', COMPLEX, 'value', (d) => {
      const a = any(d, 7);
      return { q: `$(${z(a)})^2$`, a: z(times(a, a)), wrong: [z([a[0] ** 2 + a[1] ** 2, 2 * a[0] * a[1]]), z([a[0] ** 2 - a[1] ** 2, a[0] * a[1]]), z([a[0] ** 2, a[1] ** 2]), z([a[0] ** 2 - a[1] ** 2, -2 * a[0] * a[1]])], note: '$(a+bi)^2=a^2-b^2+2abi$' };
    }),
    quiz('complex-real-part', '积的实部', NUMBER, 'number', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `求 $(${z(a)})(${z(b)})$ 的实部`, a: times(a, b)[0], wrong: [a[0] * b[0] + a[1] * b[1], a[0] * b[0], times(a, b)[1]], note: '$ac-bd$' };
    }, 20),
    quiz('complex-imaginary-part', '积的虚部', NUMBER, 'number', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `求 $(${z(a)})(${z(b)})$ 的虚部`, a: times(a, b)[1], wrong: [a[0] * b[1] - a[1] * b[0], a[1] * b[1], times(a, b)[0]], note: '$ad+bc$，不含 $i$' };
    }, 20),
  ]),
  group('complex-conjugates', '共轭与模', [
    quiz('complex-conjugate', '共轭复数', COMPLEX, 'value', (d) => {
      const a = any(d, 9);
      return { q: `求 $${d.is() ? z(a) : `${sum([a[1], 'i'], [a[0], ''])}`}$ 的共轭复数`, a: complexText(a[0], -a[1]), note: '只有虚部变号' };
    }, 12),
    quiz('complex-with-conjugate', '复数与其共轭相乘', NUMBER, 'number', (d) => {
      const a = any(d, 9);
      return { q: `$(${z(a)})(${complexText(a[0], -a[1])})$`, a: a[0] ** 2 + a[1] ** 2, note: '$z\\bar{z}=|z|^2=a^2+b^2$' };
    }, 16),
    quiz('complex-modulus', '模', VALUE, 'value', (d) => {
      const a = any(d, 9);
      return { q: `$|${z(a)}|$`, a: root(a[0] ** 2 + a[1] ** 2), wrong: [Math.abs(a[0]) + Math.abs(a[1]), a[0] ** 2 + a[1] ** 2, root(Math.abs(a[0] ** 2 - a[1] ** 2))], note: '$|a+bi|=\\sqrt{a^2+b^2}$' };
    }, 20),
    quiz('complex-modulus-product', '积与商的模', VALUE, 'value', (d) => {
      const [a, b, isQuotient] = [any(d, 5), any(d, 5), d.is()];
      const [m, n] = [a[0] ** 2 + a[1] ** 2, b[0] ** 2 + b[1] ** 2];
      return { q: isQuotient ? `$\\left|\\frac{${z(a)}}{${z(b)}}\\right|$` : `$|(${z(a)})(${z(b)})|$`, a: isQuotient ? surd(fr(1, n), m * n) : root(m * n), wrong: isQuotient ? [root(m * n), fr(m, n), surd(fr(1, m), m * n)] : [m * n, root(m + n), surd(fr(1, n), m * n)], note: '$|zw|=|z||w|$，$\\left|\\frac{z}{w}\\right|=\\frac{|z|}{|w|}$' };
    }, 45),
  ]),
  group('complex-division', '除法', [
    quiz('complex-divide-i', '除以 i', COMPLEX, 'value', (d) => {
      const a = any(d, 9);
      return { q: `$\\frac{${z(a)}}{i}$`, a: z(times(a, [0, -1])), note: '$\\frac{1}{i}=-i$' };
    }, 20),
    quiz('complex-reciprocal', '复数的倒数', COMPLEX, 'value', (d) => {
      const a = any(d, 5);
      return { q: `$\\frac{1}{${z(a)}}$`, a: quotient([1, 0], a), note: '$\\frac{1}{z}=\\frac{\\bar{z}}{|z|^2}$' };
    }),
    quiz('complex-divide', '商', COMPLEX, 'value', (d) => {
      const [a, b] = [any(d, 5), any(d, 3)];
      return { q: `$\\frac{${z(a)}}{${z(b)}}$`, a: quotient(a, b), note: '分子、分母同乘分母的共轭复数' };
    }, 60),
    quiz('complex-one-plus-i', '1+i 与 1-i 的商', COMPLEX, 'value', (d) => {
      const [text, result] = d.pick([['\\frac{1+i}{1-i}', 'i'], ['\\frac{1-i}{1+i}', '-i'], ['\\frac{2}{1+i}', '1-i'], ['\\frac{2}{1-i}', '1+i'], ['\\frac{2i}{1+i}', '1+i'], ['\\frac{2i}{1-i}', '-1+i'], ['\\frac{1}{i}', '-i']]);
      return { q: `$${text}$`, a: result, note: '$\\frac{1+i}{1-i}=i$，$(1+i)(1-i)=2$' };
    }, 16),
  ]),
  group('complex-powers', '乘方', [
    quiz('power-of-i', 'i 的幂', '输入 1、i、-1 或 -i。', 'value', (d) => {
      const n = d.int(3, 2030);
      return { q: `$i^{${n}}$`, a: ['1', 'i', '-1', '-i'][n % 4], note: '看指数除以 4 的余数：$i,-1,-i,1$' };
    }, 16),
    quiz('sum-powers-of-i', 'i 的幂之和', COMPLEX, 'value', (d) => {
      const n = d.int(5, 2030);
      return { q: `$i+i^2+i^3+\\cdots+i^{${n}}$`, a: ['0', 'i', '-1+i', '-1'][n % 4], note: '连续四个幂的和为 0' };
    }),
    quiz('one-plus-i-square', '1+i 与 1-i 的平方', COMPLEX, 'value', (d) => {
      const [k, s] = [d.int(1, 5), d.sign()];
      return { q: `$(${complexText(k, k * s)})^2$`, a: complexText(0, 2 * k * k * s), note: '$(1+i)^2=2i$，$(1-i)^2=-2i$' };
    }, 12),
    quiz('one-plus-i-power', '1+i 与 1-i 的高次幂', COMPLEX, 'value', (d) => {
      const [n, s] = [d.int(3, 12), d.sign()];
      return { q: `$(1${s > 0 ? '+' : '-'}i)^{${n}}$`, a: z(power([1, s], n)), note: '$(1\\pm i)^{2m}=(\\pm2i)^m$' };
    }, 30),
    quiz('cube-roots-of-one', '1 的立方根', NUMBER, 'number', (d) => {
      const n = d.int(4, 2030);
      return n % 3 === 2 || d.is(0.2)
        ? { q: `已知 $z^3=1$ 且 $z\\ne1$，求 $1+z+z^2+\\cdots+z^{${n - (n % 3) + 2}}$`, a: 0, note: '$1+z+z^2=0$，所以每连续三项的和为 0' }
        : { q: `已知 $z^3=1$ 且 $z\\ne1$，求 $1+z+z^2+\\cdots+z^{${n - (n % 3)}}$`, a: 1, note: '$1+z+z^2=0$，所以只剩最后一项 $z^{3m}=1$' };
    }),
  ]),
  group('complex-conditions', '实数与纯虚数', [
    quiz('real-condition', '复数为实数的条件', '输入 x 的所有值。', 'list', (d) => {
      const [p, q] = d.several(2, -6, 6);
      return { q: `$${sum([1, 'x'], [d.other(-9, 9), ''])}+(${poly([1, -p - q, p * q])})i$ 为实数`, a: `${p},\\,${q}`, note: '虚部为 0' };
    }, 45),
    quiz('imaginary-condition', '复数为纯虚数的条件', '输入 x。', 'number', (d) => {
      const [p, q, r] = d.shuffled(d.several(3, -5, 5));
      return { q: `$(${poly([1, -p - q, p * q])})+(${poly([1, -q - r, q * r])})i$ 为纯虚数`, a: p, note: '实部为 0，且虚部不为 0' };
    }, 60),
    quiz('product-imaginary', '积为纯虚数', '输入 a。', 'number', (d) => {
      const [m, n] = any(d, 5);
      return { q: `$(a+i)(${complexText(m, n)})$ 为纯虚数`, a: fr(n, m), note: '令 $ac-bd=0$' };
    }),
    quiz('equal-complex', '复数相等', '输入 x, y。', 'tuple', (d) => {
      // With -1, both equations are the same.
      const [x, y, k] = [d.int(-6, 6), d.int(-6, 6), d.other(-4, 4, -1)];
      return { q: `$(x+y)+(x${k > 0 ? '-' : '+'}${Math.abs(k) === 1 ? '' : Math.abs(k)}y)i=${complexText(x + y, x - k * y)}$`, a: `(${x},${y})`, note: '实部与虚部分别相等' };
    }, 60),
  ]),
  group('complex-equations', '方程', [
    quiz('complex-linear', '解关于 z 的方程', '解出 z，写成 a+bi 的形式。', 'value', (d) => {
      const [w, a, b] = [any(d, 4), any(d, 3), any(d, 5)];
      const right = times(w, a);
      return { q: `$(${z(a)})z${b[0] > 0 ? '+' : '-'}${Math.abs(b[0])}=${complexText(right[0] + b[0], right[1])}$`, a: z(w), wrong: [z([w[0], -w[1]]), z([-w[0], w[1]]), z(w[0] === w[1] ? [2 * w[0], w[1]] : [w[1], w[0]])], note: '先移项，再作除法' };
    }, 90),
    quiz('complex-shifted', '含平移的方程', '解出 z，写成 a+bi 的形式。', 'value', (d) => {
      const [w, a, m] = [any(d, 4), any(d, 3), d.other(-4, 4)];
      const right = times([w[0], w[1] + m], a);
      return { q: `$(z${m > 0 ? '+' : '-'}${Math.abs(m) === 1 ? '' : Math.abs(m)}i)(${z(a)})=${z(right)}$`, a: z(w), note: '先作除法，再移项' };
    }, 90),
    quiz('conjugate-equation', '含 z 与其共轭的方程', '解出 z，写成 a+bi 的形式。', 'value', (d) => {
      const [w, k] = [any(d, 6), d.int(2, 4)];
      return { q: `$${k}z+\\bar{z}=${complexText((k + 1) * w[0], (k - 1) * w[1])}$`, a: z(w), note: '设 $z=a+bi$，比较实部与虚部' };
    }, 60),
    quiz('complex-quadratic', '无实根的一元二次方程', '输入两个解，可以用 ±。', 'list', (d) => {
      const [a, b] = [d.other(-5, 5), d.int(1, 5)];
      return { q: `$${poly([1, -2 * a, a * a + b * b], 'z')}=0$`, a: `${a}\\pm ${b === 1 ? '' : b}i`, note: '$z=\\frac{-b\\pm i\\sqrt{4ac-b^2}}{2a}$' };
    }, 60),
    quiz('complex-root-pair', '另一个根', COMPLEX, 'value', (d) => {
      const a = any(d, 7);
      return { q: `$${z(a)}$ 是某实系数一元二次方程的一个根，求另一个根`, a: complexText(a[0], -a[1]), note: '实系数方程的虚根成对共轭' };
    }, 12),
    quiz('complex-root-factors', '由根求系数', '输入 p。', 'number', (d) => {
      const [a, b] = any(d, 6);
      const isSum = d.is();
      return isSum
        ? { q: `$${complexText(a, b)}$ 是方程 $x^2+px+q=0$（$p$，$q$ 为实数）的一个根，求 $p$`, a: -2 * a, note: '$z+\\bar{z}=2a=-p$' }
        : { q: `$${complexText(a, b)}$ 是方程 $x^2+qx+p=0$（$p$，$q$ 为实数）的一个根，求 $p$`, a: a * a + b * b, note: '$z\\bar{z}=a^2+b^2=p$' };
    }),
  ]),
  group('complex-plane', '复平面', [
    quiz('complex-quadrant', '复数对应点的象限', '对应的点在第几象限？输入 1、2、3 或 4。', 'number', (d) => {
      const [a, isTurned] = [any(d, 9), d.is()];
      const [re, im] = isTurned ? times(a, [0, 1]) : a;
      return { q: `$${isTurned ? `i(${z(a)})` : z(a)}$`, a: re > 0 ? (im > 0 ? 1 : 4) : im > 0 ? 2 : 3, note: '$a+bi$ 对应点 $(a,b)$' };
    }, 16),
    quiz('complex-argument', '辐角', '输入辐角，用 0 到 360 度之间的角度。', 'number', (d) => {
      const [text, angle] = d.pick<[string, number]>([['1+i', 45], ['-1+i', 135], ['-1-i', 225], ['1-i', 315], ['1+\\sqrt{3}i', 60], ['-1+\\sqrt{3}i', 120], ['\\sqrt{3}+i', 30], ['-\\sqrt{3}+i', 150], ['\\sqrt{3}-i', 330], ['-1-\\sqrt{3}i', 240], ['i', 90], ['-i', 270], ['-1', 180]]);
      const k = d.int(1, 3);
      return { q: `$${k === 1 ? text : `${k}(${text})`}$`, a: [`${angle}^\\circ`, angle, piTimes(angle, 180)], note: '$\\tan\\theta=\\frac{b}{a}$，并注意点所在的象限' };
    }, 20),
    quiz('complex-distance', '两复数对应点的距离', VALUE, 'value', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `求 $${z(a)}$ 与 $${z(b)}$ 对应点之间的距离`, a: root((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2), wrong: [root((a[0] + b[0]) ** 2 + (a[1] + b[1]) ** 2), (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])], note: '$|z-w|$' };
    }, 45),
    ...(['largest', 'smallest'] as const).map((which) =>
      quiz(`circle-${which}`, `到圆的${which === 'largest' ? '最大' : '最小'}距离`, VALUE, 'value', (d) => {
        const [r, a] = [d.int(1, 2), [d.pick([2, 3, 4, -2, -3, -4]), d.pick([2, 3, 4, -2, -3, -4])] as Pair];
        return { q: `已知 $|z|=${r}$，求 $${awayFrom(...a)}$ 的${which === 'largest' ? '最大值' : '最小值'}`, a: rootPlus(a[0] ** 2 + a[1] ** 2, which === 'largest' ? r : -r), note: `点到圆心的距离${which === 'largest' ? '加上' : '减去'}半径` };
      }, 45)),
    quiz('disk-inside', '到圆面的最小距离', VALUE, 'value', (d) => {
      const [r, a] = [d.int(2, 4), any(d, 4)];
      const square = a[0] ** 2 + a[1] ** 2;
      return { q: `已知 $|z|\\le${r}$，求 $${awayFrom(...a)}$ 的最小值`, a: square <= r * r ? 0 : rootPlus(square, -r), note: '点在圆面内时，距离为 0' };
    }, 45),
    quiz('complex-circle', '|z-w| = r 的半径', NUMBER, 'number', (d) => {
      const [a, r] = [any(d), d.int(1, 9)];
      return { q: `求圆 $${awayFrom(...a)}=${r}$ 的半径`, a: r, note: '$|z-w|=r$ 表示以 $w$ 为圆心、$r$ 为半径的圆' };
    }, 10),
    quiz('complex-circle-center', '|z-w| = r 的圆心', COMPLEX, 'value', (d) => {
      const [a, r] = [any(d), d.int(1, 9)];
      return { q: `求圆 $${awayFrom(...a)}=${r}$ 的圆心对应的复数`, a: z(a), note: '$|z-w|=r$ 表示以 $w$ 为圆心、$r$ 为半径的圆' };
    }, 16),
    quiz('complex-on-line', '根对应的点在直线上', '输入 m 的所有值。', 'list', (d) => {
      const [k, isSum] = [d.int(1, 6), d.is()];
      return { q: `虚数 $z$ 是方程 $x^2+mx+${2 * k * k}=0$（$m$ 为实数）的一个根，且 $z$ 对应的点在直线 $x${isSum ? '+' : '-'}y=0$ 上，求 $m$`, a: `\\pm${2 * k}`, note: '设 $z=t\\pm ti$，则 $z\\bar{z}=2t^2$，$m=-2t$' };
    }, 90),
    quiz('complex-is-real', '复数命题的真假', YES_NO, 'word', (d) => {
      const [text, isTrue] = d.pick<[string, boolean]>([
        ['z+\\bar{z}\\text{ 是实数}', true], ['z\\bar{z}\\text{ 是实数}', true], ['z^2\\ge0', false], ['|z|^2=z^2', false], ['|z|=|\\bar{z}|', true],
        ['\\text{若 }z=\\bar{z}\\text{，则 }z\\text{ 是实数}', true], ['\\text{若 }z^2<0\\text{，则 }z\\text{ 是纯虚数}', true], ['\\overline{zw}=\\bar{z}\\,\\bar{w}', true], ['|z+w|=|z|+|w|', false],
      ]);
      return { q: `对任意复数是否成立？$${text}$`, a: yes(isTrue), note: '$z\\bar{z}=|z|^2$，$z+\\bar{z}=2a$' };
    }, 20),
  ]),
]);
