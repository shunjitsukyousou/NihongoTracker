import { group, quiz, VALUE } from '../quiz';
import { fr, gcd, piTimes, surd, type Dice } from '../tools';
import { ANGLES, cartesian, complexPower, complexText } from './shapes';
import { claims } from './write';

/** The roots of complex numbers and the roots of unity. */

const ROOTS = '输入所有值，例如 2+i, -2-i。';
type Pair = [number, number];
/** A number with its argument as a part of pi, from 0 to 2. */
const SIDES: [text: string, n: number, d: number][] = [
  ['1', 0, 1], ['i', 1, 2], ['-1', 1, 1], ['-i', 3, 2], ['1+\\sqrt{3}i', 1, 3], ['-1+\\sqrt{3}i', 2, 3], ['-1-\\sqrt{3}i', 4, 3], ['1+i', 1, 4], ['-1+i', 3, 4], ['-1-i', 5, 4], ['\\sqrt{3}+i', 1, 6], ['-\\sqrt{3}+i', 5, 6],
];
const gauss = (d: Dice, size: number): Pair => [d.int(1, size), d.other(-size, size)];
/** Equations z^n = a, and the modulus of their solutions. */
const REAL: [n: number, a: number, r: number][] = [[3, 1, 1], [3, -1, 1], [3, 8, 2], [3, -8, 2], [3, 27, 3], [3, -27, 3], [3, 64, 4], [3, -64, 4], [4, 1, 1], [4, 16, 2], [4, 81, 3], [4, 256, 4]];
/** Four roots on the diagonals: z^4=-4k^4 has k(±1±i). */
const DIAGONAL: [a: number, k: number][] = [[-4, 1], [-64, 2], [-324, 3]];

/** The angle from ANGLES with this part of pi. */
function angleOf(n: number, d: number) {
  const turned = fr(n % (2 * d), d);
  const { n: top, d: below } = turned.value > 1 ? turned.minus(2) : turned;
  return ANGLES.find(([a, b]) => a === top && b === below)!;
}

