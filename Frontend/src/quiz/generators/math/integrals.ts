import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, INF, piTimes, poly, signed, sum, surd, term, type Fraction, type Real } from '../tools';
import { claims, exp, factorial, IN_X, integral, power } from './write';

const PI = '输入精确值，可以含 pi。';
/** The question for an integral with limits. `calculus.test.ts` reads this form and computes the integral again. */
const find = (low: Real | string, high: Real | string, inner: string) => `求 $${integral(low, high, inner)}$`;
/** The antiderivative of a polynomial that is 0 at 0. */
const raisedPoly = (factors: number[]) => [...factors.map((factor, place) => fr(factor, factors.length - place)), fr(0)];
const areaOf = (factors: number[], low: number, high: number) => {
  const at = (x: number) => raisedPoly(factors).reduce((all, factor) => all.times(x).plus(factor), fr(0));
  return at(high).minus(at(low));
};
/** The question for an antiderivative with a fixed constant. */
const antiderivative = (rule: string) => `$F'(x)=${rule}$，$F(0)=0$，求 $F(x)$`;
/** Products of odd or even numbers: 5!! is 15. */
const doubleFactorial = (n: number): number => (n <= 1 ? 1 : n * doubleFactorial(n - 2));
/** The integral of a power of the sine from 0 to pi/2, and whether it has the factor pi/2. */
const wallis = (n: number) => ({ value: fr(doubleFactorial(n - 1), doubleFactorial(n)), hasPi: n % 2 === 0 });
/** A logarithm with a factor. It is 0 for ln 1. */
const logarithm = (factor: Real, inside: Real) => term(fr(1).times(factor), `\\ln ${fr(1).times(inside).d === 1 ? inside : `\\left(${inside}\\right)`}`);

