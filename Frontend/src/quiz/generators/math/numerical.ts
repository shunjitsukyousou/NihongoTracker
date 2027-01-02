import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, rootOf, signed, sum, term, type Dice, type Fraction } from '../tools';
import { claims, decimal, det2, dot, from, IN_X, matrix, multiply, power, some, tuple, vector } from './write';

const pair = (x: number, y: number | string) => `(${x},${y})`;
const points = (x: number[], y: (number | string)[]) => x.map((value, place) => `$${pair(value, y[place])}$`).join('、');
const system = (rows: number[][], right: number[]) => `$${matrix(rows)}x=${matrix(right.map((value) => [value]))}$`;
/** A matrix where each number of the diagonal is larger than the rest of its row. */
function dominant(d: Dice) {
  const [b, c] = [d.other(-3, 3), d.other(-3, 3)];
  return [[Math.abs(b) + d.int(1, 3), b], [c, Math.abs(c) + d.int(1, 3)]];
}
const at = (factors: number[], x: number) => factors.reduce((all, factor) => all * x + factor, 0);

export const rootFinding = group('numerical-basics', '误差与方程求根', [
  group('floating-point', '浮点数与舍入', [
    quiz('round-digits', '有效数字', '输入舍入后的数。', 'number', (d) => {
      const [value, digits] = [d.int(10001, 99999), d.int(2, 4)];
      const size = 10 ** (5 - digits);
      return { q: `把 ${value / 1000} 舍入到 ${digits} 位有效数字`, a: decimal((Math.round(value / size) * size) / 1000, 3), note: '从第一个不为 0 的数字数起' };
    }, 20),
    quiz('float-spacing', '浮点数的间隔', '输入精确值，例如 2^(-3)。', 'value', (d) => {
      const [t, e] = [d.int(4, 10), d.int(0, 6)];
      return { q: `尾数有 ${t} 位二进制小数（$1.b_1b_2\\cdots b_{${t}}\\times2^e$），求 $2^{${e}}$ 与下一个更大的浮点数之差`, a: `2^{${e - t}}`, note: '间隔为 $2^{e-t}$，随数的大小增加' };
    }, 30),
    claims('floating-facts', '舍入误差', [
      ['双精度约有 16 位十进制有效数字', true, '$2^{-52}\\approx2.2\\times10^{-16}$'],
      ['浮点数中，$0.1+0.2$ 恰好等于 0.3', false, '这些数在二进制中都不能精确表示'],
      ['两个相近的数相减会失去有效数字', true, '相减的抵消'],
      ['浮点数的加法满足结合律', false, '舍入的次序影响结果'],
      ['$x$ 很大时，$\\sqrt{x+1}-\\sqrt{x}$ 改写为 $\\frac{1}{\\sqrt{x+1}+\\sqrt{x}}$ 更准确', true, '避免相减'],
      ['$x$ 很小时，直接计算 $1-\\cos x$ 很准确', false, '用 $2\\sin^2\\frac{x}{2}$'],
      ['浮点数在 0 附近更密', true, '间隔与大小成正比'],
      ['$2^{-3}$ 可以用浮点数精确表示', true, '2 的幂'],
    ], 25),
  ]),
  group('error-analysis', '误差分析', [
    quiz('relative-error-value', '绝对误差与相对误差', '输入分数或小数。', 'number', (d) => {
      const [x, off, isRelative] = [d.int(4, 50), d.other(-3, 3), d.is(0.7)];
      return { q: `真值为 ${x}，近似值为 ${decimal(x + off / 10)}，求${isRelative ? '相对' : '绝对'}误差（取正值）`, a: isRelative ? fr(Math.abs(off), 10 * x) : Math.abs(off) / 10, note: '相对误差 $\\frac{|\\hat{x}-x|}{|x|}$' };
    }, 20),
    quiz('function-condition', '条件数', '输入 $\\left|\\frac{xf\'(x)}{f(x)}\\right|$。', 'number', (d) => {
      const [n, a, kind] = [d.int(2, 9), d.int(2, 12), d.int(0, 2)];
      if (kind === 0) return { q: `求 $f(x)=${power('x', n)}$ 的相对条件数`, a: n, note: '相对误差放大 $n$ 倍' };
      if (kind === 1) return { q: `求 $f(x)=e^x$ 在 $x=${a}$ 处的相对条件数`, a, note: '$\\left|\\frac{xe^x}{e^x}\\right|=|x|$' };
      return { q: `求 $f(x)=x-${a}$ 在 $x=${a + n}$ 处的相对条件数`, a: fr(a + n, n), note: '$\\left|\\frac{x}{x-a}\\right|$，$x$ 接近 $a$ 时很大' };
    }, 35),
    claims('stability-facts', '截断误差与稳定性', [
      ['截断误差来自用有限的步骤代替无限的过程', true, '例如只取级数的前几项'],
      ['问题的条件数与所用的算法无关', true, '它是问题本身的性质'],
      ['好的算法可以使病态问题的结果准确', false, '输入的误差仍被放大'],
      ['稳定的算法不会使误差大大增加', true, '这就是稳定的意义'],
      ['步长越小，数值微分的总误差总是越小', false, '舍入误差随 $\\frac{1}{h}$ 增加'],
      ['向后误差小，说明结果是一个相近问题的精确解', true, '向后稳定'],
      ['总误差只有舍入误差', false, '还有截断误差与数据的误差'],
    ], 25),
  ]),
  group('convergence-order', '收敛的阶', [
    quiz('order-from-errors', '由误差求阶', '输入阶 p。', 'number', (d) => {
      const [p, k, c] = [d.int(1, 5), d.pick([2, 3, 10]), d.int(1, 9)];
      return { q: `步长变为 $\\frac{1}{${k}}$ 时，误差从 $${c}\\times10^{-3}$ 变为原来的 $\\frac{1}{${k ** p}}$，求方法的阶`, a: p, note: '$e\\approx Ch^p$' };
    }, 20),
    quiz('digits-per-step', '线性收敛与二次收敛', NUMBER, 'number', (d) => {
      const [n, isQuadratic] = [d.int(2, 5), d.is()];
      const c = d.pick([2, 10]);
      if (isQuadratic) return { q: `$e_{n+1}=e_n^2$，$e_0=10^{-1}$，第 ${n} 步的误差为 $10^{-k}$，求 $k$`, a: 2 ** n, note: '每步正确的位数加倍' };
      return { q: `$e_{n+1}=\\frac{1}{${c}}e_n$，$e_0=1$，求第 ${n} 步的误差`, a: fr(1, c ** n), note: '每步乘以同一个数' };
    }, 30),
  ]),
  group('bisection', '二分法', [
    quiz('bisection-steps', '需要的步数', '输入最少的步数。', 'number', (d) => {
      const [width, n] = [d.int(1, 4), d.int(3, 12)];
      return { q: `在长为 ${2 ** width} 的区间上用二分法，要使区间长度不大于 $2^{-${n}}$，最少要几步？`, a: width + n, note: '每步长度减半' };
    }, 30),
    quiz('bisection-interval', '走几步后的区间', '输入区间的两端。', 'tuple', (d) => {
      for (;;) {
        const [c, steps] = [d.int(2, 60), d.int(2, 3)];
        const low = Math.floor(Math.sqrt(c));
        if (low * low === c) continue;
        let [a, b] = [fr(low), fr(low + 1)];
        for (let step = 0; step < steps; step += 1) {
          const middle = a.plus(b).over(2);
          if (middle.value ** 2 < c) a = middle;
          else b = middle;
        }
        return { q: `用二分法解 $x^2=${c}$，从 $[${low},${low + 1}]$ 开始，${steps} 步后的区间是什么？`, a: tuple(a, b), note: '取中点，保留两端异号的一半' };
      }
    }, 60),
    claims('bisection-facts', '二分法的性质', [
      ['二分法要求两端的函数值异号', true, '由介值定理保证有根'],
      ['函数连续且两端异号时，二分法总是收敛', true, '区间每步减半'],
      ['二分法是二次收敛的', false, '它是线性收敛，比为 $\\frac{1}{2}$'],
      ['二分法能找到 $x^2=0$ 的根', false, '两端不异号'],
      ['二分法需要导数', false, '只要函数值的符号'],
      ['大约每 10 步增加 3 位小数', true, '$2^{10}\\approx10^3$'],
      ['区间内有三个根时，二分法找到其中一个', true, '不能预先知道是哪一个'],
    ], 20),
  ]),
  group('fixed-point-iteration', '不动点迭代', [
    quiz('iterate-once', '迭代两步', '输入 $x_2$ 的值。', 'number', (d) => {
      const [p, c, x] = [fr(d.pick([1, -1]), d.int(2, 4)), d.int(-5, 5), d.int(-4, 4)];
      const next = (value: Fraction) => value.times(p).plus(c);
      return { q: `$g(x)=${sum([p, 'x'], [c, ''])}$，$x_0=${x}$，$x_{n+1}=g(x_n)$，求 $x_2$`, a: next(next(fr(x))), note: '依次代入' };
    }, 35),
    quiz('iteration-converges', '是否收敛', YES_NO, 'word', (d) => {
      const [n, x] = [d.other(-20, 20, 10, -10), d.int(-3, 5)];
      return { q: `$x=g(x)$ 在 $x^*=${x}$ 处，$g'(x^*)=${n / 10}$，从附近出发的迭代 $x_{n+1}=g(x_n)$ 收敛吗？`, a: yes(Math.abs(n) < 10), note: '$|g\'(x^*)|<1$ 时收敛' };
    }, 15),
    quiz('best-relaxation', '二次收敛的选择', '输入 k。', 'number', (d) => {
      const [m, x] = [d.other(-9, 9), d.int(-3, 5)];
      return { q: `迭代 $x_{n+1}=x_n+kf(x_n)$ 求 $f(x)=0$ 的根 $x^*=${x}$，$f'(x^*)=${m}$，$k$ 为多少时收敛最快？`, a: fr(-1, m), note: '$g\'(x^*)=1+kf\'(x^*)=0$，这就是牛顿法的想法' };
    }, 35),
  ]),
  group('newtons-method', '牛顿法', [
    quiz('newton-step', '走一步', '输入 $x_1$。', 'number', (d) => {
      const [n, c, x] = [d.int(2, 3), d.int(2, 30), d.int(1, 5)];
      return { q: `用牛顿法解 $${power('x', n)}=${c}$，$x_0=${x}$，求 $x_1$`, a: fr(x).minus(fr(x ** n - c, n * x ** (n - 1))), note: '$x_{n+1}=x_n-\\frac{f(x_n)}{f\'(x_n)}$' };
    }, 40),
    quiz('newton-formula', '迭代公式', IN_X, 'value', (d) => {
      const [c, kind] = [d.int(2, 20), d.int(0, 2)];
      const ask = '，用 $x$ 表示下一个值';
      if (kind === 0) return { q: `对 $f(x)=x^2-${c}$ 用牛顿法${ask}`, a: `\\frac{1}{2}\\left(x+\\frac{${c}}{x}\\right)`, note: '$x-\\frac{x^2-c}{2x}$' };
      if (kind === 1) return { q: `对 $f(x)=\\frac{1}{x}-${c}$ 用牛顿法${ask}`, a: `2x-${c}x^2`, note: '$x-\\frac{1/x-c}{-1/x^2}$，只用乘法求倒数' };
      return { q: `对 $f(x)=e^x-${c}$ 用牛顿法${ask}`, a: `x-1+${c}e^{-x}`, note: '$x-\\frac{e^x-c}{e^x}$' };
    }, 45),
    quiz('secant-step', '割线法走一步', '输入 $x_2$。', 'number', (d) => {
      const [c, [a, b]] = [d.int(2, 40), d.several(2, 1, 8)];
      return { q: `用割线法解 $x^2=${c}$，$x_0=${a}$，$x_1=${b}$，求 $x_2$`, a: fr(a * b + c, a + b), note: '$x_2=x_1-f(x_1)\\frac{x_1-x_0}{f(x_1)-f(x_0)}$' };
    }, 50),
    claims('newton-facts', '牛顿法的性质', [
      ['单根附近，牛顿法二次收敛', true, '每步正确的位数约加倍'],
      ['重根处，牛顿法仍然二次收敛', false, '变为线性收敛'],
      ['从任何初值出发，牛顿法都收敛', false, '初值要足够接近'],
      ['$f\'(x_n)=0$ 时，牛顿法不能继续', true, '切线水平，没有交点'],
      ['牛顿法每步用切线代替曲线', true, '取切线的零点'],
      ['割线法不需要导数', true, '用两点的斜率代替'],
      ['割线法的收敛阶为 2', false, '约为 1.618'],
      ['解 $x^2=c$ 的牛顿法，从 $x_0>0$ 出发总是收敛', true, '第一步后单调递减到 $\\sqrt{c}$'],
    ], 25),
  ]),
  group('newton-systems', '方程组的牛顿法', [
    quiz('newton-system-step', '走一步', '输入修正量 (s, t)。', 'tuple', (d) => {
      for (;;) {
        const [J, s] = [[vector(d, 2), vector(d, 2)], some(d, 2, -3, 3)];
        if (det2(J)) return { q: `在一点处 $F=${matrix(J.map((row) => [-dot(row, s) || 0]))}$，雅可比矩阵 $J=${matrix(J)}$，求牛顿法的修正量`, a: tuple(...s), note: '解 $J\\Delta x=-F$' };
      }
    }, 60),
    claims('newton-system-facts', '高维的牛顿法', [
      ['每一步要解一个线性方程组', true, '$J\\Delta x=-F$'],
      ['实际计算时，总是先求 $J^{-1}$', false, '用消元法解方程组更快更准'],
      ['解附近 $J$ 可逆时，二次收敛', true, '与一元时相同'],
      ['拟牛顿法逐步更新 $J$ 的近似', true, '不必每步重新求导'],
      ['缩短步长可以帮助从较远处收敛', true, '阻尼牛顿法'],
      ['求极小值时，牛顿法用黑塞矩阵', true, '解 $\\nabla f=0$'],
      ['$J$ 在解处不可逆时，仍然二次收敛', false, '收敛变慢'],
    ], 25),
  ]),
]);

