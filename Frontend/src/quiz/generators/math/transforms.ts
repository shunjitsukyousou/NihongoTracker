import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, piTimes, sum, term, type Real } from '../tools';
import { claims, exp, factorial, from, IN_T, overPi, power, tuple } from './write';

const IN_S = '输入 s 的表达式。';
const IN_W = '输入 w 的表达式，w 表示 ω。';
const PI = '输入精确值，可以含 pi。';
/** The Fourier transform that all questions use. */
const TRANSFORM = '$\\hat{f}(w)=\\int_{-\\infty}^{\\infty}f(x)e^{-iwx}\\,\\mathrm{d}x$';
/** s with a shift: s-3, s+2, or s. */
const shifted = (a: number) => sum([1, 's'], [-a, '']);
const squared = (a: number) => (a ? `(${shifted(a)})^2` : 's^2');

export const fourier = group('fourier-series-topics', '傅里叶级数', [
  group('fourier-series', '傅里叶系数', [
    quiz('fourier-coefficient', '求系数', PI, 'value', (d) => {
      const [n, k, kind] = [d.int(1, 7), d.int(1, 4), d.int(0, 3)];
      const sign = n % 2 ? 1 : -1;
      const start = `$f$ 的周期为 $2\\pi$，在 $(-\\pi,\\pi)$ 上 `;
      if (kind === 0) return { q: `${start}$f(x)=${term(k, 'x')}$，求 $b_{${n}}$`, a: fr(2 * k * sign, n), note: '$b_n=\\frac{1}{\\pi}\\int_{-\\pi}^{\\pi}f(x)\\sin nx\\,\\mathrm{d}x$' };
      if (kind === 1) return { q: `${start}$f(x)=${term(k, 'x^2')}$，求 $a_{${n}}$`, a: fr(-4 * k * sign, n * n), note: '$a_n=\\frac{1}{\\pi}\\int_{-\\pi}^{\\pi}f(x)\\cos nx\\,\\mathrm{d}x$，分部积分两次' };
      if (kind === 2) return { q: `${start}$x<0$ 时 $f=-${k}$，$x>0$ 时 $f=${k}$，求 $b_{${n}}$`, a: n % 2 ? overPi(4 * k, n) : 0, note: '奇函数：$b_n=\\frac{2}{\\pi}\\int_0^{\\pi}k\\sin nx\\,\\mathrm{d}x$' };
      return { q: `${start}$f(x)=|x|$，求 $a_{${n}}$`, a: n % 2 ? overPi(-4, n * n) : 0, note: '偶函数：$a_n=\\frac{2}{\\pi}\\int_0^{\\pi}x\\cos nx\\,\\mathrm{d}x$' };
    }, 90),
    quiz('fourier-mean', '常数项', PI, 'value', (d) => {
      const [k, kind] = [d.int(1, 6), d.int(0, 2)];
      const start = `$f$ 的周期为 $2\\pi$，在 $(-\\pi,\\pi)$ 上 `;
      if (kind === 0) return { q: `${start}$f(x)=${term(k, 'x^2')}$，求它的傅里叶级数的常数项（平均值）`, a: `\\frac{${k === 1 ? '' : k}\\pi^2}{3}`, note: '$\\frac{1}{2\\pi}\\int_{-\\pi}^{\\pi}f\\,\\mathrm{d}x$' };
      if (kind === 1) return { q: `${start}$f(x)=${term(k, '|x|')}$，求它的傅里叶级数的常数项（平均值）`, a: piTimes(k, 2), note: '$\\frac{1}{2\\pi}\\int_{-\\pi}^{\\pi}f\\,\\mathrm{d}x$' };
      return { q: `${start}$x<0$ 时 $f=0$，$x>0$ 时 $f=${k}$，求它的傅里叶级数的常数项（平均值）`, a: fr(k, 2), note: '一半的时间为 $k$' };
    }, 35),
    quiz('fourier-parity', '奇偶与系数', '输入 1 只有正弦、2 只有余弦与常数、3 两者都有。', 'word', (d) => {
      const [rule, kind] = d.pick<[string, number]>([['x^3', 1], ['x^2', 2], ['|x|', 2], ['x+x^2', 3], ['x\\cos x', 1], ['e^x', 3], ['x\\sin x', 2], ['x^5-x', 1], ['1+x', 3], ['\\cosh x', 2]]);
      return { q: `$f(x)=${rule}$ 在 $(-\\pi,\\pi)$ 上的傅里叶级数有哪些项？`, a: [`${kind}`, ['只有正弦', '只有余弦与常数', '两者都有'][kind - 1]], note: '奇函数只有正弦，偶函数只有余弦与常数' };
    }, 20),
  ]),
  group('fourier-half-range', '奇延拓与偶延拓', [
    quiz('half-range-coefficient', '正弦级数与余弦级数', PI, 'value', (d) => {
      const [n, k, kind] = [d.int(1, 6), d.int(1, 5), d.int(0, 2)];
      if (kind === 0) return { q: `在 $(0,\\pi)$ 上 $${k}=\\sum b_n\\sin nx$，求 $b_{${n}}$`, a: n % 2 ? overPi(4 * k, n) : 0, note: '$b_n=\\frac{2}{\\pi}\\int_0^{\\pi}f(x)\\sin nx\\,\\mathrm{d}x$' };
      if (kind === 1) return { q: `在 $(0,\\pi)$ 上 $${term(k, 'x')}=\\sum b_n\\sin nx$，求 $b_{${n}}$`, a: fr(n % 2 ? 2 * k : -2 * k, n), note: '奇延拓就是 $kx$' };
      return { q: `在 $(0,\\pi)$ 上 $${term(k, 'x')}=\\frac{a_0}{2}+\\sum a_n\\cos nx$，求 $a_{${n}}$`, a: n % 2 ? overPi(-4 * k, n * n) : 0, note: '偶延拓就是 $k|x|$' };
    }, 75),
    claims('extension-facts', '延拓的性质', [
      ['正弦级数对应奇延拓', true, '正弦是奇函数'],
      ['余弦级数在 $(0,\\pi)$ 的端点处总有跳跃', false, '连续函数的偶延拓是连续的'],
      ['$f(x)=1$ 在 $(0,\\pi)$ 上的余弦级数只有常数项', true, '偶延拓是常数'],
      ['$f(x)=1$ 在 $(0,\\pi)$ 上的正弦级数在 $x=0$ 处的和为 1', false, '和为 0'],
      ['同一个函数在 $(0,L)$ 上可以有正弦级数与余弦级数', true, '它们在 $(0,L)$ 内的和相同'],
      ['两端温度为 0 的热方程用正弦级数', true, '正弦在两端为 0'],
      ['$f(0)\\ne0$ 时，正弦级数的系数约按 $\\frac{1}{n}$ 减小', true, '奇延拓有跳跃'],
    ], 30),
  ]),
  group('fourier-operations', '平移、求导与积分', [
    quiz('differentiate-series', '逐项求导与积分', '输入系数。', 'number', (d) => {
      const [n, p, k, isDerivative] = [d.int(2, 6), d.int(1, 3), d.int(1, 6), d.is()];
      const start = `$f(x)=\\sum_{n=1}^{\\infty}\\frac{${k}}{${power('n', p + 1)}}\\sin nx$，`;
      return isDerivative ? { q: `${start}求 $f'(x)$ 中 $\\cos ${n}x$ 的系数`, a: fr(k, n ** p), note: '$(\\sin nx)\'=n\\cos nx$' } : { q: `${start}求 $f$ 的原函数中 $\\cos ${n}x$ 的系数`, a: fr(-k, n ** (p + 2)), note: '$\\int\\sin nx\\,\\mathrm{d}x=-\\frac{1}{n}\\cos nx$' };
    }, 35),
    quiz('shift-series', '平移', '输入系数。', 'number', (d) => {
      const [n, k, isHalf] = [d.int(1, 7), d.int(1, 9), d.is()];
      if (isHalf) {
        const m = 2 * n;
        return { q: `$f(x)=\\sum b_n\\sin nx$，$b_{${m}}=${k}$，求 $f\\left(x+\\frac{\\pi}{2}\\right)$ 中 $\\sin ${m}x$ 的系数`, a: n % 2 ? -k : k, note: '$\\sin(mx+\\frac{m\\pi}{2})$' };
      }
      return { q: `$f(x)=\\sum b_n\\sin nx$，$b_{${n}}=${k}$，求 $f(x+\\pi)$ 中 $\\sin ${n === 1 ? '' : n}x$ 的系数`, a: n % 2 ? -k : k, note: '$\\sin(nx+n\\pi)=(-1)^n\\sin nx$' };
    }, 30),
    claims('operation-facts', '什么时候可以逐项运算', [
      ['傅里叶级数总可以逐项积分', true, '积分使系数更小'],
      ['有跳跃的函数的傅里叶级数可以逐项求导', false, '方波求导后的级数发散'],
      ['函数越光滑，系数趋于 0 越快', true, '每多一阶导数，多一个 $\\frac{1}{n}$'],
      ['有跳跃时，系数约按 $\\frac{1}{n}$ 减小', true, '例如方波'],
      ['连续但有折角时，系数约按 $\\frac{1}{n^2}$ 减小', true, '例如三角波'],
      ['平移改变 $a_n^2+b_n^2$', false, '只改变相位'],
      ['$f(x+\\pi)=-f(x)$ 时，只有奇数次的谐波', true, '偶数次的系数相消'],
    ], 25),
  ]),
  group('fourier-convergence', '收敛与吉布斯现象', [
    quiz('value-at-jump', '跳跃点处的和', NUMBER, 'number', (d) => {
      const [a, b] = [d.int(-9, 9), d.int(-9, 9)];
      return { q: `$f$ 的周期为 $2\\pi$，在 $(-\\pi,0)$ 上为 ${a}，在 $(0,\\pi)$ 上为 ${b}，它的傅里叶级数在 $x=${d.is() ? '0' : '\\pi'}$ 处的和是多少？`, a: fr(a + b, 2), note: '等于左右极限的平均值' };
    }, 20),
    quiz('value-at-end', '端点处的和', '输入精确值，可以含 e 或 pi。', 'value', (d) => {
      const [k, c, kind] = [d.int(1, 5), d.int(-5, 5), d.int(0, 2)];
      if (kind === 0) return { q: `$f$ 的周期为 $2\\pi$，在 $(-\\pi,\\pi)$ 上 $f(x)=${sum([k, 'x'], [c, ''])}$，求它的傅里叶级数在 $x=\\pi$ 处的和`, a: c, note: '$\\frac{f(\\pi^-)+f(-\\pi^+)}{2}$' };
      if (kind === 1) return { q: `$f$ 的周期为 $2\\pi$，在 $(-\\pi,\\pi)$ 上 $f(x)=${term(k, 'x^2')}$，求它的傅里叶级数在 $x=\\pi$ 处的和`, a: `${k === 1 ? '' : k}\\pi^2`, note: '周期延拓后是连续的' };
      return { q: `$f$ 的周期为 2，在 $(-1,1)$ 上 $f(x)=${exp(k)}$，求它的傅里叶级数在 $x=1$ 处的和`, a: `\\frac{${k === 1 ? 'e' : `e^{${k}}`}+e^{-${k}}}{2}`, note: '左右极限的平均值' };
    }, 35),
    claims('gibbs-facts', '吉布斯现象', [
      ['在跳跃点附近，部分和超出约为跳跃的 9%', true, '项数增加时也不消失'],
      ['取更多的项，超出的高度趋于 0', false, '只是位置越来越靠近跳跃点'],
      ['$f$ 连续且分段光滑时，傅里叶级数一致收敛', true, '系数的绝对值之和收敛'],
      ['有跳跃时，傅里叶级数不可能一致收敛', true, '一致收敛的极限是连续的'],
      ['平方可积的函数的部分和在均方意义下收敛', true, '误差的平方的积分趋于 0'],
      ['分段光滑的函数在连续点处，级数收敛到 $f(x)$', true, '狄利克雷定理'],
      ['傅里叶级数在每一点都收敛到 $f(x)$', false, '跳跃点处为平均值'],
    ], 25),
  ]),
  group('fourier-orthogonality', '正交基', [
    quiz('energy-of-polynomial', '三角多项式的能量', PI, 'value', (d) => {
      const [c, a, b, m, n] = [d.int(-3, 3), d.other(-5, 5), d.other(-5, 5), d.int(1, 3), d.int(4, 6)];
      return { q: `求 $\\int_{-\\pi}^{\\pi}(${sum([c, ''], [a, `\\cos ${term(m, 'x')}`], [b, `\\sin ${n}x`])})^2\\,\\mathrm{d}x$`, a: piTimes(2 * c * c + a * a + b * b), note: '不同的项正交；常数的平方乘以 $2\\pi$，其余乘以 $\\pi$' };
    }, 40),
    quiz('best-approximation', '最佳的系数', PI, 'value', (d) => {
      const [value, n] = [d.other(-9, 9), d.int(1, 9)];
      return { q: `$\\int_{-\\pi}^{\\pi}f(x)\\sin ${term(n, 'x')}\\,\\mathrm{d}x=${piTimes(value)}$，$c$ 为多少时 $\\int_{-\\pi}^{\\pi}(f(x)-c\\sin ${term(n, 'x')})^2\\,\\mathrm{d}x$ 最小？`, a: value, note: '投影：$c=\\frac{1}{\\pi}\\int f\\sin nx\\,\\mathrm{d}x=b_n$' };
    }, 30),
    claims('orthogonal-basis-facts', '正交关系', [
      ['$\\int_{-\\pi}^{\\pi}\\sin2x\\sin3x\\,\\mathrm{d}x=0$', true, '频率不同'],
      ['$\\int_{-\\pi}^{\\pi}\\cos^22x\\,\\mathrm{d}x=2\\pi$', false, '等于 $\\pi$'],
      ['$\\int_{-\\pi}^{\\pi}\\sin4x\\cos4x\\,\\mathrm{d}x=0$', true, '奇函数'],
      ['傅里叶部分和是最佳的均方逼近', true, '它是正交投影'],
      ['增加项数时，原来的系数要重新计算', false, '正交性使各系数互不影响'],
      ['$\\sin x$ 与 $\\sin2x$ 在 $[0,\\pi]$ 上正交', true, '积分为 0'],
      ['$\\sin x$ 与 $\\cos x$ 在 $\\left[0,\\frac{\\pi}{2}\\right]$ 上正交', false, '积分为 $\\frac{1}{2}$'],
    ], 20),
  ]),
  group('fourier-complex', '复数形式', [
    quiz('complex-coefficient', '化为复系数', '输入 c，形如 a+bi。', 'value', (d) => {
      const [a, b, n, isMinus] = [d.other(-9, 9), d.other(-9, 9), d.int(1, 6), d.is()];
      return { q: `$${sum([a, `\\cos ${term(n, 'x')}`], [b, `\\sin ${term(n, 'x')}`])}=\\sum c_ke^{ikx}$，求 $c_{${isMinus ? -n : n}}$`, a: sum([fr(a, 2), ''], [fr(isMinus ? b : -b, 2), 'i']), note: '$c_n=\\frac{a_n-ib_n}{2}$，$c_{-n}=\\overline{c_n}$' };
    }, 35),
    quiz('back-to-real', '化为实系数', '输入 a, b。', 'tuple', (d) => {
      const [p, q, n] = [d.other(-6, 6), d.other(-6, 6), d.int(1, 6)];
      return { q: `实函数的 $c_{${n}}=${sum([p, ''], [q, 'i'])}$，求 $\\cos ${term(n, 'x')}$ 与 $\\sin ${term(n, 'x')}$ 的系数 $a$、$b$`, a: tuple(2 * p, -2 * q), note: '$a_n=c_n+c_{-n}$，$b_n=i(c_n-c_{-n})$' };
    }, 35),
    claims('complex-series-facts', '复系数的性质', [
      ['$f$ 为实函数时，$c_{-n}=\\overline{c_n}$', true, '取共轭'],
      ['$c_0$ 是 $f$ 的平均值', true, '$\\frac{1}{2\\pi}\\int f\\,\\mathrm{d}x$'],
      ['实的偶函数的 $c_n$ 都是实数', true, '$b_n=0$'],
      ['实的奇函数的 $c_n$ 都是实数', false, '它们是纯虚数'],
      ['$f\'$ 的复系数为 $inc_n$', true, '$(e^{inx})\'=ine^{inx}$'],
      ['$f(x-a)$ 的复系数为 $e^{-ina}c_n$', true, '平移只改变相位'],
      ['$\\int_{-\\pi}^{\\pi}e^{imx}e^{inx}\\,\\mathrm{d}x=0$，当 $m\\ne n$', false, '$m=-n$ 时为 $2\\pi$，正交时要取共轭'],
    ], 25),
  ]),
  group('parseval', '帕塞瓦尔等式', [
    quiz('parseval-mean-square', '均方值', NUMBER, 'number', (d) => {
      const [c, a, b] = [d.int(-3, 3), d.other(-6, 6), d.other(-6, 6)];
      return { q: `求 $${sum([c, ''], [a, '\\cos x'], [b, '\\sin2x'])}$ 在一个周期上的均方值（平方的平均值）`, a: fr(a * a + b * b, 2).plus(c * c), note: '$\\frac{a_0^2}{4}+\\frac{1}{2}\\sum(a_n^2+b_n^2)$' };
    }, 35),
    quiz('parseval-sum', '用帕塞瓦尔等式求和', PI, 'value', (d) => {
      const [k, [text, a, note]] = [d.int(1, 9), d.pick<[string, (k: number) => string, string]>([
        ['\\frac{#}{n^2}', (value) => `\\frac{${value === 1 ? '' : value}\\pi^2}{6}`, '用 $f(x)=x$：$\\frac{1}{\\pi}\\int x^2\\,\\mathrm{d}x=\\sum\\frac{4}{n^2}$'],
        ['\\frac{#}{n^4}', (value) => `\\frac{${value === 1 ? '' : value}\\pi^4}{90}`, '用 $f(x)=x^2$'],
        ['\\frac{#}{(2n-1)^2}', (value) => `\\frac{${value === 1 ? '' : value}\\pi^2}{8}`, '用方波：$\\frac{16}{\\pi^2}\\sum\\frac{1}{(2n-1)^2}=2$'],
      ])];
      return { q: `求 $\\sum_{n=1}^{\\infty}${text.replace('#', `${k}`)}$`, a: a(k), note };
    }, 60),
  ]),
  group('fourier-response', '周期外力的响应', [
    quiz('response-coefficient', '响应的系数', '输入系数。', 'number', (d) => {
      for (;;) {
        const [k, n, b] = [d.int(2, 30), d.int(1, 6), d.other(-9, 9)];
        if (k !== n * n) return { q: `$x''+${k}x=\\sum b_n\\sin nt$，$b_{${n}}=${b}$，求稳态响应中 $\\sin ${term(n, 't')}$ 的系数`, a: fr(b, k - n * n), note: '$\\frac{b_n}{\\omega_0^2-n^2}$' };
      }
    }, 35),
    quiz('resonant-harmonic', '哪一项共振', '输入 n，没有共振时输入 0。', 'number', (d) => {
      const [n, off, onlyOdd] = [d.int(1, 7), d.is(0.25) ? 1 : 0, d.is()];
      const k = n * n + off;
      const isResonant = !off && (!onlyOdd || n % 2 === 1);
      return { q: `$x''+${k === 1 ? '' : k}x=f(t)$，$f$ 是周期为 $2\\pi$ 的${onlyOdd ? '方波，只有奇数次的谐波 $\\sin nt$' : '锯齿波，含所有的谐波 $\\sin nt$'}，第几个谐波产生共振？`, a: isResonant ? n : 0, note: '$n=\\omega_0$，并且外力含这个谐波' };
    }, 35),
  ]),
]);