export const integrals = group('integrals', '积分', [
  group('definite-integral', '定积分的概念', [
    quiz('integral-as-area', '用面积求积分', VALUE, 'value', (d) => {
      const [kind, a, b, c] = [d.int(0, 2), d.int(1, 6), d.int(1, 4), d.int(1, 6)];
      if (kind === 0) return { q: find(-a, a, `\\sqrt{${a * a}-x^2}`), a: piTimes(a * a, 2), note: '半圆的面积' };
      if (kind === 1) return { q: find(0, a, `(${sum([b, 'x'], [c, ''])})`), a: fr(b * a * a + 2 * c * a, 2), note: '梯形的面积' };
      return { q: find(0, a + b, `|x-${a}|`), a: fr(a * a + b * b, 2), note: '两个三角形的面积之和' };
    }, 45),
    quiz('riemann-sum', '黎曼和', NUMBER, 'number', (d) => {
      const [n, h, a, isLeft] = [d.int(3, 5), d.int(1, 2), d.int(0, 2), d.is()];
      const points = Array.from({ length: n }, (_, place) => a + h * (place + Number(!isLeft)));
      return { q: `把 $[${a},${a + n * h}]$ 分成 ${n} 等份，取${isLeft ? '左' : '右'}端点，求 $f(x)=x^2$ 的黎曼和`, a: points.reduce((all, x) => all + x * x * h, 0), note: '$\\sum f(x_i)\\Delta x$' };
    }, 60),
    quiz('integral-properties', '积分的性质', NUMBER, 'number', (d) => {
      const [p, q, k, m, kind] = [d.other(-9, 9), d.other(-9, 9), d.int(2, 5), d.int(2, 5), d.int(0, 2)];
      const [one, other] = ['\\int_0^1f(x)\\,\\mathrm{d}x', '\\int_1^3f(x)\\,\\mathrm{d}x'];
      if (kind === 0) return { q: `$${one}=${p}$，$${other}=${q}$，求 $\\int_0^3f(x)\\,\\mathrm{d}x$`, a: p + q, note: '区间可以相加' };
      if (kind === 1) return { q: `$${one}=${p}$，$${other}=${q}$，求 $\\int_3^1${k}f(x)\\,\\mathrm{d}x$`, a: -k * q, note: '上下限交换时变号，常数可以提出' };
      return { q: `$${one}=${p}$，求 $\\int_0^1(${k}f(x)+${m})\\,\\mathrm{d}x$`, a: k * p + m, note: '积分是线性的' };
    }, 30),
  ]),
  group('antiderivatives', '原函数', [
    quiz('antiderivative-polynomial', '多项式的原函数', IN_X, 'value', (d) => {
      const f = [d.int(-3, 3) * 3, d.other(-5, 5) * 2, d.int(-9, 9)];
      return { q: antiderivative(poly(f)), a: poly(raisedPoly(f)), note: '$\\int x^n\\,\\mathrm{d}x=\\frac{x^{n+1}}{n+1}+C$，再由 $F(0)=0$ 定 $C$' };
    }, 35),
    quiz('antiderivative-special', '三角与指数的原函数', IN_X, 'value', (d) => {
      const [a, k, kind] = [d.int(1, 6), d.int(1, 6), d.int(0, 2)];
      const x = term(a, 'x');
      if (kind === 0) return { q: antiderivative(`${k === 1 ? '' : k}\\cos ${x}`), a: term(fr(k, a), `\\sin ${x}`), note: '$\\int\\cos ax\\,\\mathrm{d}x=\\frac{1}{a}\\sin ax+C$' };
      if (kind === 1) return { q: antiderivative(`${k === 1 ? '' : k}\\sin ${x}`), a: `${fr(k, a)}-${term(fr(k, a), `\\cos ${x}`)}`, note: '$\\int\\sin ax\\,\\mathrm{d}x=-\\frac{1}{a}\\cos ax+C$，再由 $F(0)=0$ 定 $C$' };
      return { q: antiderivative(term(k, exp(a))), a: `${term(fr(k, a), exp(a))}-${fr(k, a)}`, note: '$\\int e^{ax}\\,\\mathrm{d}x=\\frac{1}{a}e^{ax}+C$，再由 $F(0)=0$ 定 $C$' };
    }, 45),
    quiz('position-from-velocity', '由速度求位置', NUMBER, 'number', (d) => {
      const [a, b, s, t] = [d.other(-5, 5), d.int(-9, 9), d.int(-9, 9), d.int(1, 5)];
      return { q: `速度 $v(t)=${sum([2 * a, 't'], [b, ''])}$，$s(0)=${s}$，求 $s(${t})$`, a: a * t * t + b * t + s, note: '$s(t)=s(0)+\\int_0^tv\\,\\mathrm{d}t$' };
    }, 40),
  ]),
  group('fundamental-theorem', '微积分基本定理', [
    quiz('integrate-polynomial', '多项式的定积分', NUMBER, 'number', (d) => {
      const [f, [low, high]] = [[d.int(-3, 3), d.other(-4, 4), d.int(-5, 5)], d.several(2, -3, 4)];
      return { q: find(low, high, `(${poly(f)})`), a: areaOf(f, low, high), note: '$\\int_a^bf\\,\\mathrm{d}x=F(b)-F(a)$' };
    }, 60),
    quiz('derivative-of-integral', '变上限的积分', IN_X, 'value', (d) => {
      const [kind, n, k] = [d.int(0, 2), d.int(2, 5), d.int(1, 9)];
      const up = (m: number) => power('x', m);
      const [rule, at] = d.pick<[string, (m: number) => string]>([[`\\sqrt{t^2+${k}}`, (m) => `\\sqrt{${up(2 * m)}+${k}}`], [`\\frac{1}{t^4+${k}}`, (m) => `\\frac{1}{${up(4 * m)}+${k}}`], ['\\sin(t^2)', (m) => `\\sin(${up(2 * m)})`], ['e^{-t^2}', (m) => `e^{-${up(2 * m)}}`]]);
      if (kind === 0) return { q: `$G(x)=\\int_0^x${rule}\\,\\mathrm{d}t$，求 $G'(x)$`, a: at(1), note: '$\\frac{\\mathrm{d}}{\\mathrm{d}x}\\int_a^xf(t)\\,\\mathrm{d}t=f(x)$' };
      if (kind === 1) return { q: `$G(x)=\\int_x^{${k}}${rule}\\,\\mathrm{d}t$，求 $G'(x)$`, a: `-${at(1)}`, note: '交换上下限时变号' };
      return { q: `$G(x)=\\int_0^{x^{${n}}}${rule}\\,\\mathrm{d}t$，求 $G'(x)$`, a: `${n}${power('x', n - 1)}${at(n)}`, note: '用链式法则：$f(u)\\,u\'$' };
    }, 50),
    quiz('integrate-special', '三角、指数与倒数', VALUE, 'value', (d) => {
      const [a, b, kind] = [d.int(1, 5), d.int(2, 9), d.int(0, 3)];
      if (kind === 0) return { q: find(1, b, `\\frac{${a}}{x}`), a: term(a, `\\ln ${b}`), note: '$\\int\\frac{\\mathrm{d}x}{x}=\\ln|x|+C$' };
      if (kind === 1) return { q: find(0, `\\ln ${b}`, `${exp(a)}`), a: fr(b ** a - 1, a), note: '$e^{a\\ln b}=b^a$' };
      if (kind === 2) return { q: find(0, `\\frac{\\pi}{${2 * a}}`, `${b}\\cos ${term(a, 'x')}`), a: fr(b, a), note: '$\\int\\cos ax\\,\\mathrm{d}x=\\frac{1}{a}\\sin ax+C$' };
      return { q: find(0, piTimes(1, a), `${b}\\sin ${term(a, 'x')}`), a: fr(2 * b, a), note: '$\\int\\sin ax\\,\\mathrm{d}x=-\\frac{1}{a}\\cos ax+C$' };
    }, 45),
  ]),
  group('substitution', '换元积分法', [
    quiz('substitute-power', '幂的换元', NUMBER, 'number', (d) => {
      const [a, n, b] = [d.int(0, 3), d.int(2, 4), d.int(1, 2)];
      return { q: find(0, b, `x(${sum([1, 'x^2'], [a, ''])})^{${n}}`), a: fr((b * b + a) ** (n + 1) - a ** (n + 1), 2 * (n + 1)), note: '设 $u=x^2+a$，$\\mathrm{d}u=2x\\,\\mathrm{d}x$，上下限也要改变' };
    }, 75),
    quiz('substitute-exp', '指数的换元', '输入精确值，例如 (e^4-1)/2。', 'value', (d) => {
      const [k, b] = [d.int(1, 4), d.int(1, 3)];
      return { q: find(0, b, `x${exp(k, 'x^2')}`), a: `\\frac{e^{${k * b * b}}-1}{${2 * k}}`, note: '设 $u=kx^2$，$\\mathrm{d}u=2kx\\,\\mathrm{d}x$' };
    }, 60),
    quiz('substitute-log', '对数的换元', VALUE, 'value', (d) => {
      const [kind, a, b, n] = [d.int(0, 2), d.int(1, 9), d.int(1, 4), d.int(1, 4)];
      if (kind === 0) return { q: find(0, b, `\\frac{x}{x^2+${a}}`), a: logarithm(fr(1, 2), fr(b * b + a, a)), note: '$\\int\\frac{u\'}{u}\\,\\mathrm{d}x=\\ln|u|+C$' };
      if (kind === 1) return { q: find(1, b === 1 ? 'e' : `e^{${b}}`, `\\frac{${n === 1 ? '\\ln x' : `(\\ln x)^{${n}}`}}{x}`), a: fr(b ** (n + 1), n + 1), note: '设 $u=\\ln x$，$\\mathrm{d}u=\\frac{\\mathrm{d}x}{x}$' };
      return { q: find(0, '\\frac{\\pi}{2}', `\\frac{\\cos x}{${a}+\\sin x}`), a: logarithm(1, fr(a + 1, a)), note: '设 $u=a+\\sin x$' };
    }, 60),
    quiz('substitute-linear', '一次式的换元', NUMBER, 'number', (d) => {
      const [k, p, q] = [d.int(1, 4), ...d.several(2, 1, 4)];
      // Under the root, the values at both ends are squares.
      const [low, high] = [fr(p * p - 1, k), fr(q * q - 1, k)];
      return { q: find(low, high, `\\sqrt{${sum([k, 'x'], [1, ''])}}`), a: fr(2 * (q ** 3 - p ** 3), 3 * k), note: '设 $u=kx+1$，$\\mathrm{d}u=k\\,\\mathrm{d}x$' };
    }, 60),
  ]),
  group('area-between-curves', '曲线之间的面积', [
    quiz('area-parabola-line', '抛物线与直线', NUMBER, 'number', (d) => {
      const [[a, b], m] = [d.several(2, -4, 5), d.int(-3, 3)];
      return { q: `求 $y=${poly([1, m, 0])}$ 与 $y=${sum([a + b + m, 'x'], [-a * b, ''])}$ 围成的面积`, a: fr((b - a) ** 3, 6), note: '先求交点，再积分上方减下方。两交点相距 $h$ 时为 $\\frac{h^3}{6}$' };
    }, 90),
    quiz('area-two-powers', '两条幂函数曲线', NUMBER, 'number', (d) => {
      const [[m, n], a] = [d.several(2, 1, 6), d.int(1, 3)];
      return { q: `求 $y=${term(a, power('x', m))}$ 与 $y=${term(a, power('x', n))}$ 在第一象限围成的面积`, a: fr(a, m + 1).minus(fr(a, n + 1)), note: '交点在 $x=0$ 与 $x=1$，次数较低的在上方' };
    }, 50),
    quiz('area-by-y', '对 y 积分', NUMBER, 'number', (d) => {
      const [a, b] = d.several(2, -4, 5);
      return { q: `求 $x=y^2$ 与 $x=${sum([a + b, 'y'], [-a * b, ''])}$ 围成的面积`, a: fr((b - a) ** 3, 6), note: '对 $y$ 积分，右边的曲线减左边的曲线' };
    }, 90),
  ]),
  group('integral-average', '平均值', [
    quiz('average-value', '函数的平均值', NUMBER, 'number', (d) => {
      const [f, [low, high]] = [[d.int(-3, 3), d.other(-5, 5), d.int(-5, 5)], d.several(2, -3, 4)];
      return { q: `求 $f(x)=${poly(f)}$ 在 $[${low},${high}]$ 上的平均值`, a: areaOf(f, low, high).over(high - low), note: '$\\frac{1}{b-a}\\int_a^bf\\,\\mathrm{d}x$' };
    }, 60),
    quiz('mean-point-integral', '积分中值定理', '输入 c 的精确值。', 'value', (d) => {
      const b = d.int(1, 9);
      return { q: `$f(x)=x^2$ 在 $[0,${b}]$ 上，求 $c>0$，使 $f(c)$ 等于 $f$ 的平均值`, a: surd(fr(b, 3), 3), note: '$c^2=\\frac{1}{b}\\cdot\\frac{b^3}{3}$' };
    }, 50),
  ]),
  group('integration-by-parts', '分部积分法', [
    quiz('parts-exp', '幂与指数', '输入精确值，例如 (e^2+1)/4。', 'value', (d) => {
      const [a, b] = [d.int(1, 4), d.int(1, 3)];
      const n = a * b;
      return { q: find(0, b, `x${exp(a)}`), a: n === 1 ? '1' : `\\frac{${sum([n - 1, `e^{${n}}`], [1, ''])}}{${a * a}}`, note: '设 $u=x$，$\\mathrm{d}v=e^{ax}\\,\\mathrm{d}x$' };
    }, 90),
    quiz('parts-log', '幂与对数', '输入精确值，例如 (2e^3+1)/9。', 'value', (d) => {
      const n = d.int(0, 6) + 1;
      if (d.is()) return { q: find(1, 'e', `${n === 1 ? '' : power('x', n - 1)}\\ln x`), a: n === 1 ? '1' : `\\frac{${n - 1 === 1 ? '' : n - 1}e^{${n}}+1}{${n * n}}`, note: '设 $u=\\ln x$，$\\mathrm{d}v=x^n\\,\\mathrm{d}x$' };
      const b = d.int(2, 9);
      return { q: find(1, b, '\\ln x'), a: `${b}\\ln ${b}-${b - 1}`, note: '$\\int\\ln x\\,\\mathrm{d}x=x\\ln x-x+C$' };
    }, 75),
    quiz('parts-trig', '幂与三角函数', PI, 'value', (d) => {
      const [a, isSine, isHalf] = [d.int(1, 4), d.is(), d.is()];
      const x = term(a, 'x');
      // Values of (sin ax - ax cos ax)/a^2 and (cos ax + ax sin ax - 1)/a^2 at pi/a and pi/(2a).
      const answer = isSine ? (isHalf ? fr(1, a * a) : piTimes(1, a * a)) : isHalf ? `${piTimes(1, 2 * a * a)}-${fr(1, a * a)}` : fr(-2, a * a);
      return { q: find(0, piTimes(1, isHalf ? 2 * a : a), `x\\${isSine ? 'sin' : 'cos'} ${x}`), a: answer, note: '设 $u=x$，其余的部分为 $\\mathrm{d}v$' };
    }, 90),
  ]),
  group('partial-fractions', '有理函数的积分', [
    quiz('integrate-two-factors', '两个一次因式', '输入精确值，例如 ln(4/3)/2。', 'value', (d) => {
      const [[a, b], low, size] = [d.several(2, 1, 6), d.int(0, 2), d.int(1, 3)];
      const high = low + size;
      return { q: find(low, high, `\\frac{1}{(x+${a})(x+${b})}`), a: logarithm(fr(1, b - a), fr((high + a) * (low + b), (high + b) * (low + a))), note: '$\\frac{1}{(x+a)(x+b)}=\\frac{1}{b-a}\\left(\\frac{1}{x+a}-\\frac{1}{x+b}\\right)$' };
    }, 100),
    quiz('integrate-after-division', '先做除法', '输入精确值，例如 2-3ln(2)。', 'value', (d) => {
      const [a, b, size] = [d.int(1, 5), d.other(-5, 5), d.int(1, 4)];
      return { q: find(0, size, `\\frac{${sum([1, 'x'], [a + b, ''])}}{x+${a}}`), a: `${size}${b < 0 ? '-' : '+'}${logarithm(Math.abs(b), fr(size + a, a))}`, note: '$\\frac{x+c}{x+a}=1+\\frac{c-a}{x+a}$' };
    }, 75),
    quiz('integrate-double-factor', '重复的一次因式', '输入精确值，例如 2ln(3/2)-1/6。', 'value', (d) => {
      const [a, low, size] = [d.int(1, 5), d.int(0, 2), d.int(1, 3)];
      const high = low + size;
      const gap = fr(1, low + a).minus(fr(1, high + a));
      if (d.is()) {
        const [A, B] = [d.other(-4, 4), d.other(-6, 6)];
        return { q: find(low, high, `\\frac{${sum([A, 'x'], [A * a + B, ''])}}{(x+${a})^2}`), a: sum([1, logarithm(A, fr(high + a, low + a))], [gap.times(B), '']), note: `分子写成 $${A === 1 ? '' : A === -1 ? '-' : A}(x+${a})${signed(B)}$，即 $\\frac{${A}}{x+${a}}${B < 0 ? '-' : '+'}\\frac{${Math.abs(B)}}{(x+${a})^2}$` };
      }
      // 1/((x+b)(x+a)^2) for b = a+s is 1/(x+b) - 1/(x+a) + s/(x+a)^2, because s is 1 or -1.
      const s = a > 1 ? d.sign() : 1;
      const b = a + s;
      return { q: find(low, high, `\\frac{1}{(x+${b})(x+${a})^2}`), a: sum([1, logarithm(1, fr((high + b) * (low + a), (low + b) * (high + a)))], [gap.times(s), '']), note: `$\\frac{1}{(x+${b})(x+${a})^2}=\\frac{1}{x+${b}}-\\frac{1}{x+${a}}${s > 0 ? '+' : '-'}\\frac{1}{(x+${a})^2}$` };
    }, 120),
    quiz('integrate-quadratic', '不能分解的二次因式', '输入精确值，例如 ln(2)/2+pi/4。', 'value', (d) => {
      const [c, a, p, r] = [d.int(1, 4), d.int(1, 4), d.int(1, 6), d.int(1, 6)];
      if (d.is()) return { q: find(0, c, `\\frac{${sum([p, 'x'], [r, ''])}}{x^2+${c * c}}`), a: `${logarithm(fr(p, 2), 2)}+${piTimes(r, 4 * c)}`, note: '拆成两项：$\\int\\frac{x}{x^2+c^2}\\,\\mathrm{d}x=\\frac{1}{2}\\ln(x^2+c^2)+C$，$\\int\\frac{\\mathrm{d}x}{x^2+c^2}=\\frac{1}{c}\\arctan\\frac{x}{c}+C$' };
      // With a²+c² above, the parts are 1/(x+a) and (a-x)/(x²+c²).
      const size = a * a + c * c;
      return { q: find(0, c, `\\frac{${size}}{(x+${a})(x^2+${c * c})}`), a: `${a === c ? logarithm(fr(1, 2), 2) : `${logarithm(1, fr(a + c, a))}-${logarithm(fr(1, 2), 2)}`}+${piTimes(a, 4 * c)}`, note: `$\\frac{${size}}{(x+${a})(x^2+${c * c})}=\\frac{1}{x+${a}}+\\frac{${a}-x}{x^2+${c * c}}$` };
    }, 120),
    quiz('integrate-complete-square', '先配方再积分', PI, 'value', (d) => {
      const [h, c, isWhole] = [d.other(-5, 5), d.int(1, 5), d.is()];
      return { q: find(isWhole ? -h - c : -h, c - h, `\\frac{1}{${poly([1, 2 * h, h * h + c * c])}}`), a: piTimes(1, (isWhole ? 2 : 4) * c), note: `分母 $=(x${signed(h)})^2+${c * c}$，$\\int\\frac{\\mathrm{d}u}{u^2+c^2}=\\frac{1}{c}\\arctan\\frac{u}{c}+C$` };
    }, 75),
  ]),
  group('improper-integrals', '反常积分', [
    quiz('improper-value', '反常积分的值', NUMBER, 'number', (d) => {
      const [kind, p, a, b] = [d.int(0, 2), d.int(2, 6), d.int(1, 9), d.int(1, 3)];
      if (kind === 0) return { q: find(b, INF, `\\frac{${a}}{x^{${p}}}`), a: fr(a, (p - 1) * b ** (p - 1)), note: '$\\int_1^{+\\infty}\\frac{\\mathrm{d}x}{x^p}=\\frac{1}{p-1}$（$p>1$）' };
      if (kind === 1) return { q: find(0, INF, `${b === 1 ? '' : b}${exp(-a)}`), a: fr(b, a), note: '$\\int_0^{+\\infty}e^{-ax}\\,\\mathrm{d}x=\\frac{1}{a}$（$a>0$）' };
      return { q: find(0, a * a, '\\frac{1}{\\sqrt{x}}'), a: 2 * a, note: '$\\frac{1}{\\sqrt{x}}$ 在 0 处无界，先对 $[t,b]$ 积分，再令 $t\\to0^+$' };
    }, 45),
    quiz('improper-converges', '收敛还是发散', YES_NO, 'word', (d) => {
      const [p, q, isNear] = [d.int(1, 7), d.int(2, 4), d.is()];
      const power = fr(p, q);
      return { q: `$\\int_{${isNear ? 0 : 1}}^{${isNear ? 1 : INF}}\\frac{\\mathrm{d}x}{x^{${power}}}$ 收敛吗？`.replace('x^{1}', 'x'), a: yes(isNear ? power.value < 1 : power.value > 1), note: '在无穷远处要 $p>1$，在 0 附近要 $p<1$' };
    }, 25),
    claims('improper-facts', '反常积分的比较', [
      ['$\\int_1^{+\\infty}\\frac{\\mathrm{d}x}{x}$ 收敛', false, '$\\ln x\\to+\\infty$'],
      ['$\\int_0^{+\\infty}e^{-x^2}\\,\\mathrm{d}x$ 收敛', true, '$x\\ge1$ 时 $e^{-x^2}\\le e^{-x}$'],
      ['$\\int_1^{+\\infty}\\frac{\\mathrm{d}x}{x^2+1}$ 收敛', true, '小于 $\\frac{1}{x^2}$ 的积分'],
      ['$\\int_{-1}^1\\frac{\\mathrm{d}x}{x^2}=-2$', false, '在 0 处无界，积分发散'],
      ['$\\int_2^{+\\infty}\\frac{\\mathrm{d}x}{x\\ln x}$ 收敛', false, '$\\ln(\\ln x)\\to+\\infty$'],
      ['$\\int_2^{+\\infty}\\frac{\\mathrm{d}x}{x(\\ln x)^2}$ 收敛', true, '设 $u=\\ln x$，得 $\\int\\frac{\\mathrm{d}u}{u^2}$'],
      ['若 $f(x)\\to0$，则 $\\int_1^{+\\infty}f(x)\\,\\mathrm{d}x$ 收敛', false, '$\\frac{1}{x}$ 是反例'],
      ['$\\int_0^1\\ln x\\,\\mathrm{d}x$ 收敛', true, '它等于 $-1$'],
    ]),
  ]),
  group('trig-integrals', '三角函数的积分', [
    quiz('odd-power-trig', '奇数次幂', NUMBER, 'number', (d) => {
      const [m, isCubed] = [d.int(0, 5), d.is()];
      const [sine, value] = [m ? `\\sin^{${m}}x` : '', fr(1, m + 1)];
      return { q: find(0, '\\frac{\\pi}{2}', `${sine}${isCubed ? '\\cos^{3}x' : '\\cos x'}`), a: isCubed ? value.minus(fr(1, m + 3)) : value, note: '设 $u=\\sin x$，$\\cos^2x=1-\\sin^2x$' };
    }, 60),
    quiz('even-power-trig', '平方的积分', PI, 'value', (d) => {
      const [a, isSine, k] = [d.int(1, 6), d.is(), d.int(1, 3)];
      return { q: find(0, piTimes(k), `\\${isSine ? 'sin' : 'cos'}^{2}(${term(a, 'x')})`), a: piTimes(k, 2), note: '$\\sin^2x=\\frac{1-\\cos2x}{2}$，$\\cos^2x=\\frac{1+\\cos2x}{2}$' };
    }, 45),
    quiz('trig-orthogonality', '不同频率的乘积', PI, 'value', (d) => {
      const [m, other, [f, g]] = [d.int(1, 6), d.int(1, 6), d.pick([['sin', 'sin'], ['cos', 'cos'], ['sin', 'cos']])];
      const n = d.is(0.4) ? m : other;
      return { q: find('-\\pi', '\\pi', `\\${f}(${term(m, 'x')})\\${g}(${term(n, 'x')})`), a: m === n && f === g ? '\\pi' : 0, note: '频率不同，或者一个是正弦一个是余弦时，为 0；相同时为 $\\pi$' };
    }, 30),
  ]),
  group('trig-substitution', '三角换元', [
    quiz('substitute-sine', '含 a²-x²', PI, 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 3)];
      const inner = `${a * a}-x^2`;
      if (kind === 0) return { q: find(0, a, `\\sqrt{${inner}}`), a: piTimes(a * a, 4), note: '设 $x=a\\sin\\theta$，也可以看作四分之一圆' };
      if (kind === 1) return { q: find(0, fr(a, 2), `\\frac{1}{\\sqrt{${inner}}}`), a: piTimes(1, 6), note: '$\\int\\frac{\\mathrm{d}x}{\\sqrt{a^2-x^2}}=\\arcsin\\frac{x}{a}+C$' };
      if (kind === 2) return { q: find(0, a, `x^2\\sqrt{${inner}}`), a: piTimes(a ** 4, 16), note: '设 $x=a\\sin\\theta$，得 $a^4\\sin^2\\theta\\cos^2\\theta$' };
      return { q: find(0, fr(a, 2), `\\frac{1}{(${inner})\\sqrt{${inner}}}`), a: surd(fr(1, 3 * a * a), 3), note: '设 $x=a\\sin\\theta$，得 $\\frac{1}{a^2}\\tan\\theta$' };
    }, 90),
    quiz('substitute-tangent', '含 x²+a²', PI, 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 2)];
      if (kind === 0) return { q: find(0, a, `\\frac{1}{x^2+${a * a}}`), a: piTimes(1, 4 * a), note: '$\\int\\frac{\\mathrm{d}x}{x^2+a^2}=\\frac{1}{a}\\arctan\\frac{x}{a}+C$' };
      if (kind === 1) return { q: find(0, a, `\\frac{1}{(x^2+${a * a})\\sqrt{x^2+${a * a}}}`), a: surd(fr(1, 2 * a * a), 2), note: '设 $x=a\\tan\\theta$，得 $\\frac{1}{a^2}\\sin\\theta$' };
      return { q: find(0, a, `\\frac{1}{(x^2+${a * a})^2}`), a: `${piTimes(1, 8 * a ** 3)}+${fr(1, 4 * a ** 3)}`, note: '设 $x=a\\tan\\theta$，得 $\\frac{1}{a^3}\\cos^2\\theta$' };
    }, 90),
    quiz('substitute-secant', '含 x²-a²', '输入精确值，可以含 pi 与 ln。', 'value', (d) => {
      const [a, kind] = [d.int(1, 6), d.int(0, 3)];
      const root = `\\sqrt{x^2-${a * a}}`;
      if (kind === 0) return { q: find(a, 2 * a, `\\frac{${root}}{x}`), a: `${surd(a, 3)}-${piTimes(a, 3)}`, note: '设 $x=\\frac{a}{\\cos\\theta}$，得 $a\\int\\tan^2\\theta\\,\\mathrm{d}\\theta=a(\\tan\\theta-\\theta)$，$\\theta$ 从 0 到 $\\frac{\\pi}{3}$' };
      if (kind === 1) return { q: find(surd(a, 2), 2 * a, `\\frac{1}{x${root}}`), a: piTimes(1, 12 * a), note: '设 $x=\\frac{a}{\\cos\\theta}$，得 $\\frac{1}{a}\\int\\mathrm{d}\\theta$，$\\theta$ 从 $\\frac{\\pi}{4}$ 到 $\\frac{\\pi}{3}$' };
      if (kind === 2) return { q: find(a, 2 * a, `\\frac{1}{x^2${root}}`), a: surd(fr(1, 2 * a * a), 3), note: '设 $x=\\frac{a}{\\cos\\theta}$，得 $\\frac{1}{a^2}\\int\\cos\\theta\\,\\mathrm{d}\\theta$，$\\theta$ 从 0 到 $\\frac{\\pi}{3}$' };
      // At these x, both x and the root are in the ratio of a right triangle, so the logarithm has a fraction inside.
      const [[low, one], [high, other]] = d.pick<[[Fraction, Fraction], [Fraction, Fraction]]>([
        [[fr(5, 4), fr(2)], [fr(5, 3), fr(3)]], [[fr(5, 4), fr(2)], [fr(13, 5), fr(5)]], [[fr(5, 3), fr(3)], [fr(13, 5), fr(5)]], [[fr(1), fr(1)], [fr(5, 4), fr(2)]], [[fr(1), fr(1)], [fr(5, 3), fr(3)]],
      ]);
      return { q: find(low.times(a), high.times(a), `\\frac{1}{${root}}`), a: logarithm(1, other.over(one)), note: '$\\int\\frac{\\mathrm{d}x}{\\sqrt{x^2-a^2}}=\\ln\\left(x+\\sqrt{x^2-a^2}\\right)+C$' };
    }, 120),
  ]),
  group('reduction-formulas', '递推公式', [
    quiz('sine-power-integral', '正弦的 n 次幂', PI, 'value', (d) => {
      const [n, isSine] = [d.int(2, 9), d.is()];
      const { value, hasPi } = wallis(n);
      return { q: find(0, '\\frac{\\pi}{2}', `\\${isSine ? 'sin' : 'cos'}^{${n}}x`), a: hasPi ? piTimes(value.n, 2 * value.d) : value, note: '$I_n=\\frac{n-1}{n}I_{n-2}$，$I_0=\\frac{\\pi}{2}$，$I_1=1$' };
    }, 60),
    quiz('reduction-coefficient', '递推公式的系数', '输入 k。', 'number', (d) => {
      const [n, a, kind] = [d.int(3, 9), d.int(1, 4), d.int(0, 2)];
      if (kind === 0) return { q: `$I_n=\\int_0^1x^ne^x\\,\\mathrm{d}x$，$I_{${n}}=e-kI_{${n - 1}}$，求 $k$`, a: n, note: '分部积分一次：$\\int x^ne^x=x^ne^x-n\\int x^{n-1}e^x$' };
      if (kind === 1) return { q: `$I_n=\\int_1^e(\\ln x)^n\\,\\mathrm{d}x$，$I_{${n}}=e-kI_{${n - 1}}$，求 $k$`, a: n, note: '设 $u=(\\ln x)^n$，$\\mathrm{d}v=\\mathrm{d}x$' };
      return { q: `$I_n=\\int_0^{+\\infty}x^n${exp(-a)}\\,\\mathrm{d}x$，$I_{${n}}=kI_{${n - 1}}$，求 $k$`, a: fr(n, a), note: '分部积分一次，两端的值为 0' };
    }, 50),
  ]),
  group('gamma-function', '伽马函数', [
    quiz('gamma-value', '伽马函数的值', VALUE, 'value', (d) => {
      const n = d.int(1, 7);
      if (d.is()) return { q: `求 $\\Gamma(${n})$`, a: factorial(n - 1), note: '$\\Gamma(n)=(n-1)!$' };
      const m = d.int(1, 4);
      const value = fr(doubleFactorial(2 * m - 1), 2 ** m);
      return { q: `求 $\\Gamma\\left(${fr(2 * m + 1, 2)}\\right)$`, a: term(value, '\\sqrt{\\pi}'), note: '$\\Gamma(x+1)=x\\Gamma(x)$，$\\Gamma\\left(\\frac{1}{2}\\right)=\\sqrt{\\pi}$' };
    }, 40),
    quiz('gamma-integral', '用伽马函数求积分', NUMBER, 'number', (d) => {
      const [n, a] = [d.int(1, 5), d.int(1, 4)];
      return { q: find(0, INF, `${power('x', n)}${exp(-a)}`), a: fr(factorial(n), a ** (n + 1)), note: '$\\int_0^{+\\infty}x^ne^{-ax}\\,\\mathrm{d}x=\\frac{n!}{a^{n+1}}$' };
    }, 45),
  ]),
]);