export const approximation = group('numerical-approximation', '插值、微分与积分', [
  group('polynomial-interpolation', '多项式插值', [
    quiz('interpolate-value', '插值多项式的值', NUMBER, 'number', (d) => {
      const [f, x, to] = [[d.int(-2, 2), d.int(-4, 4), d.int(-5, 5)], d.pick([[0, 1, 2], [-1, 0, 1], [0, 1, 3], [1, 2, 4]]), d.pick([5, -2, 6])];
      return { q: `过 ${points(x, x.map((value) => at(f, value)))} 的二次（或更低次）多项式在 $x=${to}$ 处的值是多少？`, a: at(f, to), note: '用拉格朗日公式或差商' };
    }, 90),
    quiz('lagrange-basis', '拉格朗日基函数', IN_X, 'value', (d) => {
      const [x, place] = [d.several(3, -3, 4), d.int(0, 2)];
      const others = x.filter((_, other) => other !== place);
      const below = others.reduce((all, value) => all * (x[place] - value), 1);
      return { q: `节点为 ${x.join('、')}，写出在 $x=${x[place]}$ 处为 1、在其余节点处为 0 的二次多项式`, a: `\\frac{${from(others[0])}${from(others[1])}}{${below}}`, note: '$\\prod\\frac{x-x_j}{x_i-x_j}$' };
    }, 45),
    quiz('divided-difference', '差商', NUMBER, 'number', (d) => {
      const [x, y] = [d.several(3, -3, 5), some(d, 3, -5, 9)];
      const [p, q] = [fr(y[1] - y[0], x[1] - x[0]), fr(y[2] - y[1], x[2] - x[1])];
      return { q: `对 ${points(x, y)}，求二阶差商 $f[x_0,x_1,x_2]$`, a: q.minus(p).over(x[2] - x[0]), note: '$\\frac{f[x_1,x_2]-f[x_0,x_1]}{x_2-x_0}$' };
    }, 60),
  ]),
  group('interpolation-error', '插值误差与切比雪夫节点', [
    quiz('linear-interpolant-error', '线性插值的误差', '输入误差的上界。', 'number', (d) => {
      const [M, h] = [d.int(1, 12), fr(1, d.int(1, 10))];
      return { q: `$|f''|\\le${M}$，在间隔为 $h=${h}$ 的两点之间作线性插值，误差不大于多少？`, a: h.times(h).times(M).over(8), note: '$\\frac{Mh^2}{8}$' };
    }, 30),
    quiz('chebyshev-node', '切比雪夫节点', VALUE, 'value', (d) => {
      const [n, k] = d.pick([[2, 1], [2, 2], [3, 1], [3, 2], [3, 3], [1, 1], [6, 2], [6, 5]]);
      const a = ({ '2,1': '\\frac{\\sqrt{2}}{2}', '2,2': '-\\frac{\\sqrt{2}}{2}', '3,1': '\\frac{\\sqrt{3}}{2}', '3,2': '0', '3,3': '-\\frac{\\sqrt{3}}{2}', '1,1': '0', '6,2': '\\frac{\\sqrt{2}}{2}', '6,5': '-\\frac{\\sqrt{2}}{2}' } as Record<string, string>)[`${n},${k}`];
      return { q: `$x_k=\\cos\\frac{(2k-1)\\pi}{2n}$，求 $n=${n}$ 时的 $x_{${k}}$`, a, note: '代入 $k$' };
    }, 30),
    claims('interpolation-facts', '插值误差的性质', [
      ['误差公式含 $f^{(n+1)}$ 与 $\\prod(x-x_i)$', true, '除以 $(n+1)!$'],
      ['等距节点越多，插值多项式总是越接近函数', false, '龙格现象'],
      ['龙格现象出现在区间的两端附近', true, '那里的 $\\prod|x-x_i|$ 很大'],
      ['切比雪夫节点在区间两端更密', true, '它使最大误差较小'],
      ['过 $n+1$ 个不同节点的、次数不大于 $n$ 的多项式是唯一的', true, '两个这样的多项式之差有 $n+1$ 个零点'],
      ['对 3 次多项式用 4 个节点插值，误差为 0', true, '$f^{(4)}=0$'],
      ['在插值区间以外使用插值多项式很可靠', false, '外推的误差很快增大'],
    ], 25),
  ]),
  group('splines', '样条', [
    quiz('spline-continuity', '使样条光滑', '输入 k。', 'number', (d) => {
      const [a, b, c, kind] = [d.other(-4, 4), d.int(-5, 5), d.int(-5, 5), d.int(0, 1)];
      // On the left is ax^3+bx^2+cx, and on the right is a polynomial in x-1.
      const right = kind ? `${sum([a + b + c, ''])}+k(x-1)+\\cdots` : `k+${3 * a + 2 * b + c < 0 ? `(${3 * a + 2 * b + c})` : 3 * a + 2 * b + c}(x-1)+\\cdots`;
      return { q: `三次样条在 $[0,1]$ 上为 $${sum([a, 'x^3'], [b, 'x^2'], [c, 'x'])}$，在 $[1,2]$ 上为 $${right}$，求 $k$`, a: kind ? 3 * a + 2 * b + c : a + b + c, note: '在节点处，函数值、一阶与二阶导数都连续' };
    }, 50),
    quiz('spline-count', '样条的系数与条件', NUMBER, 'number', (d) => {
      const [n, kind] = [d.int(2, 12), d.int(0, 2)];
      if (kind === 0) return { q: `三次样条有 ${n} 段，共有几个未知的系数？`, a: 4 * n, note: '每段 4 个' };
      if (kind === 1) return { q: `三次样条有 ${n} 段，内部节点处的一阶与二阶导数连续给出几个条件？`, a: 2 * (n - 1), note: '$n-1$ 个内部节点，每个 2 个条件' };
      return { q: `${n + 1} 个数据点的分段线性插值有几段？`, a: n, note: '相邻两点之间一段' };
    }, 25),
    claims('spline-facts', '样条的性质', [
      ['三次样条的二阶导数连续', true, '这是它的定义的一部分'],
      ['自然样条在两端的二阶导数为 0', true, '再给出两个条件'],
      ['三次样条的三阶导数连续', false, '三阶导数是分段常数，可以跳跃'],
      ['增加节点时，样条会出现龙格现象', false, '每段的次数不增加'],
      ['求三次样条要解一个三对角方程组', true, '很快'],
      ['三次样条的误差约为 $h^4$', true, '对光滑的函数'],
      ['自然样条是过各点的光滑曲线中弯曲最小的', true, '它使 $\\int(f\'\')^2$ 最小'],
    ], 25),
  ]),
  group('finite-differences', '差分与数值微分', [
    quiz('difference-quotient', '差分近似导数', NUMBER, 'number', (d) => {
      const [f, x, h, kind] = [[d.other(-2, 2), d.int(-3, 3), d.int(-4, 4), 0], d.int(-2, 2), d.int(1, 2), d.int(0, 2)];
      const [low, here, high] = [x - h, x, x + h].map((value) => at(f, value));
      const shown = `$f(${x - h})=${low}$，$f(${x})=${here}$，$f(${x + h})=${high}$，`;
      if (kind === 0) return { q: `${shown}用向前差分估计 $f'(${x})$`, a: fr(high - here, h), note: '$\\frac{f(x+h)-f(x)}{h}$' };
      if (kind === 1) return { q: `${shown}用中心差分估计 $f'(${x})$`, a: fr(high - low, 2 * h), note: '$\\frac{f(x+h)-f(x-h)}{2h}$' };
      return { q: `${shown}用中心差分估计 $f''(${x})$`, a: fr(high - 2 * here + low, h * h), note: '$\\frac{f(x+h)-2f(x)+f(x-h)}{h^2}$' };
    }, 35),
    quiz('richardson', '外推', NUMBER, 'number', (d) => {
      const [a, b, p] = [d.int(10, 60), d.other(-9, 9), d.pick([1, 2, 4])];
      // The values of a method of order p with the steps h and h/2.
      const [coarse, fine] = [a + b, a];
      return { q: `${p} 阶方法在步长 $h$ 与 $\\frac{h}{2}$ 下的结果为 ${coarse} 与 ${fine}，用理查森外推求更好的结果`, a: fr(2 ** p * fine - coarse, 2 ** p - 1), note: '$\\frac{2^pA(h/2)-A(h)}{2^p-1}$' };
    }, 50),
    claims('difference-facts', '差分的误差', [
      ['向前差分的误差约为 $h$ 的一次', true, '$\\frac{h}{2}f\'\'$'],
      ['中心差分的误差约为 $h$ 的二次', true, '一次项相消'],
      ['中心差分对二次多项式是精确的', true, '误差含 $f\'\'\'$'],
      ['$h$ 取到 $10^{-16}$ 时，结果最准确', false, '舍入误差约为 $\\frac{\\varepsilon}{h}$，很大'],
      ['向前差分的最佳步长约为 $\\sqrt{\\varepsilon}$', true, '使截断误差与舍入误差相当'],
      ['向前差分对二次多项式是精确的', false, '只对一次函数精确'],
      ['二阶导数的中心差分的误差约为 $h^2$', true, '$\\frac{h^2}{12}f^{(4)}$'],
    ], 25),
  ]),
  group('numerical-integration', '梯形公式与辛普森公式', [
    quiz('trapezoid-rule', '梯形公式', NUMBER, 'number', (d) => {
      const [y, h] = [Array.from({ length: d.int(3, 5) }, () => d.int(0, 9)), d.int(1, 2)];
      const n = y.length - 1;
      return { q: `步长 $h=${h}$，从 $x=0$ 开始的函数值依次为 ${y.join('、')}，用梯形公式求 $\\int_0^{${n * h}}f\\,\\mathrm{d}x$`, a: fr(h * (2 * y.reduce((all, value) => all + value, 0) - y[0] - y[n]), 2), note: '$\\frac{h}{2}(y_0+2y_1+\\cdots+2y_{n-1}+y_n)$' };
    }, 45),
    quiz('simpson-rule', '辛普森公式', NUMBER, 'number', (d) => {
      const [y, h] = [Array.from({ length: d.pick([3, 5]) }, () => d.int(0, 9)), d.int(1, 3)];
      const n = y.length - 1;
      const weighted = y.reduce((all, value, place) => all + value * (place === 0 || place === n ? 1 : place % 2 ? 4 : 2), 0);
      return { q: `步长 $h=${h}$，函数值依次为 ${y.join('、')}，用辛普森公式求 $\\int_0^{${n * h}}f\\,\\mathrm{d}x$`, a: fr(h * weighted, 3), note: '$\\frac{h}{3}(y_0+4y_1+2y_2+\\cdots+4y_{n-1}+y_n)$' };
    }, 45),
    quiz('rule-error-ratio', '步长与误差', '输入误差变为原来的几分之几。', 'number', (d) => {
      const [k, [name, p]] = [d.int(2, 5), d.pick<[string, number]>([['梯形公式', 2], ['辛普森公式', 4], ['中点公式', 2]])];
      return { q: `步长变为 $\\frac{1}{${k}}$，${name}的误差约变为原来的多少？`, a: fr(1, k ** p), note: '梯形与中点公式的误差约为 $h^2$，辛普森公式约为 $h^4$' };
    }, 20),
    claims('quadrature-facts', '求积公式的性质', [
      ['辛普森公式对三次多项式是精确的', true, '误差含 $f^{(4)}$'],
      ['梯形公式对二次多项式是精确的', false, '只对一次函数精确'],
      ['$f\'\'>0$ 时，梯形公式的结果偏大', true, '弦在曲线上方'],
      ['辛普森公式要求偶数个小区间', true, '每两个一组'],
      ['中点公式的误差约为梯形公式的一半，符号相反', true, '$\\frac{h^2}{24}$ 与 $-\\frac{h^2}{12}$'],
      ['对光滑的周期函数在整个周期上，梯形公式非常准确', true, '误差比 $h$ 的任何次幂都小'],
      ['被积函数有折角时，辛普森公式仍有四阶精度', false, '高阶导数不存在'],
    ], 25),
  ]),
  group('gaussian-quadrature', '高斯求积', [
    quiz('gauss-two-points', '两点公式', '输入公式给出的值。', 'number', (d) => {
      const f = [d.int(-3, 3), d.other(-4, 4), d.int(-5, 5), d.int(-5, 5)];
      const withFourth = d.is(0.3);
      const k = withFourth ? d.int(1, 5) : 0;
      // The sum of the values at the places with x^2 = 1/3.
      return { q: `用节点 $\\pm\\frac{1}{\\sqrt{3}}$、权都为 1 的公式计算 $\\int_{-1}^1(${sum([k, 'x^4'], [f[0], 'x^3'], [f[1], 'x^2'], [f[2], 'x'], [f[3], ''])})\\,\\mathrm{d}x$`, a: fr(2 * f[1], 3).plus(2 * f[3]).plus(fr(2 * k, 9)), note: '奇次项相消，$x^2=\\frac{1}{3}$；到三次为止是精确的' };
    }, 50),
    quiz('gauss-exactness', '精确的次数', NUMBER, 'number', (d) => {
      const [n, isBack] = [d.int(1, 12), d.is()];
      return isBack ? { q: `要对 ${2 * n - 1} 次多项式精确，高斯求积最少要几个节点？`, a: n, note: '$2n-1$ 次' } : { q: `${n} 个节点的高斯求积对多少次以下（含）的多项式精确？`, a: 2 * n - 1, note: '$2n-1$ 次' };
    }, 15),
    claims('gauss-facts', '高斯求积的性质', [
      ['节点是勒让德多项式的零点（在 $[-1,1]$ 上，权函数为 1）', true, '由正交性得到'],
      ['高斯求积的权都为正', true, '所以计算稳定'],
      ['节点包含区间的端点', false, '它们都在区间内部'],
      ['权之和等于区间的长度', true, '对常数精确'],
      ['$n$ 个节点的等距公式一般也精确到 $2n-1$ 次', false, '只到约 $n$ 次'],
      ['在其他区间上使用时，要作线性换元', true, '$x=\\frac{b-a}{2}t+\\frac{a+b}{2}$'],
      ['三个节点时，中间的节点为 0', true, '$P_3$ 的零点为 $0,\\pm\\sqrt{\\frac{3}{5}}$'],
    ], 25),
  ]),
]);