export const laplace = group('laplace-transform-topics', '拉普拉斯变换', [
  group('laplace-transform', '基本的变换', [
    quiz('laplace-basic', '求拉普拉斯变换', IN_S, 'value', (d) => {
      const [a, n, k, kind] = [d.other(-6, 6), d.int(1, 4), d.int(1, 9), d.int(0, 3)];
      const size = Math.abs(a);
      if (kind === 0) return { q: `求 $${term(k, exp(a, 't'))}$ 的拉普拉斯变换`, a: `\\frac{${k}}{${shifted(a)}}`, note: '$\\mathcal{L}\\{e^{at}\\}=\\frac{1}{s-a}$' };
      if (kind === 1) return { q: `求 $${term(k, power('t', n))}$ 的拉普拉斯变换`, a: `\\frac{${k * factorial(n)}}{s^{${n + 1}}}`, note: '$\\mathcal{L}\\{t^n\\}=\\frac{n!}{s^{n+1}}$' };
      if (kind === 2) return { q: `求 $\\sin ${term(size, 't')}$ 的拉普拉斯变换`, a: `\\frac{${size}}{s^2+${size * size}}`, note: '$\\mathcal{L}\\{\\sin at\\}=\\frac{a}{s^2+a^2}$' };
      return { q: `求 $\\cos ${term(size, 't')}$ 的拉普拉斯变换`, a: `\\frac{s}{s^2+${size * size}}`, note: '$\\mathcal{L}\\{\\cos at\\}=\\frac{s}{s^2+a^2}$' };
    }, 25),
    quiz('laplace-sum', '线性组合的变换', IN_S, 'value', (d) => {
      const [p, q, a] = [d.other(-9, 9), d.other(-9, 9), d.other(-5, 5)];
      const sign = q < 0 ? '-' : '+';
      return { q: `求 $${sum([p, ''], [q, exp(a, 't')])}$ 的拉普拉斯变换`, a: `${p < 0 ? '-' : ''}\\frac{${Math.abs(p)}}{s}${sign}\\frac{${Math.abs(q)}}{${shifted(a)}}`, note: '变换是线性的，$\\mathcal{L}\\{1\\}=\\frac{1}{s}$' };
    }, 30),
  ]),
  group('laplace-rules', '平移与微分的规则', [
    quiz('s-shift', '乘以指数函数', IN_S, 'value', (d) => {
      const [a, b, n, kind] = [d.other(-5, 5), d.int(1, 5), d.int(1, 3), d.int(0, 2)];
      if (kind === 0) return { q: `求 $${exp(a, 't')}\\sin ${term(b, 't')}$ 的拉普拉斯变换`, a: `\\frac{${b}}{${squared(a)}+${b * b}}`, note: '$\\mathcal{L}\\{e^{at}f\\}=F(s-a)$' };
      if (kind === 1) return { q: `求 $${exp(a, 't')}\\cos ${term(b, 't')}$ 的拉普拉斯变换`, a: `\\frac{${shifted(a)}}{${squared(a)}+${b * b}}`, note: '$\\mathcal{L}\\{e^{at}f\\}=F(s-a)$，分子也要平移' };
      return { q: `求 $${power('t', n)}${exp(a, 't')}$ 的拉普拉斯变换`, a: `\\frac{${factorial(n)}}{(${shifted(a)})^{${n + 1}}}`, note: '$\\mathcal{L}\\{e^{at}f\\}=F(s-a)$' };
    }, 35),
    quiz('transform-of-derivative', '导数的变换', '输入 s、Y 的表达式。', 'value', (d) => {
      const [a, b, isSecond] = [d.int(-6, 6), d.int(-6, 6), d.is()];
      return isSecond ? { q: `$y(0)=${a}$，$y'(0)=${b}$，$\\mathcal{L}\\{y\\}=Y$，求 $\\mathcal{L}\\{y''\\}$`, a: sum([1, 's^2Y'], [-a, 's'], [-b, '']), note: '$s^2Y-sy(0)-y\'(0)$' } : { q: `$y(0)=${a}$，$\\mathcal{L}\\{y\\}=Y$，求 $\\mathcal{L}\\{y'\\}$`, a: sum([1, 'sY'], [-a, '']), note: '$sY-y(0)$' };
    }, 25),
    quiz('times-t', '乘以 t', IN_S, 'value', (d) => {
      const [a, isSine] = [d.int(1, 6), d.is()];
      return isSine ? { q: `求 $t\\sin ${term(a, 't')}$ 的拉普拉斯变换`, a: `\\frac{${term(2 * a, 's')}}{(s^2+${a * a})^2}`, note: '$\\mathcal{L}\\{tf\\}=-F\'(s)$' } : { q: `求 $t\\cos ${term(a, 't')}$ 的拉普拉斯变换`, a: `\\frac{s^2-${a * a}}{(s^2+${a * a})^2}`, note: '$\\mathcal{L}\\{tf\\}=-F\'(s)$' };
    }, 50),
  ]),
  group('inverse-laplace', '逆变换', [
    quiz('inverse-simple', '查表求逆变换', IN_T, 'value', (d) => {
      const [a, k, n, kind] = [d.int(1, 6), d.int(1, 9), d.int(1, 4), d.int(0, 3)];
      if (kind === 0) return { q: `求 $\\frac{${k}}{s+${a}}$ 的逆变换`, a: term(k, exp(-a, 't')), note: '$\\frac{1}{s-a}\\to e^{at}$' };
      if (kind === 1) return { q: `求 $\\frac{${k}}{s^{${n + 1}}}$ 的逆变换`, a: term(fr(k, factorial(n)), power('t', n)), note: '$\\frac{n!}{s^{n+1}}\\to t^n$' };
      if (kind === 2) return { q: `求 $\\frac{${k}}{s^2+${a * a}}$ 的逆变换`, a: term(fr(k, a), `\\sin ${term(a, 't')}`), note: '$\\frac{a}{s^2+a^2}\\to\\sin at$' };
      return { q: `求 $\\frac{${term(k, 's')}}{s^2+${a * a}}$ 的逆变换`, a: term(k, `\\cos ${term(a, 't')}`), note: '$\\frac{s}{s^2+a^2}\\to\\cos at$' };
    }, 30),
    quiz('inverse-partial', '先分成部分分式', IN_T, 'value', (d) => {
      const [[a, b], p, q] = [d.several(2, -5, 5), d.other(-5, 5), d.other(-5, 5)];
      const wave = sum([p, a ? exp(a, 't') : ''], [q, b ? exp(b, 't') : '']);
      return { q: `求 $\\frac{${sum([p + q, 's'], [-p * b - q * a, ''])}}{${from(a, 's')}${from(b, 's')}}$ 的逆变换`, a: wave, note: '写成 $\\frac{A}{s-a}+\\frac{B}{s-b}$' };
    }, 75),
    quiz('inverse-complete-square', '先配方', IN_T, 'value', (d) => {
      const [a, b, k] = [d.other(-4, 4), d.int(1, 5), d.int(1, 5)];
      return { q: `求 $\\frac{${k * b}}{${sum([1, 's^2'], [-2 * a, 's'], [a * a + b * b, ''])}}$ 的逆变换`, a: `${k === 1 ? '' : k}${exp(a, 't')}\\sin ${term(b, 't')}`, note: '分母写成 $(s-a)^2+b^2$' };
    }, 60),
  ]),
  group('laplace-initial-values', '用拉普拉斯变换解初值问题', [
    quiz('solve-for-transform', '求 Y(s)', IN_S, 'value', (d) => {
      const [p, q, a, b] = [d.int(-5, 5), d.other(-9, 9), d.int(-4, 4), d.other(-5, 5)];
      return { q: `$${sum([1, 'y\'\''], [p, 'y\''], [q, 'y'])}=0$，$y(0)=${a}$，$y'(0)=${b}$，求 $Y(s)$`, a: `\\frac{${sum([a, 's'], [b + p * a, ''])}}{${sum([1, 's^2'], [p, 's'], [q, ''])}}`, note: '$s^2Y-sy(0)-y\'(0)+p(sY-y(0))+qY=0$' };
    }, 50),
    quiz('solve-by-laplace', '求解', IN_T, 'value', (d) => {
      const [a, b, c] = [d.int(1, 4), d.int(1, 5), d.int(-4, 4)];
      // y' + ay = ab, y(0) = c.
      const wave = sum([b, ''], [c - b, exp(-a, 't')]);
      return { q: `用拉普拉斯变换解 $y'+${term(a, 'y')}=${a * b}$，$y(0)=${c}$，求 $y(t)$`, a: wave, note: '$Y=\\frac{y(0)}{s+a}+\\frac{ab}{s(s+a)}$' };
    }, 60),
    quiz('final-value', '初值与终值定理', NUMBER, 'number', (d) => {
      const [a, b, c, isInitial] = [d.int(1, 9), d.int(1, 9), d.int(1, 9), d.is()];
      return { q: `$F(s)=\\frac{${sum([a, 's'], [b, ''])}}{s(s+${c})}$，求 $${isInitial ? 'f(0^{+})' : '\\lim_{t\\to+\\infty}f(t)'}$`, a: isInitial ? a : fr(b, c), note: '$f(0^+)=\\lim_{s\\to\\infty}sF(s)$，$f(+\\infty)=\\lim_{s\\to0}sF(s)$' };
    }, 35),
  ]),
  group('step-functions', '阶跃函数与延迟', [
    quiz('transform-of-step', '延迟函数的变换', IN_S, 'value', (d) => {
      const [a, n, k, kind] = [d.int(1, 6), d.int(1, 3), d.int(1, 6), d.int(0, 2)];
      const delay = `e^{-${a === 1 ? '' : a}s}`;
      if (kind === 0) return { q: `$u$ 为单位阶跃函数，求 $${k === 1 ? '' : k}u(t-${a})$ 的拉普拉斯变换`, a: `\\frac{${k === 1 ? '' : k}${delay}}{s}`, note: '$\\mathcal{L}\\{u(t-a)\\}=\\frac{e^{-as}}{s}$' };
      if (kind === 1) return { q: `$u$ 为单位阶跃函数，求 $(t-${a})${n === 1 ? '' : `^{${n}}`}u(t-${a})$ 的拉普拉斯变换`, a: `\\frac{${factorial(n) === 1 ? '' : factorial(n)}${delay}}{s^{${n + 1}}}`, note: '$\\mathcal{L}\\{f(t-a)u(t-a)\\}=e^{-as}F(s)$' };
      return { q: `$u$ 为单位阶跃函数，求 $t\\,u(t-${a})$ 的拉普拉斯变换`, a: `${delay}\\left(\\frac{1}{s^2}+\\frac{${a}}{s}\\right)`, note: '先写成 $(t-a)+a$' };
    }, 45),
    quiz('inverse-with-delay', '带延迟的逆变换', NUMBER, 'number', (d) => {
      const [a, n, later] = [d.int(1, 5), d.int(1, 3), d.int(-1, 4)];
      const t = a + later;
      return { q: `$F(s)=\\frac{${n === 1 ? '' : factorial(n)}e^{-${a === 1 ? '' : a}s}}{s^{${n + 1}}}$，求 $f(${t})$`, a: later > 0 ? later ** n : 0, note: '$f(t)=(t-a)^nu(t-a)$，$t<a$ 时为 0' };
    }, 35),
    quiz('box-with-steps', '用阶跃函数写分段函数', '输入函数值。', 'number', (d) => {
      const [[a, b], k, m] = [d.several(2, 1, 8), d.other(-6, 6), d.other(-6, 6)];
      const t = d.pick([fr(2 * a - 1, 2), fr(a + b, 2), fr(2 * b + 1, 2)]);
      return { q: `$f(t)=${k === 1 ? '' : k === -1 ? '-' : k}u(t-${a})${m < 0 ? '-' : '+'}${Math.abs(m) === 1 ? '' : Math.abs(m)}u(t-${b})$，求 $f\\left(${t}\\right)$`, a: (t.value > a ? k : 0) + (t.value > b ? m : 0), note: '$t>a$ 时 $u(t-a)=1$，否则为 0' };
    }, 30),
  ]),
  group('delta-function', '狄拉克函数与冲激响应', [
    quiz('delta-sift', '筛选性质', NUMBER, 'number', (d) => {
      const [a, n, c, isOutside] = [d.int(1, 4), d.int(1, 3), d.int(-5, 5), d.is(0.25)];
      const high = isOutside ? a - 1 : a + 2;
      if (high === 0) return { q: `求 $\\int_0^3\\delta(t-1)(${sum([1, power('t', n)], [c, ''])})\\,\\mathrm{d}t$`, a: 1 + c, note: '$\\int\\delta(t-a)f(t)\\,\\mathrm{d}t=f(a)$' };
      return { q: `求 $\\int_0^{${high}}\\delta(t-${a})(${sum([1, power('t', n)], [c, ''])})\\,\\mathrm{d}t$`, a: isOutside ? 0 : a ** n + c, note: '$a$ 在区间内时为 $f(a)$，否则为 0' };
    }, 30),
    quiz('impulse-response', '冲激响应', IN_T, 'value', (d) => {
      const [[a, b], kind, w] = [d.several(2, 1, 5), d.int(0, 2), d.int(1, 6)];
      if (kind === 0) return { q: `$y'+${term(a, 'y')}=\\delta(t)$，$y=0$（$t<0$），求 $t>0$ 时的 $y$`, a: exp(-a, 't'), note: '$Y=\\frac{1}{s+a}$' };
      if (kind === 1) return { q: `$y''+${term(w * w, 'y')}=\\delta(t)$，$y=0$（$t<0$），求 $t>0$ 时的 $y$`, a: term(fr(1, w), `\\sin ${term(w, 't')}`), note: '$Y=\\frac{1}{s^2+\\omega^2}$' };
      return { q: `$y''+${a + b}y'+${a * b}y=\\delta(t)$，$y=0$（$t<0$），求 $t>0$ 时的 $y$`, a: b - a === 1 ? `${exp(-a, 't')}-${exp(-b, 't')}` : `\\frac{${exp(-a, 't')}-${exp(-b, 't')}}{${b - a}}`, note: '$Y=\\frac{1}{(s+a)(s+b)}$' };
    }, 60),
    claims('delta-facts', '狄拉克函数的性质', [
      ['$\\mathcal{L}\\{\\delta(t)\\}=1$', true, '筛选 $e^{-st}$ 在 0 处的值'],
      ['$\\delta$ 是阶跃函数 $u$ 的导数', true, '在广义的意义下'],
      ['$\\delta(t)$ 是普通的函数', false, '它是广义函数'],
      ['$\\delta(2t)=\\delta(t)$', false, '$\\delta(2t)=\\frac{1}{2}\\delta(t)$'],
      ['$\\mathcal{L}\\{\\delta(t-a)\\}=e^{-as}$（$a>0$）', true, '筛选性质'],
      ['冲激使速度突然改变 $\\frac{1}{m}$', true, '$mx\'\'=\\delta(t)$'],
      ['阶跃响应是冲激响应的积分', true, '$u$ 是 $\\delta$ 的积分'],
    ], 20),
  ]),
  group('convolution', '卷积', [
    quiz('convolve', '计算卷积', IN_T, 'value', (d) => {
      const [a, m, n, kind] = [d.other(-5, 5), d.int(0, 3), d.int(1, 3), d.int(0, 2)];
      if (kind === 0) return { q: `$(f*g)(t)=\\int_0^tf(r)g(t-r)\\,\\mathrm{d}r$，求 $1*${exp(a, 't')}$`, a: `\\frac{${exp(a, 't')}-1}{${a}}`, note: '$\\int_0^te^{ar}\\,\\mathrm{d}r$' };
      if (kind === 1) return { q: `$(f*g)(t)=\\int_0^tf(r)g(t-r)\\,\\mathrm{d}r$，求 $${power('t', m)}*${power('t', n)}$`, a: term(fr(factorial(m) * factorial(n), factorial(m + n + 1)), power('t', m + n + 1)), note: '$t^m*t^n=\\frac{m!\\,n!}{(m+n+1)!}t^{m+n+1}$' };
      return { q: `$(f*g)(t)=\\int_0^tf(r)g(t-r)\\,\\mathrm{d}r$，求 $${exp(a, 't')}*${exp(a, 't')}$`, a: `t${exp(a, 't')}`, note: '$e^{ar}e^{a(t-r)}=e^{at}$，与 $r$ 无关' };
    }, 50),
    quiz('convolution-transform', '卷积的变换', IN_S, 'value', (d) => {
      const [a, n] = [d.int(1, 6), d.int(1, 3)];
      return d.is() ? { q: `求 $${power('t', n)}*${exp(-a, 't')}$ 的拉普拉斯变换`, a: `\\frac{${factorial(n)}}{s^{${n + 1}}(s+${a})}`, note: '$\\mathcal{L}\\{f*g\\}=F(s)G(s)$' } : { q: `求 $\\sin ${term(a, 't')}*\\cos ${term(a, 't')}$ 的拉普拉斯变换`, a: `\\frac{${term(a, 's')}}{(s^2+${a * a})^2}`, note: '$\\mathcal{L}\\{f*g\\}=F(s)G(s)$' };
    }, 35),
    claims('convolution-facts', '卷积的性质', [
      ['$f*g=g*f$', true, '设 $r\\to t-r$'],
      ['$f*1=f$', false, '$f*1=\\int_0^tf$，而 $f*\\delta=f$'],
      ['$(f*g)*h=f*(g*h)$', true, '卷积有结合律'],
      ['$\\mathcal{L}\\{fg\\}=F(s)G(s)$', false, '乘积的变换不是变换的乘积'],
      ['零初值时，响应等于冲激响应与输入的卷积', true, '$Y=H(s)F(s)$'],
      ['$f*(g+h)=f*g+f*h$', true, '积分是线性的'],
      ['$1*1=1$', false, '$1*1=t$'],
    ], 20),
  ]),
  group('transfer-functions', '传递函数与极点', [
    quiz('find-poles', '求极点', '输入所有极点。', 'list', (d) => {
      const [[a, b], re, im, isComplex] = [d.several(2, -6, 6), d.int(-5, 5), d.int(1, 5), d.is()];
      const text = im === 1 ? 'i' : `${im}i`;
      return isComplex ? { q: `求 $H(s)=\\frac{1}{${sum([1, 's^2'], [-2 * re, 's'], [re * re + im * im, ''])}}$ 的极点`, a: re ? `${re}+${text},${re}-${text}` : `${text},-${text}`, note: '分母的零点' } : { q: `求 $H(s)=\\frac{s+10}{${sum([1, 's^2'], [-a - b, 's'], [a * b, ''])}}$ 的极点`, a: `${a},${b}`, note: '分母的零点' };
    }, 40),
    quiz('system-stable', '系统是否稳定', YES_NO, 'word', (d) => {
      const [p, q] = [d.int(-5, 6), d.other(-6, 9)];
      return { q: `$y''+py'+qy=f(t)$，$p=${p}$，$q=${q}$，系统稳定吗（极点的实部都为负）？`, a: yes(p > 0 && q > 0), note: '二阶时，当且仅当 $p>0$ 且 $q>0$' };
    }, 20),
    quiz('system-gain', '传递函数与增益', NUMBER, 'number', (d) => {
      const [k, p, q, c] = [d.int(1, 9), d.int(1, 9), d.int(1, 9), d.int(1, 9)];
      return { q: `$H(s)=\\frac{${k}}{s^2+${term(p, 's')}+${q}}$，输入为常数 ${c}，求稳态的输出`, a: fr(k * c, q), note: '稳态增益为 $H(0)$' };
    }, 25),
    claims('transfer-facts', '极点的意义', [
      ['传递函数是冲激响应的拉普拉斯变换', true, '$\\mathcal{L}\\{\\delta\\}=1$'],
      ['极点在左半平面时，系统稳定', true, '$e^{pt}\\to0$'],
      ['极点离虚轴越近，响应衰减得越快', false, '衰减得越慢'],
      ['极点的虚部给出振动的角频率', true, '$e^{(a+bi)t}$'],
      ['两个系统串联时，传递函数相加', false, '串联时相乘，并联时相加'],
      ['输入 $e^{i\\omega t}$ 的稳态响应为 $H(i\\omega)e^{i\\omega t}$', true, '稳定系统的频率响应'],
      ['传递函数依赖于初始条件', false, '它用零初值定义'],
    ], 25),
  ]),
]);