export const integralUses = group('integral-uses', '积分的应用', [
  group('volume-revolution', '旋转体的体积', [
    quiz('disk-volume', '绕 x 轴（圆盘）', PI, 'value', (d) => {
      const [k, n, b] = [d.int(1, 3), d.int(1, 3), d.int(1, 2)];
      if (d.is(0.3)) return { q: `$y=\\sqrt{x}$ 与 $x$ 轴在 $0\\le x\\le${k + b}$ 之间的区域绕 $x$ 轴旋转，求体积`, a: piTimes((k + b) ** 2, 2), note: '$V=\\pi\\int y^2\\,\\mathrm{d}x$' };
      return { q: `$y=${term(k, power('x', n))}$ 与 $x$ 轴在 $0\\le x\\le${b}$ 之间的区域绕 $x$ 轴旋转，求体积`, a: piTimes(k * k * b ** (2 * n + 1), 2 * n + 1), note: '$V=\\pi\\int y^2\\,\\mathrm{d}x$' };
    }, 60),
    quiz('shell-volume', '绕 y 轴（柱壳）', PI, 'value', (d) => {
      const [k, n, b] = [d.int(1, 4), d.int(1, 4), d.int(1, 3)];
      return { q: `$y=${term(k, power('x', n))}$ 与 $x$ 轴在 $0\\le x\\le${b}$ 之间的区域绕 $y$ 轴旋转，求体积`, a: piTimes(2 * k * b ** (n + 2), n + 2), note: '$V=2\\pi\\int xy\\,\\mathrm{d}x$' };
    }, 60),
    quiz('washer-volume', '两条曲线之间（圆环）', PI, 'value', (d) => {
      const [m, n] = d.several(2, 1, 6);
      const value = fr(1, 2 * m + 1).minus(fr(1, 2 * n + 1));
      return { q: `$y=${power('x', m)}$ 与 $y=${power('x', n)}$ 在 $0\\le x\\le1$ 之间围成的区域绕 $x$ 轴旋转，求体积`, a: piTimes(value.n, value.d), note: '$V=\\pi\\int(R^2-r^2)\\,\\mathrm{d}x$' };
    }, 75),
    quiz('square-slices', '已知截面的体积', NUMBER, 'number', (d) => {
      const [r, [name, factor]] = [d.int(1, 6), d.pick<[string, Real]>([['正方形', 4], ['直角边在底面上的等腰直角三角形', 2]])];
      return { q: `立体的底面是半径为 ${r} 的圆，垂直于一条直径的截面都是${name}，求体积`, a: fr(4 * r ** 3, 3).times(factor), note: '截面的边长为 $2\\sqrt{r^2-x^2}$，再积分截面的面积' };
    }, 90),
  ]),
  group('integral-applications', '功、质量与质心', [
    quiz('spring-work', '弹簧的功', NUMBER, 'number', (d) => {
      const [k, [a, b]] = [d.int(1, 20) * 2, d.several(2, 0, 6)];
      return { q: `弹簧的劲度系数为 ${k}，把伸长量从 ${a} 增加到 ${b}，做功多少？`, a: (k * (b * b - a * a)) / 2, note: '$W=\\int_a^bkx\\,\\mathrm{d}x$' };
    }, 35),
    quiz('rod-center', '细杆的质心', '输入质心的坐标。', 'number', (d) => {
      const [L, a, b] = [d.int(1, 6), d.int(1, 5), d.int(0, 4)];
      // The density is ax+b.
      const [mass, moment] = [fr(a * L * L, 2).plus(b * L), fr(a * L ** 3, 3).plus(fr(b * L * L, 2))];
      return { q: `细杆在 $0\\le x\\le${L}$ 上，密度为 $${sum([a, 'x'], [b, ''])}$，求质心的坐标`, a: moment.over(mass), note: '$\\bar{x}=\\frac{\\int x\\rho\\,\\mathrm{d}x}{\\int\\rho\\,\\mathrm{d}x}$' };
    }, 75),
    quiz('region-centroid', '平面区域的形心', '输入形心的坐标 (x, y)。', 'tuple', (d) => {
      const [n, b] = [d.int(1, 4), d.int(1, 3)];
      return { q: `求 $y=${power('x', n)}$ 与 $x$ 轴在 $0\\le x\\le${b}$ 之间的区域的形心`, a: `(${fr((n + 1) * b, n + 2)},${fr((n + 1) * b ** n, 2 * (2 * n + 1))})`, note: '$\\bar{x}=\\frac{1}{S}\\int xy\\,\\mathrm{d}x$，$\\bar{y}=\\frac{1}{S}\\int\\frac{y^2}{2}\\,\\mathrm{d}x$' };
    }, 120),
    quiz('chain-lifting', '提起链条的功', NUMBER, 'number', (d) => {
      const [L, w, load] = [d.int(2, 12), d.int(1, 6), d.int(0, 10)];
      return { q: `长 ${L} 米的绳子每米重 ${w} 牛，${load ? `下端挂着重 ${load} 牛的物体，` : ''}从上端把它全部提起，做功多少焦？`, a: fr(w * L * L, 2).plus(load * L), note: '$W=\\int_0^Lwx\\,\\mathrm{d}x$，再加上物体的功' };
    }, 50),
  ]),
  group('curve-length', '弧长与旋转曲面', [
    quiz('length-of-curve', '曲线的长度', VALUE, 'value', (d) => {
      const q = d.int(2, 6);
      if (d.is(0.4)) {
        const [m, b] = [d.int(1, 5), d.int(1, 6)];
        return { q: `求 $y=${term(m, 'x')}$ 在 $0\\le x\\le${b}$ 上的长度`, a: surd(b, 1 + m * m), note: '$\\int\\sqrt{1+y\'^2}\\,\\mathrm{d}x$' };
      }
      return { q: `求 $y=\\frac{2}{3}x^{\\frac{3}{2}}$ 在 $0\\le x\\le${q * q - 1}$ 上的长度`, a: fr(2 * (q ** 3 - 1), 3), note: '$y\'=\\sqrt{x}$，$\\int\\sqrt{1+x}\\,\\mathrm{d}x$' };
    }, 75),
    quiz('catenary-length', '悬链线的长度', NUMBER, 'number', (d) => {
      const a = d.int(2, 12);
      return { q: `求 $y=\\cosh x$ 在 $0\\le x\\le\\ln ${a}$ 上的长度`, a: fr(a * a - 1, 2 * a), note: '$\\sqrt{1+\\sinh^2x}=\\cosh x$，所以长度为 $\\sinh(\\ln a)$' };
    }, 60),
    quiz('surface-of-revolution', '旋转曲面的面积', PI, 'value', (d) => {
      if (d.is()) {
        const [r, [a, b]] = [d.int(4, 9), d.several(2, -4, 4)];
        return { q: `$y=\\sqrt{${r * r}-x^2}$ 在 $${a}\\le x\\le${b}$ 上的一段绕 $x$ 轴旋转，求曲面的面积`, a: piTimes(2 * r * (b - a)), note: '$2\\pi\\int y\\sqrt{1+y\'^2}\\,\\mathrm{d}x$，球带的面积为 $2\\pi rh$' };
      }
      const [m, b] = [d.int(1, 4), d.int(1, 5)];
      return { q: `$y=${term(m, 'x')}$ 在 $0\\le x\\le${b}$ 上的一段绕 $x$ 轴旋转，求曲面的面积`, a: `${surd(m * b * b, 1 + m * m)}\\pi`, note: '$2\\pi\\int y\\sqrt{1+y\'^2}\\,\\mathrm{d}x$' };
    }, 75),
  ]),
  group('parametric-calculus', '参数曲线的微积分', [
    quiz('parametric-slope', '参数曲线的斜率', NUMBER, 'number', (d) => {
      const [a, b, c, e, t] = [d.int(1, 3), d.int(0, 4), d.int(1, 3), d.other(-6, 6), d.int(1, 3)];
      return { q: `$x=${sum([a, 't^2'], [b, 't'])}$，$y=${sum([c, 't^3'], [e, 't'])}$，求 $t=${t}$ 处切线的斜率`, a: fr(3 * c * t * t + e, 2 * a * t + b), note: '$\\frac{\\mathrm{d}y}{\\mathrm{d}x}=\\frac{y\'(t)}{x\'(t)}$' };
    }, 45),
    quiz('parametric-length', '参数曲线的长度', PI, 'value', (d) => {
      const [a, n, kind] = [d.int(1, 6), d.int(1, 3), d.int(0, 2)];
      if (kind === 0) return { q: `求 $x=${term(a, '\\cos t')}$，$y=${term(a, '\\sin t')}$（$0\\le t\\le${piTimes(1, n)}$）的长度`, a: piTimes(a, n), note: '$\\int\\sqrt{x\'^2+y\'^2}\\,\\mathrm{d}t$' };
      if (kind === 1) return { q: `求旋轮线 $x=${a === 1 ? '' : a}(t-\\sin t)$，$y=${a === 1 ? '' : a}(1-\\cos t)$ 一拱（$0\\le t\\le2\\pi$）的长度`, a: 8 * a, note: '$x\'^2+y\'^2=4a^2\\sin^2\\frac{t}{2}$' };
      return { q: `求 $x=${3 * a}t^2$，$y=${2 * a}t^3$（$0\\le t\\le\\sqrt{${(n + 1) ** 2 - 1}}$）的长度`, a: 2 * a * ((n + 1) ** 3 - 1), note: '$x\'^2+y\'^2=36a^2t^2(1+t^2)$' };
    }, 75),
    quiz('parametric-area', '参数曲线围成的面积', PI, 'value', (d) => {
      const [a, b] = [d.int(1, 9), d.int(1, 9)];
      if (d.is(0.3)) return { q: `求旋轮线 $x=${a === 1 ? '' : a}(t-\\sin t)$，$y=${a === 1 ? '' : a}(1-\\cos t)$ 一拱与 $x$ 轴围成的面积`, a: piTimes(3 * a * a), note: '$\\int_0^{2\\pi}y\\,x\'\\,\\mathrm{d}t=a^2\\int(1-\\cos t)^2\\,\\mathrm{d}t$' };
      return { q: `求 $x=${term(a, '\\cos t')}$，$y=${term(b, '\\sin t')}$ 围成的面积`, a: piTimes(a * b), note: '椭圆的面积 $\\pi ab$' };
    }, 45),
  ]),
  group('polar-calculus', '极坐标的微积分', [
    quiz('polar-area', '极坐标曲线的面积', PI, 'value', (d) => {
      const [a, n, kind] = [d.int(1, 6), d.int(2, 7), d.int(0, 3)];
      const note = '$S=\\frac{1}{2}\\int\\rho^2\\,\\mathrm{d}\\theta$';
      if (kind === 0) return { q: `求心形线 $\\rho=${a === 1 ? '' : a}(1+\\cos\\theta)$ 围成的面积`, a: piTimes(3 * a * a, 2), note };
      if (kind === 1) return { q: `求 $\\rho=${term(a, `\\sin${n}\\theta`)}$ 的所有花瓣的面积之和`, a: piTimes(a * a, n % 2 ? 4 : 2), note: `${note}，$n$ 为奇数时 $0\\le\\theta\\le\\pi$ 已画完` };
      if (kind === 2) return { q: `求 $\\rho=${term(2 * a, '\\cos\\theta')}$ 围成的面积`, a: piTimes(a * a), note: `${note}，它是半径为 $a$ 的圆` };
      return { q: `求 $\\rho=${term(a, '\\theta')}$（$0\\le\\theta\\le\\pi$）与极轴围成的面积`, a: `\\frac{${a * a === 1 ? '' : a * a}\\pi^3}{6}`, note };
    }, 75),
    quiz('polar-length', '极坐标曲线的长度', VALUE, 'value', (d) => {
      const [a, isHeart, n] = [d.int(1, 9), d.is(), d.int(1, 4)];
      if (isHeart) return { q: `求心形线 $\\rho=${a === 1 ? '' : a}(1+\\cos\\theta)$ 的全长`, a: 8 * a, note: '$\\int\\sqrt{\\rho^2+\\rho\'^2}\\,\\mathrm{d}\\theta$，根号内为 $4a^2\\cos^2\\frac{\\theta}{2}$' };
      return { q: `求 $\\rho=${a === 1 ? '' : a}e^{\\theta}$（$0\\le\\theta\\le\\ln ${n + 1}$）的长度`, a: surd(a * n, 2), note: '$\\sqrt{\\rho^2+\\rho\'^2}=\\sqrt{2}\\rho$' };
    }, 60),
  ]),
]);