export const numericalAlgebra = group('numerical-linear-algebra', '数值线性代数', [
  group('numerical-elimination', '消元与选主元', [
    quiz('choose-pivot', '部分选主元', '输入作主元的数。', 'number', (d) => {
      const first = [d.int(-9, 9), d.int(-9, 9), d.other(-9, 9)];
      const size = Math.max(...first.map(Math.abs));
      if (first.filter((value) => Math.abs(value) === size).length > 1) first[0] = 10 * d.sign();
      const rows = first.map((value) => [value, d.int(-9, 9), d.int(-9, 9)]);
      return { q: `部分选主元时，$${matrix(rows)}$ 的第一个主元是哪个数？`, a: first.reduce((best, value) => (Math.abs(value) > Math.abs(best) ? value : best)), note: '第一列中绝对值最大的数' };
    }, 20),
    quiz('elimination-cost', '计算量', '输入计算时间变为几倍。', 'number', (d) => {
      const [k, [name, p]] = [d.int(2, 10), d.pick<[string, number]>([['消元法解方程组', 3], ['已有三角分解时，回代', 2], ['矩阵乘以向量', 2], ['两个矩阵相乘（普通算法）', 3], ['消元法解三对角方程组', 1]])];
      return { q: `阶数变为 ${k} 倍，${name}的时间约变为几倍？`, a: k ** p, note: '消元 $n^3$，回代 $n^2$，三对角 $n$' };
    }, 20),
    claims('pivoting-facts', '选主元的作用', [
      ['选主元使消元的倍数的绝对值不大于 1', true, '误差不会被放大太多'],
      ['主元不为 0 时，不选主元也总是安全的', false, '很小的主元会放大舍入误差'],
      ['对称正定矩阵的消元不需要选主元', true, '楚列斯基分解是稳定的'],
      ['楚列斯基分解的计算量约为一般消元的一半', true, '利用对称性'],
      ['解方程组时，先求逆矩阵更快', false, '约慢 3 倍，也不够准确'],
      ['稀疏矩阵消元时可能出现新的非零元素', true, '填充，与排列的次序有关'],
      ['部分选主元交换的是列', false, '它交换行'],
    ], 25),
  ]),
  group('condition-number', '条件数', [
    quiz('condition-value', '求条件数', '输入条件数。', 'number', (d) => {
      const [a, b] = [d.other(-12, 12), d.other(-12, 12)];
      if (d.is(0.4)) return { q: `求 $${matrix([[a, 0], [0, b]])}$ 的条件数（2 范数）`, a: fr(Math.max(Math.abs(a), Math.abs(b)), Math.min(Math.abs(a), Math.abs(b))), note: '最大与最小奇异值之比' };
      const [p, q] = [d.int(2, 9), d.int(1, 8)];
      const other = p === q ? q + 1 : q;
      return { q: `求 $${matrix([[p, other], [other, p]])}$ 的条件数（2 范数）`, a: fr(p + other, Math.abs(p - other)), note: '对称矩阵：特征值的绝对值之比，这里为 $p\\pm q$' };
    }, 35),
    quiz('infinity-norm', '无穷范数', '输入范数。', 'number', (d) => {
      const [a, isOne] = [[some(d, 3, -9, 9), some(d, 3, -9, 9), some(d, 3, -9, 9)], d.is()];
      const rows = isOne ? a[0].map((_, place) => a.map((row) => row[place])) : a;
      return { q: `求 $${matrix(a)}$ 的${isOne ? ' 1 范数（列和的最大值）' : '无穷范数（行和的最大值）'}`, a: Math.max(...rows.map((row) => row.reduce((all, value) => all + Math.abs(value), 0))), note: '先取绝对值再相加' };
    }, 30),
    quiz('condition-bound', '误差的放大', '输入相对误差的上界，例如 0.02。', 'number', (d) => {
      const [k, n] = [d.int(2, 90), d.int(3, 4)];
      return { q: `矩阵的条件数为 ${k}，右边的相对误差为 $10^{-${n}}$，解的相对误差最大约为多少？`, a: decimal(k / 10 ** n), note: '$\\frac{\\|\\Delta x\\|}{\\|x\\|}\\le\\kappa\\frac{\\|\\Delta b\\|}{\\|b\\|}$' };
    }, 20),
    claims('condition-facts', '条件数的性质', [
      ['条件数总不小于 1', true, '$\\|A\\|\\|A^{-1}\\|\\ge\\|I\\|$'],
      ['正交矩阵的 2 范数条件数为 1', true, '它保持长度'],
      ['行列式接近 0，条件数就很大', false, '$0.1I$ 的行列式很小，条件数为 1'],
      ['$\\kappa(cA)=\\kappa(A)$，$c\\ne0$', true, '范数与逆的倍数相消'],
      ['条件数为 $10^k$ 时，大约失去 $k$ 位有效数字', true, '经验规则'],
      ['残差小，解就一定准确', false, '病态时，残差小而误差可以很大'],
      ['$\\kappa(A^{-1})=\\kappa(A)$', true, '定义是对称的'],
    ], 25),
  ]),
  group('iterative-solvers', '雅可比迭代与高斯-赛德尔迭代', [
    quiz('jacobi-step', '走一步', '输入新的两个分量。', 'tuple', (d) => {
      const [A, b, x, isSeidel] = [dominant(d), some(d, 2, -9, 9), some(d, 2, -3, 3), d.is()];
      const first = fr(b[0] - A[0][1] * x[1], A[0][0]);
      const second = fr(b[1]).minus((isSeidel ? first : fr(x[0])).times(A[1][0])).over(A[1][1]);
      return { q: `用${isSeidel ? '高斯-赛德尔' : '雅可比'}迭代解 ${system(A, b)}，从 $(${x})$ 出发走一步`, a: tuple(first, second), note: isSeidel ? '算第二个分量时，用刚求出的第一个分量' : '两个分量都用旧的值' };
    }, 60),
    quiz('jacobi-radius', '收敛的快慢', '输入谱半径。', 'value', (d) => {
      const A = dominant(d);
      const size = fr(Math.abs(A[0][1] * A[1][0]), A[0][0] * A[1][1]);
      return { q: `求雅可比迭代对 $A=${matrix(A)}$ 的迭代矩阵的谱半径`, a: rootOf(size), note: '$\\sqrt{\\left|\\frac{a_{12}a_{21}}{a_{11}a_{22}}\\right|}$（二阶时）' };
    }, 50),
    claims('iterative-facts', '迭代法的收敛', [
      ['严格对角占优时，雅可比迭代收敛', true, '迭代矩阵的无穷范数小于 1'],
      ['迭代收敛，当且仅当迭代矩阵的谱半径小于 1', true, '对每个初值'],
      ['迭代法总比消元法慢', false, '对大的稀疏矩阵，迭代法更快'],
      ['对称正定时，高斯-赛德尔迭代收敛', true, '能量逐步减小'],
      ['雅可比迭代的各分量可以同时计算', true, '只用旧的值'],
      ['谱半径越接近 1，收敛越快', false, '越慢'],
      ['迭代法的每一步主要是矩阵乘以向量', true, '稀疏时很便宜'],
    ], 25),
  ]),
  group('gradient-descent', '梯度下降法', [
    quiz('descent-step', '走一步', '输入新的点。', 'tuple', (d) => {
      const [a, b, x, y, s] = [d.int(1, 5), d.int(1, 5), d.other(-5, 5), d.other(-5, 5), d.int(1, 3)];
      return { q: `$f=${sum([a, 'x^2'], [b, 'y^2'])}$，从 $(${x},${y})$ 出发，步长为 ${s / 10}，用梯度下降走一步`, a: tuple(decimal(x - (2 * a * x * s) / 10), decimal(y - (2 * b * y * s) / 10)), note: '$x-s\\nabla f(x)$' };
    }, 35),
    quiz('largest-step', '步长的界限', '输入上界。', 'number', (d) => {
      const [a, b] = [d.int(1, 12), d.int(1, 12)];
      return { q: `对 $f=\\frac{1}{2}(${sum([a, 'x^2'], [b, 'y^2'])})$ 用固定步长 $s$ 的梯度下降，$s$ 小于多少时收敛？`, a: fr(2, Math.max(a, b)), note: '$|1-s\\lambda|<1$ 对每个特征值成立' };
    }, 30),
    quiz('descent-rate', '最佳步长的收敛率', '输入每步的误差比。', 'number', (d) => {
      const [low, high] = d.several(2, 1, 20);
      return { q: `黑塞矩阵的特征值从 ${low} 到 ${high}，用最佳的固定步长 $\\frac{2}{\\lambda_1+\\lambda_n}$，每步误差最多乘以多少？`, a: fr(high - low, high + low), note: '$\\frac{\\kappa-1}{\\kappa+1}$' };
    }, 30),
    claims('descent-facts', '梯度下降的性质', [
      ['负梯度是局部下降最快的方向', true, '方向导数最小'],
      ['条件数很大时，梯度下降走之字形，收敛慢', true, '等高线是狭长的椭圆'],
      ['凸函数上，步长足够小的梯度下降趋于最小值', true, '没有其他的局部极小值'],
      ['步长越大，总是收敛得越快', false, '太大时发散'],
      ['非凸函数上，梯度下降总能找到全局最小值', false, '可能停在局部极小值'],
      ['动量法可以加快收敛', true, '减少之字形'],
      ['随机梯度下降每步用全部的数据', false, '每步只用一部分数据'],
    ], 25),
  ]),
  group('conjugate-gradient', '共轭梯度法', [
    quiz('first-cg-step', '第一步的步长', '输入 $\\alpha$。', 'number', (d) => {
      const [[a, b, c], r] = [d.pick([[2, 1, 2], [3, 1, 2], [4, 1, 3], [2, 0, 5], [5, 2, 1], [3, -1, 3]]), vector(d, 2, -3, 3)];
      const A = [[a, b], [b, c]];
      const product = multiply(A, r.map((value) => [value])).flat();
      return { q: `$A=${matrix(A)}$，残差 $r=(${r})$，第一个方向 $p=r$，求步长 $\\alpha$`, a: fr(dot(r, r), dot(r, product)), note: '$\\alpha=\\frac{r^Tr}{p^TAp}$' };
    }, 45),
    quiz('conjugate-value', '共轭的方向', '输入 k。', 'number', (d) => {
      const [A, p] = [d.pick([[[2, 1], [1, 2]], [[3, 1], [1, 2]], [[4, 1], [1, 3]], [[5, 2], [2, 1]]]), [d.int(1, 4), d.int(1, 4)]];
      const [u, v] = multiply(A, p.map((value) => [value])).flat();
      return { q: `$A=${matrix(A)}$，$(${p})$ 与 $(1,k)$ 关于 $A$ 共轭，求 $k$`, a: fr(-u, v), note: '$p^TAq=0$' };
    }, 40),
    claims('conjugate-facts', '共轭梯度法的性质', [
      ['没有舍入误差时，$n$ 阶方程组最多 $n$ 步得到精确解', true, '$n$ 个共轭方向张成整个空间'],
      ['它要求 $A$ 对称正定', true, '它使二次函数最小'],
      ['各步的残差互相正交', true, '$r_i^Tr_j=0$'],
      ['每一步要解一个线性方程组', false, '只要一次矩阵乘以向量'],
      ['条件数越小，收敛越快', true, '约与 $\\sqrt{\\kappa}$ 有关'],
      ['预条件的目的是减小条件数', true, '使特征值聚集'],
      ['特征值只有 3 个不同的值时，3 步内结束', true, '只要一个三次多项式'],
    ], 25),
  ]),
  group('numerical-least-squares', '最小二乘的数值方法', [
    quiz('normal-condition', '正规方程的条件数', NUMBER, 'number', (d) => {
      const k = d.int(2, 30);
      return d.is() ? { q: `$\\kappa(A)=${k}$，求 $\\kappa(A^TA)$（2 范数）`, a: k * k, note: '奇异值平方，条件数也平方' } : { q: `$\\kappa(A^TA)=${k * k}$（2 范数），求 $\\kappa(A)$`, a: k, note: '$\\kappa(A^TA)=\\kappa(A)^2$' };
    }, 15),
    quiz('householder-length', '豪斯霍尔德反射', '输入反射后的第一个分量（取正）。', 'value', (d) => {
      const x = vector(d, 3, -6, 6);
      return { q: `用豪斯霍尔德反射把 $(${x})$ 变为 $(c,0,0)$，$c>0$，求 $c$`, a: rootOf(dot(x, x)), note: '反射保持长度' };
    }, 20),
    claims('least-squares-methods', '方法的比较', [
      ['正交三角分解比正规方程更稳定', true, '它不使条件数平方'],
      ['正规方程的计算量较小', true, '但准确度较差'],
      ['用 $A=QR$ 时，解 $R\\hat{x}=Q^Tb$', true, '三角方程组'],
      ['豪斯霍尔德反射的矩阵是正交矩阵', true, '$H=I-2uu^T$'],
      ['修正的格拉姆-施密特法比原来的更不稳定', false, '它更稳定'],
      ['列线性相关时，用奇异值分解得到长度最小的解', true, '伪逆'],
      ['$A^TA$ 可以比 $A$ 有更好的条件数', false, '条件数平方，不小于 1'],
    ], 25),
  ]),
  group('eigenvalue-algorithms', '特征值的计算', [
    quiz('rayleigh-quotient', '瑞利商', NUMBER, 'number', (d) => {
      const [a, b, c, x] = [d.int(-5, 5), d.int(-4, 4), d.int(-5, 5), vector(d, 2, -3, 3)];
      const A = [[a, b], [b, c]];
      return { q: `$A=${matrix(A)}$，$x=(${x})$，求瑞利商`, a: fr(dot(x, multiply(A, x.map((value) => [value])).flat()), dot(x, x)), note: '$\\frac{x^TAx}{x^Tx}$' };
    }, 40),
    quiz('power-ratio', '幂法的收敛率', '输入误差比。', 'number', (d) => {
      const [low, middle, high] = d.several(3, 1, 15);
      const isInverse = d.is(0.4);
      return isInverse ? { q: `特征值为 ${high}、${middle}、${low}，用反幂法求最小的特征值，每步误差约乘以多少？`, a: fr(low, middle), note: '$A^{-1}$ 的特征值为倒数' } : { q: `特征值为 ${high}、${d.is() ? middle : -middle}、${low}，用幂法求最大的特征值，每步误差约乘以多少？`, a: fr(middle, high), note: '$\\left|\\frac{\\lambda_2}{\\lambda_1}\\right|$' };
    }, 30),
    quiz('power-iteration-step', '幂法走一步', '输入乘以矩阵后的向量。', 'tuple', (d) => {
      const [A, x, steps] = [[some(d, 2, -2, 4), some(d, 2, -2, 4)], [[1], [d.int(0, 1)]], d.int(2, 3)];
      const result = Array.from({ length: steps }).reduce<number[][]>((all) => multiply(A, all), x);
      return { q: `$A=${matrix(A)}$，$x_0=(${x.flat()})$，不作标准化，求 $x_{${steps}}=A^{${steps}}x_0$`, a: tuple(...result.flat()), note: '反复乘以 $A$' };
    }, 50),
    claims('eigen-algorithm-facts', '算法的性质', [
      ['幂法得到绝对值最大的特征值的特征向量', true, '其他方向相对地消失'],
      ['实际计算特征值时，先求特征多项式的根', false, '多项式的根对系数很敏感'],
      ['每步作 $A=QR$，再令 $A\\leftarrow RQ$，特征值不变', true, '$RQ=Q^{-1}AQ$'],
      ['位移的反幂法找到离位移最近的特征值', true, '$(A-\\sigma I)^{-1}$'],
      ['对称矩阵的瑞利商的误差与向量误差的平方成正比', true, '特征向量是驻点'],
      ['每个矩阵的特征值可以用有限步四则运算与开方精确求出', false, '五次以上的方程没有这样的公式'],
      ['先化为三对角（海森伯格）形可以减少计算', true, '每步更便宜'],
    ], 30),
  ]),
]);