export const fourierTransforms = group('fourier-transform-topics', '傅里叶变换', [
  group('fourier-transform', '求傅里叶变换', [
    quiz('transform-of-decay', '常见的变换', IN_W, 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 2)];
      if (kind === 0) return { q: `${TRANSFORM}，求 $${exp(-a, '|x|')}$ 的变换`, a: `\\frac{${2 * a}}{w^2+${a * a}}`, note: '分成 $x<0$ 与 $x>0$ 两部分' };
      if (kind === 1) return { q: `${TRANSFORM}，$|x|<${a}$ 时 $f=1$，其余为 0，求 $f$ 的变换`, a: `\\frac{2\\sin(${term(a, 'w')})}{w}`, note: '$\\int_{-a}^ae^{-iwx}\\,\\mathrm{d}x$' };
      return { q: `${TRANSFORM}，$x>0$ 时 $f=${exp(-a)}$，其余为 0，求 $f$ 的变换`, a: `\\frac{1}{${a}+iw}`, note: '$\\int_0^{+\\infty}e^{-(a+iw)x}\\,\\mathrm{d}x$' };
    }, 50),
    quiz('transform-at-zero', '变换在 0 处的值', VALUE, 'value', (d) => {
      const [a, k, kind] = [d.int(1, 9), d.int(1, 6), d.int(0, 1)];
      return kind ? { q: `${TRANSFORM}，$|x|<${a}$ 时 $f=${k}$，其余为 0，求 $\\hat{f}(0)$`, a: 2 * a * k, note: '$\\hat{f}(0)=\\int f\\,\\mathrm{d}x$' } : { q: `${TRANSFORM}，$f=${term(k, exp(-a, '|x|'))}$，求 $\\hat{f}(0)$`, a: fr(2 * k, a), note: '$\\hat{f}(0)=\\int f\\,\\mathrm{d}x$' };
    }, 30),
    quiz('transform-of-gaussian', '高斯函数的变换', IN_W, 'value', (d) => {
      const a = d.int(1, 9);
      return { q: `${TRANSFORM}，求 $e^{-\\frac{x^2}{${2 * a}}}$ 的变换`, a: `\\sqrt{${2 * a}\\pi}e^{-\\frac{${a === 1 ? '' : a}w^2}{2}}`, note: '$e^{-bx^2}\\to\\sqrt{\\frac{\\pi}{b}}e^{-\\frac{w^2}{4b}}$' };
    }, 50),
  ]),
  group('fourier-transform-rules', '傅里叶变换的规则', [
    quiz('scaled-transform', '伸缩', IN_W, 'value', (d) => {
      const [a, b] = [d.int(2, 6), d.int(1, 5)];
      return { q: `$f$ 的变换为 $\\hat{f}(w)=\\frac{1}{w^2+${b}}$，求 $f(${a}x)$ 的变换`, a: `\\frac{${a}}{w^2+${a * a * b}}`, note: '$f(ax)\\to\\frac{1}{|a|}\\hat{f}\\left(\\frac{w}{a}\\right)$' };
    }, 35),
    quiz('derivative-transform', '求导与乘以 x', IN_W, 'value', (d) => {
      const [b, kind] = [d.int(1, 9), d.int(0, 2)];
      const start = `$f$ 的变换为 $\\hat{f}(w)=\\frac{1}{w^2+${b}}$，`;
      if (kind === 0) return { q: `${start}求 $f'$ 的变换`, a: `\\frac{iw}{w^2+${b}}`, note: '$f\'\\to iw\\hat{f}$' };
      if (kind === 1) return { q: `${start}求 $f''$ 的变换`, a: `-\\frac{w^2}{w^2+${b}}`, note: '$f\'\'\\to-w^2\\hat{f}$' };
      return { q: `${start}求 $xf(x)$ 的变换`, a: `-\\frac{2iw}{(w^2+${b})^2}`, note: '$xf\\to i\\hat{f}\'(w)$' };
    }, 40),
    claims('transform-rule-facts', '变换的性质', [
      ['$f(x-a)\\to e^{-iaw}\\hat{f}(w)$', true, '平移只改变相位'],
      ['平移改变 $|\\hat{f}(w)|$', false, '$|e^{-iaw}|=1$'],
      ['$e^{iax}f(x)\\to\\hat{f}(w-a)$', true, '调制使频谱平移'],
      ['$f$ 越窄，$\\hat{f}$ 越窄', false, '$f$ 越窄，$\\hat{f}$ 越宽'],
      ['$f$ 为实的偶函数时，$\\hat{f}$ 也是实的偶函数', true, '只剩余弦部分'],
      ['$f$ 为实函数时，$\\hat{f}(-w)=\\overline{\\hat{f}(w)}$', true, '取共轭'],
      ['求导使高频变弱', false, '乘以 $iw$，高频变强'],
    ], 25),
  ]),
  group('fourier-inversion', '逆变换与普朗歇尔定理', [
    quiz('plancherel', '用普朗歇尔定理求积分', PI, 'value', (d) => {
      const [a, isBox] = [d.int(1, 6), d.is()];
      return isBox ? { q: `$|x|<${a}$ 的矩形函数的变换为 $\\frac{2\\sin ${term(a, 'w')}}{w}$，求 $\\int_{-\\infty}^{\\infty}\\frac{\\sin^2${term(a, 'w')}}{w^2}\\,\\mathrm{d}w$`, a: piTimes(a), note: '$\\int|f|^2\\,\\mathrm{d}x=\\frac{1}{2\\pi}\\int|\\hat{f}|^2\\,\\mathrm{d}w$' } : { q: `$e^{-${a === 1 ? '' : a}|x|}$ 的变换为 $\\frac{${2 * a}}{w^2+${a * a}}$，求 $\\int_{-\\infty}^{\\infty}\\frac{\\mathrm{d}w}{(w^2+${a * a})^2}$`, a: piTimes(1, 2 * a ** 3), note: '$\\int|f|^2\\,\\mathrm{d}x=\\frac{1}{2\\pi}\\int|\\hat{f}|^2\\,\\mathrm{d}w$' };
    }, 60),
    quiz('inverse-at-point', '由变换求函数值', VALUE, 'value', (d) => {
      const [a, k] = [d.int(1, 6), d.int(1, 6)];
      return { q: `$\\hat{f}(w)=\\int f(x)e^{-iwx}\\,\\mathrm{d}x$，$|w|<${a}$ 时 $\\hat{f}=${piTimes(k)}$，其余为 0，求 $f(0)$`, a: k * a, note: '$f(0)=\\frac{1}{2\\pi}\\int\\hat{f}(w)\\,\\mathrm{d}w$' };
    }, 35),
    claims('inversion-facts', '逆变换的性质', [
      ['$f(x)=\\frac{1}{2\\pi}\\int\\hat{f}(w)e^{iwx}\\,\\mathrm{d}w$', true, '逆变换公式'],
      ['对 $f$ 作两次变换，得到 $2\\pi f(-x)$', true, '与逆变换只差符号与常数'],
      ['$\\frac{1}{1+x^2}$ 的变换为 $\\pi e^{-|w|}$', true, '由对偶性'],
      ['有跳跃的函数在跳跃点处，逆变换给出右极限', false, '给出左右极限的平均值'],
      ['变换保持能量（除以 $2\\pi$）', true, '普朗歇尔定理'],
      ['两个不同的连续可积函数可以有相同的变换', false, '变换是一一对应的'],
      ['$|\\hat{f}(w)|\\le\\int|f|\\,\\mathrm{d}x$', true, '$|e^{-iwx}|=1$'],
    ], 25),
  ]),
  group('fourier-convolution', '卷积与滤波', [
    quiz('gaussian-convolution', '高斯函数的卷积', '输入方差。', 'number', (d) => {
      const [a, b] = [d.int(1, 12), d.int(1, 12)];
      const isBack = d.is(0.3);
      return isBack ? { q: `方差为 ${a} 的高斯函数与另一个高斯函数的卷积的方差为 ${a + b}，求另一个的方差`, a: b, note: '指数中的 $w^2$ 相加' } : { q: `方差为 ${a} 与 ${b} 的两个高斯函数的卷积仍是高斯函数，求它的方差`, a: a + b, note: '变换相乘，指数中的 $w^2$ 相加' };
    }, 20),
    quiz('box-convolution', '矩形函数的卷积', '输入卷积在该点的值。', 'number', (d) => {
      const [a, b, x] = [d.int(1, 6), d.int(1, 6), d.int(0, 8)];
      // The overlap of the intervals [0, a] and [x-b, x].
      return { q: `$f$ 在 $[0,${a}]$ 上为 1，$g$ 在 $[0,${b}]$ 上为 1，其余为 0，求 $(f*g)(${x})$`, a: Math.max(0, Math.min(a, x) - Math.max(0, x - b)), note: '两个区间 $[0,a]$ 与 $[x-b,x]$ 重叠的长度' };
    }, 35),
    claims('filter-facts', '滤波器', [
      ['卷积的变换等于变换的乘积', true, '$\\widehat{f*g}=\\hat{f}\\hat{g}$'],
      ['低通滤波器使信号变得平滑', true, '去掉高频'],
      ['理想低通滤波器对应与 $\\frac{\\sin cx}{\\pi x}$ 卷积', true, '矩形函数的逆变换'],
      ['与高斯函数卷积是高通滤波', false, '高斯函数的变换使高频衰减，是低通'],
      ['乘积 $fg$ 的变换是变换的卷积除以 $2\\pi$', true, '对偶的结论'],
      ['求移动平均是一种低通滤波', true, '与矩形函数卷积'],
      ['线性时不变系统可以产生新的频率', false, '它只改变各频率的振幅与相位'],
    ], 25),
  ]),
  group('fourier-delta', '狄拉克函数与周期信号的变换', [
    quiz('delta-transform', '含狄拉克函数的变换', '输入 w=指定值时的变换。', 'value', (d) => {
      const [a, k, [w, value]] = [d.int(1, 5), d.int(1, 6), d.pick<[string, Real]>([['0', 1], ['\\pi', -1], ['2\\pi', 1]])];
      // e^{-iwa} at w = pi is (-1)^a. The two deltas at a and -a give 2cos(wa).
      const size = w === '\\pi' && a % 2 === 0 ? 1 : value;
      return { q: `${TRANSFORM}，$f=${k === 1 ? '' : k}\\left(\\delta(x-${a})+\\delta(x+${a})\\right)$，求 $\\hat{f}(${w})$`, a: fr(2 * k).times(size), note: '$\\delta(x-a)\\to e^{-iwa}$，两项之和为 $2\\cos wa$' };
    }, 40),
    quiz('line-spectrum', '周期信号的谱线', '输入所有谱线的角频率。', 'list', (d) => {
      const [[a, b], isProduct] = [d.several(2, 1, 9), d.is()];
      return isProduct ? { q: `$f(t)=\\cos ${term(a, 't')}\\cos ${term(b, 't')}$ 的傅里叶变换在哪些正的角频率处有谱线？`, a: `${b - a},${b + a}`, note: '积化和差：$\\frac{1}{2}(\\cos(a-b)t+\\cos(a+b)t)$' } : { q: `$f(t)=\\cos ${term(a, 't')}+\\sin ${term(b, 't')}$ 的傅里叶变换在哪些角频率处有谱线（正负都要）？`, a: `${a},-${a},${b},-${b}`, note: '$\\cos at$ 在 $\\pm a$ 处各有一条' };
    }, 30),
    claims('delta-transform-facts', '广义函数的变换', [
      ['$\\delta(x)$ 的变换为常数 1', true, '它含所有的频率'],
      ['常数 1 的变换为 $2\\pi\\delta(w)$', true, '只有频率 0'],
      ['$\\cos ax$ 的变换为 $\\pi(\\delta(w-a)+\\delta(w+a))$', true, '两条谱线'],
      ['$\\sin ax$ 的变换是实的', false, '它是纯虚的'],
      ['周期函数的变换只在离散的频率处不为 0', true, '谱线对应傅里叶系数'],
      ['间隔为 $p$ 的脉冲串的变换是间隔为 $p$ 的脉冲串', false, '间隔为 $\\frac{2\\pi}{p}$'],
      ['信号延迟后，谱线的位置改变', false, '只改变相位'],
    ], 25),
  ]),
  group('sampling-theorem', '采样定理与混叠', [
    quiz('nyquist-rate', '最低的采样频率', '输入频率（赫兹）。', 'number', (d) => {
      const [f, isBack] = [d.int(1, 40) * 50, d.is(0.4)];
      return isBack ? { q: `采样频率为 ${2 * f} 赫兹，能还原的信号的频率必须低于多少赫兹？`, a: f, note: '采样频率的一半' } : { q: `信号的最高频率为 ${f} 赫兹，采样频率必须高于多少赫兹？`, a: 2 * f, note: '最高频率的两倍' };
    }, 20),
    quiz('alias-frequency', '混叠后的频率', '输入频率（赫兹）。', 'number', (d) => {
      const [rate, f] = [d.int(5, 20) * 2, d.int(3, 60)];
      const left = f % rate;
      return { q: `以 ${rate} 赫兹对 ${f} 赫兹的余弦信号采样，看起来像多少赫兹（不大于 ${rate / 2}）？`, a: Math.min(left, rate - left), note: '$|f-kf_s|$，取 $k$ 使它不大于 $\\frac{f_s}{2}$' };
    }, 35),
    claims('sampling-facts', '采样的性质', [
      ['采样频率高于最高频率的两倍时，可以完全还原信号', true, '采样定理'],
      ['混叠后可以用滤波器还原原来的信号', false, '不同的频率已经无法区分'],
      ['采样前应先用低通滤波器', true, '它防止混叠'],
      ['采样使频谱周期地重复', true, '间隔为采样频率'],
      ['还原公式用 $\\frac{\\sin\\pi x}{\\pi x}$ 的平移之和', true, '理想低通滤波'],
      ['车轮在影片中倒转是混叠现象', true, '每秒的画面太少'],
      ['采样频率越高，混叠越严重', false, '越高越不容易混叠'],
    ], 20),
  ]),
  group('discrete-fourier', '离散傅里叶变换', [
    quiz('dft-four', '四点的变换', '输入 a+bi 的形式。', 'value', (d) => {
      const [x, k] = [Array.from({ length: 4 }, () => d.int(-4, 4)), d.int(0, 3)];
      // The powers of -i, as their real and imaginary parts.
      const turns = [[1, 0], [0, -1], [-1, 0], [0, 1]];
      const [re, im] = [0, 1].map((part) => x.reduce((all, value, j) => all + value * turns[(j * k) % 4][part], 0));
      return { q: `$X_k=\\sum_{j=0}^3x_je^{-\\frac{2\\pi ijk}{4}}$，$x=(${x})$，求 $X_{${k}}$`, a: sum([re, ''], [im, 'i']), note: '$e^{-\\frac{2\\pi i}{4}}=-i$' };
    }, 60),
    quiz('fft-steps', '快速傅里叶变换的步数', NUMBER, 'number', (d) => {
      const [p, kind] = [d.int(3, 12), d.int(0, 1)];
      const n = 2 ** p;
      return kind ? { q: `$n=${n}$ 点的快速傅里叶变换有几级？`, a: p, note: '$\\log_2n$ 级' } : { q: `$n=${n}$ 点的快速傅里叶变换约需 $\\frac{n}{2}\\log_2n$ 次乘法，是多少次？`, a: (n / 2) * p, note: '直接计算要 $n^2$ 次' };
    }, 30),
    claims('dft-facts', '离散变换的性质', [
      ['$X_0$ 是所有 $x_j$ 之和', true, '$e^0=1$'],
      ['傅里叶矩阵除以 $\\sqrt{n}$ 是酉矩阵', true, '列互相正交'],
      ['$x$ 为实数时，$X_{n-k}=\\overline{X_k}$', true, '取共轭'],
      ['$x=(1,0,0,0)$ 的变换为 $(1,1,1,1)$', true, '脉冲含所有的频率'],
      ['$x=(1,1,1,1)$ 的变换为 $(1,1,1,1)$', false, '为 $(4,0,0,0)$'],
      ['离散变换把循环卷积变为逐点的乘积', true, '它使循环矩阵对角化'],
      ['快速傅里叶变换得到的是近似值', false, '它与直接计算的结果相同，只是更快'],
    ], 25),
  ]),
  group('transforms-pde', '用变换解偏微分方程', [
    quiz('heat-transform', '热方程的变换', '输入 w、t 的表达式。', 'value', (d) => {
      const [k, kind] = [d.int(1, 9), d.int(0, 1)];
      if (kind) return { q: `$u_t=${term(k, 'u_{xx}')}$，$\\hat{u}(w,0)=1$，求 $\\hat{u}(w,t)$`, a: `e^{-${k === 1 ? '' : k}w^2t}`, note: '$\\hat{u}_t=-kw^2\\hat{u}$' };
      return { q: `$u_t+${term(k, 'u_x')}=0$，$\\hat{u}(w,0)=1$，求 $\\hat{u}(w,t)$`, a: `e^{-${k === 1 ? '' : k}iwt}`, note: '$\\hat{u}_t=-ikw\\hat{u}$，即平移' };
    }, 40),
    quiz('heat-kernel', '热核的宽度', NUMBER, 'number', (d) => {
      const [k, t, s] = [d.int(1, 6), d.int(1, 9), d.int(0, 9)];
      return { q: `$u_t=${term(k, 'u_{xx}')}$，初始为方差 ${s} 的高斯函数${s ? '' : '（即狄拉克函数）'}，求 $t=${t}$ 时的方差`, a: s + 2 * k * t, note: '热核的方差为 $2kt$，卷积时方差相加' };
    }, 35),
    claims('heat-kernel-facts', '热方程在整条直线上的解', [
      ['解是初始函数与热核的卷积', true, '变换相乘'],
      ['热核的总面积随时间减小', false, '热量守恒，面积总为 1'],
      ['热核在 $x=0$ 处的高度与 $\\frac{1}{\\sqrt{t}}$ 成正比', true, '$\\frac{1}{\\sqrt{4\\pi kt}}$'],
      ['热方程中，扰动以有限的速度传播', false, '$t>0$ 时处处不为 0'],
      ['波动方程的变换满足 $\\hat{u}_{tt}=-c^2w^2\\hat{u}$', true, '对每个 $w$ 是常微分方程'],
      ['变换把对 $x$ 的导数变为乘法', true, '所以偏微分方程变为常微分方程'],
      ['时间变为 4 倍时，热核的宽度变为 4 倍', false, '宽度与 $\\sqrt{t}$ 成正比，变为 2 倍'],
    ], 25),
  ]),
]);