export const complexRoots = group('complex-roots', '复数的方根与单位根', [
  quiz('square-roots-of', '复数的平方根', ROOTS, 'list', (d) => {
    const [a, b] = gauss(d, 5);
    const [re, im] = complexPower(a, b, 2);
    return { q: `求 $${complexText(re, im)}$ 的平方根`, a: `\\pm(${complexText(a, b)})`, note: `设 $(a+bi)^2=${complexText(re, im)}$：$a^2-b^2=${re}$，$2ab=${im}$，$a^2+b^2=${a * a + b * b}$（模）。$ab${im > 0 ? '>' : '<'}0$，所以 $a$、$b$ ${im > 0 ? '同号' : '异号'}` };
  }, 75),
  quiz('roots-of-real', '实数的所有方根', '输入所有复数解，例如 2, -1+sqrt(3)i, -1-sqrt(3)i。', 'list', (d) => {
    if (d.is(0.2)) {
      const [a, k] = d.pick(DIAGONAL);
      return { q: `求方程 $z^4=${a}$ 的所有复数解`, a: [[k, k], [-k, k], [-k, -k], [k, -k]].map(([x, y]) => complexText(x, y)).join(',\\,'), note: `模为 $\\sqrt[4]{${-a}}=\\sqrt{${2 * k * k}}$，辐角为 $\\frac{\\pi}{4}$，再每次加 $\\frac{\\pi}{2}$` };
    }
    const [n, a, r] = d.pick(REAL);
    const start = a < 0 ? 1 : 0;
    const roots = Array.from({ length: n }, (_, k) => cartesian(r, angleOf(start + 2 * k, n)));
    return { q: `求方程 $z^${n}=${a}$ 的所有复数解`, a: roots.join(',\\,'), note: `模为 ${r}，辐角为 $\\frac{${start ? '\\pi+' : ''}2k\\pi}{${n}}$，$k=${Array.from({ length: n }, (_, k) => k).join(',')}$，共 ${n} 个解` };
  }, 90),
  quiz('roots-modulus', '方根的模', VALUE, 'value', (d) => {
    const n = d.int(2, 4);
    const [a, b] = gauss(d, n === 2 ? 5 : 3);
    const [re, im] = complexPower(a, b, n);
    return { q: `$z^${n}=${complexText(re, im)}$，求 $|z|$`, a: surd(1, a * a + b * b), note: `$|z|^${n}=|${complexText(re, im)}|=\\sqrt{${re * re + im * im}}$` };
  }, 50),
  quiz('roots-arguments', '方根的辐角', '输入 [0, 2pi) 内的所有辐角，例如 pi/6, 7pi/6。', 'list', (d) => {
    const [n, r, [text, top, below]] = [d.int(2, 4), d.pick([1, 2, 3, 5]), d.pick(SIDES)];
    const all = Array.from({ length: n }, (_, k) => piTimes(top + 2 * k * below, n * below));
    return { q: `方程 $z^${n}=${r === 1 ? text : /^-?(?:i|1)$/.test(text) ? text.replace(/1|(?=i)/, `${r}`) : `${r}(${text})`}$ 的各个解的辐角是多少（在 $[0,2\\pi)$ 内）？`, a: all.join(',\\,'), note: `右边的辐角为 $${piTimes(top, below)}$，各解的辐角为它除以 ${n}，再每次加 $${piTimes(2, n)}$` };
  }, 75),
  quiz('other-fourth-roots', '由一个方根求其余的', '输入其余的三个，例如 1+2i, -2+i, -1-2i。', 'list', (d) => {
    const [a, b] = [d.other(-6, 6), d.other(-6, 6)];
    return { q: `$${complexText(a, b)}$ 是复数 $w$ 的一个四次方根，求 $w$ 的其余三个四次方根`, a: [complexText(-b, a), complexText(-a, -b), complexText(b, -a)].join(',\\,'), note: '四次单位根是 $1,i,-1,-i$，依次乘以 $i$，即每次旋转 $90^\\circ$' };
  }, 45),
  quiz('roots-polygon', '方根构成的正多边形', VALUE, 'value', (d) => {
    const [n, r, isArea] = [d.pick([3, 4, 6]), d.int(1, 5), d.is()];
    const side = { 3: surd(r, 3), 4: surd(r, 2), 6: `${r}` }[n]!;
    const area = { 3: surd(fr(3 * r * r, 4), 3), 4: `${2 * r * r}`, 6: surd(fr(3 * r * r, 2), 3) }[n]!;
    return { q: `方程 $z^${n}=${r ** n}$ 的 ${n} 个解在复平面上是一个正 ${n} 边形的顶点，求它的${isArea ? '面积' : '边长'}`, a: isArea ? area : side, note: `各解在半径为 ${r} 的圆上，相邻两个的辐角相差 $${piTimes(2, n)}$` };
  }, 60),
  quiz('unity-power-sum', '单位根的幂之和', '输入数值。', 'number', (d) => {
    const n = d.int(4, 12);
    const k = d.is(0.3) ? n * d.int(1, 3) : d.int(2, 30);
    return { q: `$\\omega=e^{\\frac{2\\pi i}{${n}}}$，求 $1+\\omega^{${k}}+\\omega^{${2 * k}}+\\cdots+\\omega^{${(n - 1) * k}}$（共 ${n} 项）`, a: k % n ? 0 : n, note: k % n ? `$\\omega^{${k}}\\ne1$，等比数列的和为 $\\frac{\\omega^{${n * k}}-1}{\\omega^{${k}}-1}=0$` : `${k} 是 ${n} 的倍数，每一项都是 1` };
  }, 45),
  quiz('unity-order', '单位根的最小次数', '输入最小的正整数 m。', 'number', (d) => {
    const n = d.pick([6, 8, 9, 10, 12, 15, 16, 18, 20, 24]);
    const k = d.int(2, n - 1);
    return { q: `$\\omega=e^{\\frac{2\\pi i}{${n}}}$，求使 $\\left(\\omega^{${k}}\\right)^m=1$ 的最小正整数 $m$`, a: n / gcd(n, k), note: `$${k}m$ 要是 ${n} 的倍数，$m=\\frac{${n}}{${gcd(n, k)}}$，其中 ${gcd(n, k)} 是 ${k} 与 ${n} 的最大公约数` };
  }, 40),
  claims('unity-facts', '方根与单位根的性质', [
    ['非零复数恰有 $n$ 个不同的 $n$ 次方根', true, '辐角依次相差 $\\frac{2\\pi}{n}$'],
    ['$n\\ge2$ 时，所有 $n$ 次单位根之和为 0', true, '等比数列的和，或由正多边形的对称性'],
    ['所有 $n$ 次单位根的模都是 1', true, '$|z|^n=1$'],
    ['$-1$ 是 $n$ 次单位根，当且仅当 $n$ 是奇数', false, '$(-1)^n=1$，$n$ 要是偶数'],
    ['三次单位根 $\\omega\\ne1$ 满足 $\\omega^2=\\bar{\\omega}$', true, '$\\omega\\cdot\\omega^2=1$，而 $\\frac{1}{\\omega}=\\bar{\\omega}$'],
    ['两个 $n$ 次单位根的积仍是 $n$ 次单位根', true, '$(zw)^n=z^nw^n=1$'],
    ['两个 $n$ 次单位根的和仍是 $n$ 次单位根', false, '例如 $1+1=2$'],
    ['方程 $z^3=8$ 只有一个复数解 $z=2$', false, '还有 $-1\\pm\\sqrt{3}i$'],
    ['$1+\\omega+\\omega^2=0$，其中 $\\omega=e^{\\frac{2\\pi i}{3}}$', true, '$\\omega^3=1$ 且 $\\omega\\ne1$'],
    ['每个四次单位根都是八次单位根', true, '$z^8=(z^4)^2=1$'],
    ['每个四次单位根都是六次单位根', false, '$i^6=-1$'],
    ['$w$ 的所有 $n$ 次方根，等于其中一个分别乘以各个 $n$ 次单位根', true, '比值的 $n$ 次方为 1'],
    ['$2+i$ 是 $3+4i$ 的平方根，所以 $2-i$ 也是', false, '另一个平方根是 $-2-i$'],
    ['$n$ 为偶数时，$n$ 次单位根中恰有两个实数', true, '$1$ 与 $-1$'],
  ], 30),
]);