/** What a method of Runge and Kutta of this order multiplies y'=ky with. */
const growth = (z: Fraction, order: number) => {
  let [all, part] = [fr(1), fr(1)];
  for (let n = 1; n <= order; n += 1) {
    part = part.times(z).over(n);
    all = all.plus(part);
  }
  return all;
};

export const numericalEquations = group('numerical-equations', '微分方程的数值解', [
  group('euler-method', '欧拉方法', [
    quiz('euler-steps', '走两步', '输入 $y_2$。', 'number', (d) => {
      const [a, b, y, h] = [d.other(-2, 2), d.other(-2, 2), d.int(-3, 4), fr(1, d.pick([1, 2]))];
      const next = (t: Fraction, value: Fraction) => value.plus(h.times(t.times(a).plus(value.times(b))));
      const first = next(fr(0), fr(y));
      return { q: `$y'=${sum([a, 't'], [b, 'y'])}$，$y(0)=${y}$，步长 $h=${h}$，用欧拉方法求 $y_2$`, a: next(h, first), note: '$y_{n+1}=y_n+hf(t_n,y_n)$' };
    }, 60),
    quiz('euler-growth', '指数增长与衰减的结果', '输入 $y_n$。', 'number', (d) => {
      const [k, m, n] = [d.other(-3, 3), d.int(4, 10), d.int(2, 3)];
      const factor = fr(1).plus(fr(k, m));
      return { q: `$y'=${term(k, 'y')}$，$y(0)=1$，$h=${fr(1, m)}$，用欧拉方法求 $y_{${n}}$`, a: Array.from({ length: n }).reduce<Fraction>((all) => all.times(factor), fr(1)), note: '$y_n=(1+kh)^n$' };
    }, 35),
    claims('euler-method-facts', '欧拉方法的误差', [
      ['欧拉方法的总误差约与 $h$ 成正比', true, '一阶方法'],
      ['每一步的局部误差约与 $h^2$ 成正比', true, '步数为 $\\frac{1}{h}$'],
      ['步长减半，误差约变为四分之一', false, '约变为一半'],
      ['解向上弯曲时，欧拉方法的结果偏小', true, '切线在曲线下方'],
      ['欧拉方法对 $y\'=c$ 是精确的', true, '解是直线'],
      ['欧拉方法使圆周运动的能量保持不变', false, '显式欧拉方法使能量增加'],
      ['步长越小越好，没有限制', false, '舍入误差与计算时间增加'],
    ], 25),
  ]),
  group('runge-kutta', '龙格-库塔方法', [
    quiz('midpoint-step', '中点法与改进的欧拉方法', '输入 $y_1$。', 'number', (d) => {
      const [a, b, y, h, isMidpoint] = [d.other(-3, 3), d.other(-2, 2), d.int(-3, 4), fr(1, d.pick([1, 2])), d.is()];
      const slope = (t: Fraction, value: Fraction) => t.times(a).plus(value.times(b));
      const first = slope(fr(0), fr(y));
      const half = h.over(2);
      const answer = isMidpoint ? fr(y).plus(h.times(slope(half, half.times(first).plus(y)))) : fr(y).plus(half.times(first.plus(slope(h, h.times(first).plus(y)))));
      return { q: `$y'=${sum([a, 't'], [b, 'y'])}$，$y(0)=${y}$，$h=${h}$，用${isMidpoint ? '中点法' : '改进的欧拉方法（两端斜率的平均）'}走一步`, a: answer, note: isMidpoint ? '$y+hf\\left(t+\\frac{h}{2},y+\\frac{h}{2}k_1\\right)$' : '$y+\\frac{h}{2}(k_1+k_2)$，$k_2=f(t+h,y+hk_1)$' };
    }, 75),
    quiz('growth-factor', '一步的增长倍数', '输入 $\\frac{y_1}{y_0}$。', 'number', (d) => {
      const [z, order] = [fr(d.pick([1, -1, 2, -2]), d.int(1, 3)), d.pick([2, 4])];
      return { q: `$y'=ky$，$kh=${z}$，用 ${order} 阶龙格-库塔方法（${order} 级）走一步，$y$ 乘以多少？`, a: growth(z, order), note: '$e^z$ 的泰勒多项式，次数等于阶' };
    }, 50),
    claims('runge-facts', '龙格-库塔方法的性质', [
      ['经典的四阶方法每步计算 4 次 $f$', true, '$k_1,k_2,k_3,k_4$'],
      ['四阶方法步长减半，误差约变为 $\\frac{1}{16}$', true, '$2^4$'],
      ['四阶方法需要前面几步的值', false, '它是单步方法'],
      ['经典方法的权为 $\\frac{1}{6},\\frac{1}{3},\\frac{1}{3},\\frac{1}{6}$', true, '$y\'=f(t)$ 时就是辛普森公式'],
      ['自适应方法比较两个不同阶的结果来选择步长', true, '差作为误差的估计'],
      ['阶数越高，对每个步长的结果都越准确', false, '步长太大时，高阶方法也可以不好'],
      ['显式龙格-库塔方法适合刚性方程', false, '稳定性要求很小的步长'],
    ], 25),
  ]),
  group('multistep-methods', '多步法', [
    quiz('adams-step', '亚当斯方法走一步', '输入 $y_{n+1}$。', 'number', (d) => {
      const [y, f, g, h, kind] = [d.int(-5, 9), d.other(-6, 6), d.other(-6, 6), fr(1, d.pick([1, 2, 5, 10])), d.int(0, 1)];
      return kind ? { q: `$y_n=${y}$，$f_n=${f}$，$f_{n-1}=${g}$，$h=${h}$，用二步亚当斯-巴什福思方法走一步`, a: fr(y).plus(h.times(fr(3 * f - g, 2))), note: '$y_n+\\frac{h}{2}(3f_n-f_{n-1})$' } : { q: `$y_n=${y}$，$f_n=${f}$，预测得 $f_{n+1}=${g}$，$h=${h}$，用梯形公式校正`, a: fr(y).plus(h.times(fr(f + g, 2))), note: '$y_n+\\frac{h}{2}(f_n+f_{n+1})$' };
    }, 35),
    claims('multistep-facts', '多步法的性质', [
      ['多步法每步只要计算一次新的 $f$（显式）', true, '旧的值可以重复使用'],
      ['多步法可以自己开始', false, '前几步要用单步法'],
      ['亚当斯-莫尔顿方法是隐式的', true, '含 $f_{n+1}$'],
      ['预测-校正法先用显式公式，再用隐式公式', true, '不必解方程'],
      ['改变步长对多步法比对单步法更麻烦', true, '旧的值的间隔不同'],
      ['相容的方法一定收敛', false, '还要稳定'],
      ['相容且（零）稳定，则收敛', true, '达尔奎斯特等价定理'],
    ], 25),
  ]),
  group('stiff-equations', '稳定性与刚性方程', [
    quiz('stable-step', '稳定的步长', '输入步长的上界。', 'number', (d) => {
      const [k, isSystem, low] = [d.int(3, 200), d.is(), d.int(1, 2)];
      return isSystem ? { q: `线性方程组的特征值为 $-${low}$ 与 $-${k}$，显式欧拉方法稳定时，步长小于多少？`, a: fr(2, k), note: '由最大的 $|\\lambda|$ 决定：$|1+h\\lambda|<1$' } : { q: `$y'=-${k}y$，显式欧拉方法的结果趋于 0 时，步长小于多少？`, a: fr(2, k), note: '$|1-kh|<1$' };
    }, 30),
    quiz('implicit-euler', '隐式欧拉方法', '输入 $y_1$。', 'number', (d) => {
      const [k, y, h, c] = [d.int(1, 20), d.int(1, 9), fr(1, d.int(1, 5)), d.int(0, 5)];
      return { q: `$y'=-${k === 1 ? '' : k}y${c ? signed(c) : ''}$，$y_0=${y}$，$h=${h}$，用隐式欧拉方法走一步`, a: h.times(c).plus(y).over(h.times(k).plus(1)), note: '$y_1=y_0+hf(y_1)$，解出 $y_1$' };
    }, 40),
    claims('stiff-facts', '刚性方程', [
      ['刚性方程含快慢相差很大的成分', true, '快的成分限制显式方法的步长'],
      ['隐式欧拉方法对每个 $h>0$ 都稳定（$\\lambda<0$）', true, '$\\left|\\frac{1}{1-h\\lambda}\\right|<1$'],
      ['隐式方法每步要解方程', true, '常用牛顿法'],
      ['显式方法可以对所有 $\\lambda<0$ 的步长稳定', false, '显式方法的稳定区域有界'],
      ['梯形公式的稳定区域是整个左半平面', true, '它对每个步长都稳定'],
      ['稳定就说明结果准确', false, '步长大时，稳定而不准确'],
      ['化学反应的方程常常是刚性的', true, '反应的速率相差很大'],
    ], 25),
  ]),
  group('numerical-boundary-values', '边值问题的差分法与打靶法', [
    quiz('difference-system', '差分方程组', '输入两个内部节点的值。', 'tuple', (d) => {
      const [a, b, f] = [d.int(-5, 5), d.int(-5, 5), d.other(-6, 6)];
      // y'' = f on [0, 3] with h = 1: a - 2u + v = f and u - 2v + b = f.
      return { q: `$y''=${f}$，$y(0)=${a}$，$y(3)=${b}$，$h=1$，用中心差分求 $y_1$、$y_2$`, a: tuple(fr(2 * a + b, 3).minus(f), fr(a + 2 * b, 3).minus(f)), note: '$y_{i-1}-2y_i+y_{i+1}=h^2f_i$' };
    }, 75),
    quiz('shooting-slope', '打靶法', '输入初始斜率。', 'number', (d) => {
      const [[s, t], a, b, target] = [d.several(2, -4, 5), d.int(-9, 9), d.other(-9, 9), d.int(-9, 20)];
      return { q: `线性边值问题，初始斜率取 ${s} 时右端的值为 ${a}，取 ${t} 时为 ${a + b}，要使右端的值为 ${target}，初始斜率应取多少？`, a: fr((target - a) * (t - s), b).plus(s), note: '右端的值是斜率的一次函数' };
    }, 50),
    claims('boundary-method-facts', '两种方法', [
      ['差分法把边值问题化为线性方程组（线性方程时）', true, '通常是三对角的'],
      ['打靶法把边值问题化为初值问题', true, '调整初始斜率'],
      ['中心差分法的误差约为 $h^2$', true, '$y\'\'$ 的差分是二阶的'],
      ['打靶法对不稳定的方程总是可靠', false, '初值的小误差会被放大'],
      ['非线性问题的打靶法可以用牛顿法或割线法', true, '求右端误差的零点'],
      ['差分法从左到右一步一步求解', false, '所有的未知数一起求解'],
      ['节点数加倍，三对角方程组的计算量约加倍', true, '与 $n$ 成正比'],
    ], 25),
  ]),
  group('finite-difference-pde', '偏微分方程的差分法', [
    quiz('heat-step', '热方程走一步', '输入新的值。', 'number', (d) => {
      const [u, v, w, r] = [d.int(0, 20), d.int(0, 20), d.int(0, 20), d.pick([fr(1, 2), fr(1, 4), fr(1, 5), fr(1, 10)])];
      return { q: `热方程的显式格式，$r=\\frac{k\\Delta t}{\\Delta x^2}=${r}$，相邻三点的值为 ${u}、${v}、${w}，求中间一点的新的值`, a: fr(v).plus(r.times(u - 2 * v + w)), note: '$u_i+r(u_{i-1}-2u_i+u_{i+1})$' };
    }, 35),
    quiz('pde-step-limit', '稳定的时间步长', '输入时间步长的上界。', 'number', (d) => {
      const [k, n, isWave] = [d.int(1, 5), d.int(2, 20), d.is()];
      return isWave ? { q: `波动方程的速度 $c=${k}$，$\\Delta x=${fr(1, n)}$，显式格式稳定时，$\\Delta t$ 最大为多少？`, a: fr(1, n * k), note: '$\\frac{c\\Delta t}{\\Delta x}\\le1$' } : { q: `$u_t=${term(k, 'u_{xx}')}$，$\\Delta x=${fr(1, n)}$，显式格式稳定时，$\\Delta t$ 最大为多少？`, a: fr(1, 2 * k * n * n), note: '$\\frac{k\\Delta t}{\\Delta x^2}\\le\\frac{1}{2}$' };
    }, 35),
    quiz('laplace-average', '拉普拉斯方程的差分', '输入中心的值。', 'number', (d) => {
      const values = some(d, 4, 0, 30);
      return { q: `拉普拉斯方程的五点格式，上下左右四点的值为 ${values.join('、')}，求中心的值`, a: fr(values.reduce((all, value) => all + value, 0), 4), note: '等于四个邻点的平均值' };
    }, 20),
    claims('pde-method-facts', '差分格式的性质', [
      ['热方程的隐式格式对每个时间步长都稳定', true, '每步要解三对角方程组'],
      ['$\\Delta x$ 减半时，热方程显式格式的 $\\Delta t$ 要减为四分之一', true, '$\\Delta t\\sim\\Delta x^2$'],
      ['克兰克-尼科尔森格式对时间是二阶的', true, '取两个时刻的平均'],
      ['柯朗条件说明数值的影响范围要包含真实的影响范围', true, '否则不可能收敛'],
      ['迎风格式用下游的值', false, '用上游的值'],
      ['线性问题中，相容且稳定的格式收敛', true, '拉克斯等价定理'],
      ['冯诺依曼分析检验各傅里叶分量是否增长', true, '放大因子的绝对值不大于 1'],
    ], 25),
  ]),
  group('spectral-methods', '谱方法', [
    quiz('spectral-derivative', '用傅里叶系数求导', '输入 a+bi 的形式。', 'value', (d) => {
      const [p, q, k, isSecond] = [d.other(-5, 5), d.other(-5, 5), d.other(-6, 6), d.is()];
      return { q: `周期为 $2\\pi$ 的函数的傅里叶系数 $c_{${k}}=${sum([p, ''], [q, 'i'])}$，求${isSecond ? '二阶' : ''}导数的系数 $c_{${k}}$`, a: isSecond ? sum([-k * k * p, ''], [-k * k * q, 'i']) : sum([-k * q, ''], [k * p, 'i']), note: '求导一次乘以 $ik$' };
    }, 35),
    quiz('chebyshev-polynomial', '切比雪夫多项式', NUMBER, 'number', (d) => {
      const [n, x] = [d.int(2, 5), d.pick([fr(1, 2), fr(-1, 2), fr(0), fr(1), fr(2), fr(-1), fr(1, 3)])];
      let [low, high] = [fr(1), x];
      for (let k = 1; k < n; k += 1) [low, high] = [high, high.times(x).times(2).minus(low)];
      return { q: `$T_0=1$，$T_1=x$，$T_{n+1}=2xT_n-T_{n-1}$，求 $T_{${n}}\\left(${x}\\right)$`, a: high, note: '$T_n(\\cos\\theta)=\\cos n\\theta$' };
    }, 50),
    claims('spectral-facts', '谱方法的性质', [
      ['对光滑的函数，误差比 $\\frac{1}{n}$ 的任何次幂都减小得快', true, '谱精度'],
      ['周期问题适合用傅里叶级数', true, '非周期问题常用切比雪夫多项式'],
      ['函数有跳跃时，谱方法仍有谱精度', false, '系数减小得慢，还有吉布斯现象'],
      ['谱方法的微分矩阵是稀疏的', false, '它是满的'],
      ['快速傅里叶变换使谱方法变快', true, '$n\\log n$'],
      ['切比雪夫点在区间两端更密', true, '避免龙格现象'],
      ['非线性项会产生混叠误差', true, '乘积产生更高的频率'],
    ], 25),
  ]),
  group('monte-carlo', '蒙特卡罗方法', [
    quiz('monte-carlo-samples', '需要的样本数', NUMBER, 'number', (d) => {
      const [k, r, s, kind] = [d.int(2, 10), d.int(2, 12), d.int(1, 9), d.int(0, 1)];
      return kind ? { q: `要使蒙特卡罗方法的误差变为 $\\frac{1}{${k}}$，样本数要变为几倍？`, a: k * k, note: '误差与 $\\frac{1}{\\sqrt{N}}$ 成正比' } : { q: `被积函数的标准差为 ${s}，用 ${r * r} 个样本估计平均值，求标准误差`, a: fr(s, r), note: '$\\frac{\\sigma}{\\sqrt{N}}$' };
    }, 20),
    quiz('monte-carlo-estimate', '由随机点估计', NUMBER, 'number', (d) => {
      const [a, b, n] = [d.int(1, 6), d.int(1, 6), d.int(1, 10) * 20];
      const hits = d.int(1, n - 1);
      return { q: `在 ${a} 乘 ${b} 的矩形内均匀地取 ${n} 个随机点，${hits} 个落在区域内，估计区域的面积`, a: fr(a * b * hits, n), note: '矩形的面积乘以命中的比例' };
    }, 25),
    quiz('inverse-sampling', '逆变换抽样', '输入 u 的表达式。', 'value', (d) => {
      const [k, n, isPower] = [d.int(2, 9), d.int(2, 5), d.is()];
      return isPower ? { q: `$u$ 在 $(0,1)$ 上均匀分布，$x=g(u)$ 的分布函数为 $F(x)=x^{${n}}$（$0<x<1$），$g$ 递增，求 $g(u)$`, a: `u^{\\frac{1}{${n}}}`, note: '$g=F^{-1}$' } : { q: `$u$ 在 $(0,1)$ 上均匀分布，$x=g(u)$ 的分布函数为 $F(x)=1-e^{-${k}x}$（$x>0$），$g$ 递增，求 $g(u)$`, a: `-\\frac{\\ln(1-u)}{${k}}`, note: '$g=F^{-1}$' };
    }, 40),
    claims('monte-carlo-facts', '蒙特卡罗方法的性质', [
      ['误差与维数无关，都约为 $\\frac{1}{\\sqrt{N}}$', true, '所以它适合高维积分'],
      ['一维的光滑函数，蒙特卡罗方法比辛普森公式更快', false, '辛普森公式的误差减小得快得多'],
      ['重要性抽样在被积函数大的地方多取点', true, '减小方差'],
      ['对偶变量法用负相关的样本减小方差', true, '误差部分相消'],
      ['马尔可夫链蒙特卡罗的相邻样本是独立的', false, '它们是相关的'],
      ['梅特罗波利斯算法只要知道密度的比', true, '不需要归一化的常数'],
      ['每次运行的结果完全相同', false, '结果是随机的，除非固定种子'],
    ], 25),
  ]),
]);
