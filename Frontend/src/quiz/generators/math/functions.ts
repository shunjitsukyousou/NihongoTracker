import { group, INTERVAL, NUMBER, POINT, quiz, VALUE, yes, YES_NO } from '../quiz';
import { above, below, cube, fr, interval, isSquare, open, poly, root, rootOf, signed, sum, term, without } from '../tools';

const base = (a: number | string) => (typeof a === 'number' ? `${a}` : `\\left(${a}\\right)`);
const PARITY = '输入“奇”“偶”或“非奇非偶”（也可输入 o / e / n）。';
const odd = ['奇', '奇函数', 'odd', 'o'];
const even = ['偶', '偶函数', 'even', 'e'];
const neither = ['非奇非偶', '都不是', 'neither', 'n'];
const parityOf = (kind: 'odd' | 'even' | 'neither') => ({ odd, even, neither })[kind];

/** A question about a function from a list, with the answer odd, even, or neither. */
const parity = (name: string, title: string, note: string, rows: [string, 'odd' | 'even' | 'neither'][]) =>
  quiz(name, title, PARITY, 'word', (d) => {
    const [text, kind] = d.pick(rows);
    return { q: `$f(x)=${text}$`, a: parityOf(kind), note };
  }, 20);

const TREND = '输入“增”或“减”（也可输入 u / d）。';
const trend = (isUp: boolean) => (isUp ? ['增', '递增', '单调递增', 'up', 'u'] : ['减', '递减', '单调递减', 'down', 'd']);

/** x-3, or x for 0. */
const shift = (value: number) => (value ? `x${signed(value)}` : 'x');

export const functions = group('functions', '函数', [
  group('function-values', '函数值', [
    quiz('function-value', '代入求值', NUMBER, 'number', (d) => {
      const [a, b, c, x] = [d.other(-3, 3), d.int(-6, 6), d.int(-9, 9), d.int(-4, 4)];
      return { q: `$f(x)=${poly([a, b, c])}$，求 $f(${x})$`, a: a * x * x + b * x + c, wrong: [-a * x * x + b * x + c, a * x * x - b * x + c, a * x * x + b * x - c, 2 * a * x + b * x + c, (a * x) ** 2 + b * x + c], note: '代入负数时要加括号' };
    }),
    quiz('function-inner', '已知 f(kx+b) 求值', NUMBER, 'number', (d) => {
      const [k, b, m, n, t] = [d.int(2, 4), d.other(-5, 5), d.other(-3, 3), d.other(-5, 5), d.int(-4, 5)];
      return { q: `已知 $f(${sum([k, 'x'], [b, ''])})=${sum([m, 'x'], [n, ''])}$，求 $f(${k * t + b})$`, a: m * t + n, note: '先求出使括号内等于该数的 $x$' };
    }, 45),
    quiz('function-composed', '复合函数求值', NUMBER, 'number', (d) => {
      const [a, b, m, n, x] = [d.other(-3, 3), d.int(-5, 5), d.other(-3, 3), d.int(-5, 5), d.int(-3, 3)];
      return { q: `$f(x)=${poly([a, 0, b])}$，$g(x)=${sum([m, 'x'], [n, ''])}$，求 $f(g(${x}))$`, a: a * (m * x + n) ** 2 + b, note: '由内向外：先算 $g$，再算 $f$' };
    }, 45),
    quiz('function-from-inner', '由 f(x+a) 求 f(x)', '输入 f(x)。', 'value', (d) => {
      const [a, m, n] = [d.other(-6, 6), d.other(-4, 4), d.int(-9, 9)];
      return { q: `已知 $f(${shift(a)})=${sum([m, 'x'], [n, ''])}$，求 $f(x)$`, a: sum([m, 'x'], [n - m * a, '']), note: '令 $t=x+a$，则 $x=t-a$' };
    }, 45),
    quiz('piecewise-value', '分段函数求值', NUMBER, 'number', (d) => {
      const [c, a, b, m, n] = [d.int(-3, 3), d.other(-3, 3), d.int(-6, 6), d.other(-3, 3), d.int(-6, 6)];
      const x = c + d.int(-3, 3);
      return { q: `当 $x<${c}$ 时 $f(x)=${sum([a, 'x'], [b, ''])}$，当 $x\\ge${c}$ 时 $f(x)=${poly([m, 0, n])}$，求 $f(${x})$`, a: x < c ? a * x + b : m * x * x + n };
    }),
  ]),
  group('domains', '定义域', [
    quiz('domain-root', '二次根式', INTERVAL, 'set', (d) => {
      const [k, x] = [d.int(1, 4), d.int(-8, 8)];
      return { q: `函数 $y=\\sqrt{${sum([k, 'x'], [-k * x, ''])}}$ 的定义域`, a: above(x, true), note: '被开方数 $\\ge0$' };
    }, 20),
    quiz('domain-root-turned', '二次根式（系数为负）', INTERVAL, 'set', (d) => {
      const [k, x] = [d.int(1, 4), d.other(-8, 8)];
      return { q: `函数 $y=\\sqrt{${sum([-k, 'x'], [k * x, ''])}}$ 的定义域`, a: below(x, true), note: '被开方数 $\\ge0$，除以负数时不等号变向' };
    }, 25),
    quiz('domain-fraction', '分式', INTERVAL, 'set', (d) => {
      const [k, x] = [d.int(1, 4), d.int(-8, 8)];
      return { q: `函数 $y=\\frac{${d.int(1, 9)}}{${sum([k, 'x'], [-k * x, ''])}}$ 的定义域`, a: without(x), note: '分母不为零' };
    }, 20),
    quiz('domain-cancel', '可以约分的分式', INTERVAL, 'set', (d) => {
      const a = d.other(-7, 7);
      return { q: `函数 $y=\\frac{x^2-${a * a}}{${shift(-a)}}$ 的定义域`, a: without(a), note: '先求定义域，再约分' };
    }, 20),
    quiz('domain-two-zeros', '分母为二次式', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      return { q: `函数 $y=\\frac{1}{${poly([1, -p - q, p * q])}}$ 的定义域`, a: without(p, q), note: '分母不为零' };
    }, 45),
    quiz('domain-root-below', '根式在分母', INTERVAL, 'set', (d) => {
      const x = d.int(-9, 9);
      return { q: `函数 $y=\\frac{1}{\\sqrt{${shift(-x)}}}$ 的定义域`, a: above(x), note: '根式在分母时被开方数 $>0$，因为它还不能为零' };
    }, 20),
    quiz('domain-root-over', '根式在分子', INTERVAL, 'set', (d) => {
      const x = d.int(-7, 4);
      const hole = x + d.int(1, 5);
      return { q: `函数 $y=\\frac{\\sqrt{${shift(-x)}}}{${shift(-hole)}}$ 的定义域`, a: `${interval(x, hole, true, false)}\\cup${above(hole)}`, note: '同时满足：被开方数 $\\ge0$，且分母不为零' };
    }, 45),
    quiz('domain-root-plus', '分式与根式之和', INTERVAL, 'set', (d) => {
      const hole = d.other(-6, 6);
      const x = hole + d.int(1, 4);
      return { q: `函数 $y=\\frac{1}{${shift(-hole)}}+\\sqrt{${x || ''}-x}$ 的定义域`, a: `${below(hole)}\\cup${interval(hole, x, false, true)}`, note: '取各部分定义域的交集' };
    }, 45),
    quiz('domain-root-quadratic', '被开方数为二次式', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -6, 6);
      const isUp = d.is();
      return { q: `函数 $y=\\sqrt{${isUp ? poly([1, -p - q, p * q]) : poly([-1, p + q, -p * q])}}$ 的定义域`, a: isUp ? `${below(p, true)}\\cup${above(q, true)}` : interval(p, q, true, true), note: '解一元二次不等式 $\\ge0$' };
    }, 60),
    quiz('domain-cube-root', '立方根在分母', INTERVAL, 'set', (d) => {
      const x = d.int(-9, 9);
      return { q: `函数 $y=\\frac{1}{${cube(shift(-x))}}$ 的定义域`, a: without(x), note: '立方根的被开方数可以为负' };
    }, 20),
    quiz('domain-log', '对数函数', INTERVAL, 'set', (d) => {
      const [k, x] = [d.pick([1, 2, 3, -1, -2]), d.other(-8, 8)];
      return { q: `函数 $y=\\${d.pick(['ln', 'lg'])}(${sum([k, 'x'], [-k * x, ''])})$ 的定义域`, a: k > 0 ? above(x) : below(x), note: '真数 $>0$' };
    }, 20),
    quiz('domain-log-below', '对数在分母', INTERVAL, 'set', (d) => {
      const x = d.int(-8, 8);
      return { q: `函数 $y=\\frac{1}{\\lg(${shift(-x)})}$ 的定义域`, a: `${open(x, x + 1)}\\cup${above(x + 1)}`, note: '真数 $>0$，且对数在 1 处为零' };
    }, 30),
    quiz('domain-log-absolute', '绝对值的对数在分母', INTERVAL, 'set', (d) => {
      const x = d.int(-8, 8);
      return { q: `函数 $y=\\frac{1}{\\lg|${shift(-x)}|}$ 的定义域`, a: without(x - 1, x, x + 1), note: '$|x-a|$ 既不为 0 也不为 1' };
    }, 45),
    quiz('domain-root-log', '根式与对数之和', INTERVAL, 'set', (d) => {
      const [a, b] = d.several(2, -7, 7);
      return { q: `函数 $y=\\sqrt{${shift(-a)}}+\\lg(${b || ''}-x)$ 的定义域`, a: interval(a, b, true, false), note: '被开方数 $\\ge0$，且真数 $>0$' };
    }, 30),
  ]),
  group('domain-composite', '复合函数的定义域', [
    quiz('domain-shifted', 'f(x+a)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 8);
      const [a, isIn] = [d.other(-6, 6), d.is()];
      return { q: `已知 $f(x)$ 的定义域为 $${interval(p, q, isIn, isIn)}$，求 $f(${shift(a)})$ 的定义域`, a: interval(p - a, q - a, isIn, isIn), wrong: [interval(p + a, q + a, isIn, isIn), interval(p, q, isIn, isIn), interval(p - a, q - a, !isIn, !isIn), interval(p - a, q + a, isIn, isIn)].filter((set) => q + a > p - a || set !== interval(p - a, q + a, isIn, isIn)), note: '括号内的取值要在 $f$ 的定义域内' };
    }),
    quiz('domain-stretched', 'f(kx)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -9, 9);
      const [k, isIn] = [d.int(2, 5), d.is()];
      return { q: `已知 $f(x)$ 的定义域为 $${interval(p, q, isIn, isIn)}$，求 $f(${k}x)$ 的定义域`, a: interval(fr(p, k), fr(q, k), isIn, isIn), wrong: [interval(k * p, k * q, isIn, isIn), interval(p, q, isIn, isIn), interval(fr(p, k), fr(q, k), !isIn, !isIn), interval(p - k, q - k, isIn, isIn)], note: '括号内的取值要在 $f$ 的定义域内' };
    }),
    quiz('domain-linear-inside', 'f(kx+b)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 8);
      const [k, b, isIn] = [d.int(2, 4), d.other(-5, 5), d.is()];
      return { q: `已知 $f(x)$ 的定义域为 $${interval(p, q, isIn, isIn)}$，求 $f(${sum([k, 'x'], [b, ''])})$ 的定义域`, a: interval(fr(p - b, k), fr(q - b, k), isIn, isIn), wrong: [interval(k * p + b, k * q + b, isIn, isIn), interval(fr(p + b, k), fr(q + b, k), isIn, isIn), interval(p - b, q - b, isIn, isIn), interval(fr(p - b, k), fr(q - b, k), !isIn, !isIn)], note: '括号内的取值要在 $f$ 的定义域内' };
    }, 45),
    quiz('domain-square-inside', 'f(x^2-c)', INTERVAL, 'set', (d) => {
      const [m, n] = d.several(2, 0, 4);
      const c = d.int(1, 6);
      return { q: `已知 $f(x)$ 的定义域为 $${open(m * m - c, n * n - c)}$，求 $f(x^2-${c})$ 的定义域`, a: m ? `${open(-n, -m)}\\cup${open(m, n)}` : `${open(-n, 0)}\\cup${open(0, n)}`, note: '解 $p<x^2-c<q$，注意还有负的部分' };
    }, 60),
    quiz('domain-back', '由 f(x+a) 求 f(x) 的定义域', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 8);
      const [k, b] = [d.int(1, 3), d.other(-6, 6)];
      return { q: `已知 $f(${sum([k, 'x'], [b, ''])})$ 的定义域为 $${interval(p, q, true, true)}$，求 $f(x)$ 的定义域`, a: interval(k * p + b, k * q + b, true, true), wrong: [interval(fr(p - b, k), fr(q - b, k), true, true), interval(p, q, true, true), interval(k * p - b, k * q - b, true, true), interval(k * (p + b), k * (q + b), true, true)], note: '括号内的取值范围就是 $f$ 的定义域' };
    }, 45),
  ]),
  group('ranges', '值域', [
    quiz('range-square', 'x^2+c', INTERVAL, 'set', (d) => {
      const [k, c] = [d.other(-4, 4), d.int(-9, 9)];
      return { q: `函数 $y=${poly([k, 0, c])}$ 的值域`, a: k > 0 ? above(c, true) : below(c, true), note: '$x^2\\ge0$' };
    }, 20),
    quiz('range-absolute', '|x|+c', INTERVAL, 'set', (d) => {
      const [k, c] = [d.sign(), d.int(-9, 9)];
      return { q: `函数 $y=${k < 0 ? '-' : ''}|${shift(d.int(-5, 5))}|${c ? signed(c) : ''}$ 的值域`, a: k > 0 ? above(c, true) : below(c, true), note: '$|x|\\ge0$' };
    }, 20),
    quiz('range-vertex', '二次函数', INTERVAL, 'set', (d) => {
      const [k, h, c] = [d.pick([1, 1, 2, -1, -2]), d.other(-5, 5), d.int(-9, 9)];
      return { q: `函数 $y=${poly([k, -2 * k * h, k * h * h + c])}$ 的值域`, a: k > 0 ? above(c, true) : below(c, true), wrong: [k > 0 ? below(c, true) : above(c, true), k > 0 ? above(k * h * h + c, true) : below(k * h * h + c, true), k > 0 ? above(h, true) : below(h, true), k > 0 ? above(c) : below(c)], note: '顶点在 $x=-\\frac{b}{2a}$' };
    }, 60),
    quiz('range-quadratic-interval', '二次函数在闭区间上', INTERVAL, 'set', (d) => {
      const [h, c] = [d.int(-3, 3), d.int(-6, 6)];
      const [left, right] = [d.int(0, 4), d.int(1, 4)];
      return { q: `求函数 $y=${poly([1, -2 * h, h * h + c])}$ 在 $${interval(h - left, h + right, true, true)}$ 上的值域`, a: interval(c, c + Math.max(left, right) ** 2, true, true), wrong: [left === right ? interval(c, c + left ** 2 + 1, true, true) : interval(c + Math.min(left, right) ** 2, c + Math.max(left, right) ** 2, true, true), interval(c, c + Math.min(left, right) ** 2 || c + 1, true, true), above(c, true), interval(c, c + Math.max(left, right) ** 2, true, false)].filter((set) => !set.includes(`[${c},${c}\\right`)), note: '比较顶点与两个端点' };
    }, 75),
    quiz('range-one-over', '1/(x^2+c)', INTERVAL, 'set', (d) => {
      const [k, c, isSquared] = [d.int(1, 6), d.int(1, 9), d.is()];
      return { q: `函数 $y=\\frac{${k}}{${isSquared ? 'x^2' : '|x|'}+${c}}$ 的值域`, a: interval(0, fr(k, c), false, true), note: '分母不小于 $c$，而分式的值取不到 0' };
    }),
    quiz('range-exponential', 'a^x+c', INTERVAL, 'set', (d) => {
      const [a, c, k] = [d.pick<number | string>([2, 3, 5, '\\frac{1}{2}']), d.int(-9, 9), d.sign()];
      return { q: `函数 $y=${k < 0 ? '-' : ''}${base(a)}^x${c ? signed(c) : ''}$ 的值域`, a: k > 0 ? above(c) : below(c), note: '$a^x>0$，取不到 0' };
    }, 20),
    quiz('range-root', '根式加常数', INTERVAL, 'set', (d) => {
      const [c, k] = [d.int(-9, 9), d.sign()];
      return { q: `函数 $y=${k < 0 ? '-' : ''}\\sqrt{${shift(d.int(-6, 6))}}${c ? signed(c) : ''}$ 的值域`, a: k > 0 ? above(c, true) : below(c, true), note: '$\\sqrt{x}\\ge0$' };
    }, 20),
  ]),
  group('inverse-functions', '反函数', [
    quiz('inverse-linear', '一次函数的反函数', '输入 y = ...', 'value', (d) => {
      const [k, b] = [d.other(-6, 6, 1), d.other(-9, 9)];
      return { q: `求 $y=${sum([k, 'x'], [b, ''])}$ 的反函数`, a: k === -1 ? `y=-x${signed(b)}` : `y=${k < 0 ? '-' : ''}\\frac{x${signed(-b)}}{${Math.abs(k)}}`, note: '先解出 $x$，再交换 $x$ 与 $y$' };
    }),
    quiz('inverse-cubic', '三次函数的反函数', '输入 y = ...，可以用 cbrt()。', 'value', (d) => {
      const b = d.other(-9, 9);
      return { q: `求 $y=x^3${signed(b)}$ 的反函数`, a: `y=${cube(`x${signed(-b)}`)}`, note: '先解出 $x$，再交换 $x$ 与 $y$' };
    }),
    quiz('inverse-fraction', '分式函数的反函数', '输入 y = ...', 'value', (d) => {
      for (;;) {
        const [a, b, c, e] = [d.int(-4, 4), d.other(-5, 5), d.int(1, 4), d.other(-5, 5)];
        if (a * e - b * c) return { q: `求 $y=\\frac{${sum([a, 'x'], [b, ''])}}{${sum([c, 'x'], [e, ''])}}$ 的反函数`, a: `y=\\frac{${sum([-e, 'x'], [b, ''])}}{${sum([c, 'x'], [-a, ''])}}`, note: '$y=\\frac{ax+b}{cx+d}$ 的反函数为 $y=\\frac{-dx+b}{cx-a}$' };
      }
    }, 90),
    quiz('inverse-exponential', '指数函数的反函数', '输入 y = ...，例如 log_2(x)。', 'value', (d) => {
      const [a, b] = [d.pick(['e', '2', '3', '5', '10']), d.int(-5, 5)];
      const inner = b ? `x${signed(-b)}` : 'x';
      return { q: `求 $y=${a}^x${b ? signed(b) : ''}$ 的反函数`, a: a === 'e' ? `y=\\ln(${inner})` : `y=\\log_{${a}}(${inner})`, note: '$y=a^x$ 与 $y=\\log_a x$ 互为反函数' };
    }),
    quiz('inverse-logarithm', '对数函数的反函数', '输入 y = ...', 'value', (d) => {
      const [a, b] = [d.pick(['e', '2', '3', '10']), d.int(-5, 5)];
      return { q: `求 $y=${a === 'e' ? '\\ln' : `\\log_{${a}}`}(${shift(b)})$ 的反函数`, a: `y=${a}^x${b ? signed(-b) : ''}`, note: '$y=\\log_a x$ 与 $y=a^x$ 互为反函数' };
    }),
    quiz('inverse-value', '反函数的值', NUMBER, 'number', (d) => {
      const [k, b, x] = [d.other(-5, 5), d.int(-9, 9), d.int(-6, 6)];
      return { q: `$f(x)=${sum([k, 'x'], [b, ''])}$，求 $f^{-1}(${k * x + b})$`, a: x, note: '$f^{-1}(c)$ 是满足 $f(x)=c$ 的 $x$' };
    }),
    quiz('inverse-point', '反函数图象上的点', POINT, 'tuple', (d) => {
      const [a, b] = [d.int(-9, 9), d.int(-9, 9)];
      return { q: `点 $(${a},${b})$ 在 $f$ 的图象上，则 $f^{-1}$ 的图象必过哪个点？`, a: `(${b},${a})`, note: '两个图象关于直线 $y=x$ 对称' };
    }, 16),
  ]),
  group('parity', '奇偶性', [
    parity('parity-powers', '幂函数', '奇次幂为奇函数，偶次幂为偶函数，非零常数函数为偶函数', [
      ['x^2', 'even'], ['x^3', 'odd'], ['x', 'odd'], ['x^4', 'even'], ['x^{-1}', 'odd'], ['x^{-2}', 'even'], ['5', 'even'], ['-x', 'odd'], ['3x^5', 'odd'],
    ]),
    parity('parity-sums', '多项式', '各项全为奇：奇函数；全为偶：偶函数；两种都有：非奇非偶', [
      ['x^3+x', 'odd'], ['x^2+1', 'even'], ['x^2+x', 'neither'], ['x^3+1', 'neither'], ['x^4-3x^2', 'even'], ['x-\\frac{1}{x}', 'odd'],
      ['(x+1)^2', 'neither'], ['x^5-2x^3', 'odd'], ['2x+1', 'neither'], ['x^2-2x+1', 'neither'],
    ]),
    parity('parity-trig', '三角函数', '$\\cos$ 为偶函数，$\\sin$ 与 $\\tan$ 为奇函数', [
      ['\\sin x', 'odd'], ['\\cos x', 'even'], ['\\tan x', 'odd'], ['\\sin 2x', 'odd'], ['\\cos 3x', 'even'], ['\\sin x+1', 'neither'],
      ['\\cos x+1', 'even'], ['\\sin x+\\cos x', 'neither'], ['\\sin^2 x', 'even'], ['\\tan 3x', 'odd'],
    ]),
    parity('parity-products', '函数之积', '奇 × 奇 = 偶，奇 × 偶 = 奇', [
      ['x\\sin x', 'even'], ['x\\cos x', 'odd'], ['x^2\\sin x', 'odd'], ['x^2\\cos x', 'even'], ['\\sin x\\cos x', 'odd'], ['x|x|', 'odd'], ['x^3\\tan x', 'even'],
    ]),
    parity('parity-exponential', '指数、对数与绝对值', '比较 $f(-x)$ 与 $f(x)$，并看定义域是否关于原点对称', [
      ['2^x', 'neither'], ['2^x+2^{-x}', 'even'], ['2^x-2^{-x}', 'odd'], ['\\ln x', 'neither'], ['\\ln|x|', 'even'], ['|x|', 'even'],
      ['|x+1|', 'neither'], ['e^{|x|}', 'even'], ['\\ln(x^2+1)', 'even'], ['\\sqrt{x}', 'neither'],
    ]),
    quiz('odd-value', '奇函数求值', NUMBER, 'number', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$f$ 是奇函数，$f(${x})=${y}$，求 $f(${-x})$`, a: -y, note: '奇函数：$f(-x)=-f(x)$' };
    }, 12),
    quiz('even-value', '偶函数求值', NUMBER, 'number', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$f$ 是偶函数，$f(${x})=${y}$，求 $f(${-x})$`, a: y, note: '偶函数：$f(-x)=f(x)$' };
    }, 12),
    quiz('odd-plus-constant', '奇函数加常数', NUMBER, 'number', (d) => {
      const [a, b, c, x] = [d.pick(['ax^3+bx', 'ax^5+bx^3', 'a\\sin x+bx']), d.other(-9, 9), d.other(-9, 9), d.int(1, 5)];
      return { q: `$f(x)=${a}${signed(c)}$，$f(${x})=${b}$，求 $f(${-x})$`, a: 2 * c - b, note: '若 $f(x)-c$ 为奇函数，则 $f(x)+f(-x)=2c$' };
    }, 45),
    quiz('parity-parameter', '由偶函数求参数', '输入 a。', 'number', (d) => {
      const [m, c] = [d.other(-9, 9), d.int(-9, 9)];
      return { q: `$f(x)=x^2+(a${signed(m)})x${c ? signed(c) : ''}$ 是偶函数，求 $a$`, a: -m, note: '偶函数不含奇次项' };
    }, 20),
  ]),
  group('monotonicity', '单调性', [
    quiz('trend-linear', '一次函数', TREND, 'word', (d) => {
      const [k, b] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$y=${d.is() ? sum([k, 'x'], [b, '']) : `${b}${signed(k)}x`}$`.replace(/([+-])1x/, '$1x'), a: trend(k > 0), note: '斜率为正时单调递增' };
    }, 12),
    quiz('trend-exponential', '指数函数', TREND, 'word', (d) => {
      const [text, isUp] = d.pick<[string, boolean]>([
        ['2^x', true], ['3^x', true], ['\\left(\\frac{1}{2}\\right)^x', false], ['2^{-x}', false], ['0.9^x', false], ['1.1^x', true],
        ['-2^x', false], ['\\left(\\frac{1}{3}\\right)^{-x}', true], ['e^{-x}', false], ['-0.5^x', true], ['\\pi^x', true],
      ]);
      return { q: `$y=${text}$`, a: trend(isUp), note: '$a>1$ 时 $a^x$ 单调递增，$0<a<1$ 时单调递减' };
    }, 12),
    quiz('trend-logarithm', '对数函数', TREND, 'word', (d) => {
      const [text, isUp] = d.pick<[string, boolean]>([
        ['\\ln x', true], ['\\lg x', true], ['\\log_2 x', true], ['\\log_{0.5}x', false], ['\\log_{\\frac{1}{3}}x', false], ['-\\ln x', false],
        ['-\\log_{0.2}x', true], ['\\log_{1.5}x', true], ['\\log_{0.9}x', false],
      ]);
      return { q: `$y=${text}$（$x>0$）`, a: trend(isUp), note: '$a>1$ 时 $\\log_a x$ 单调递增，$0<a<1$ 时单调递减' };
    }, 12),
    quiz('trend-power', '幂函数（x > 0）', TREND, 'word', (d) => {
      const p = fr(d.other(-5, 5), d.int(1, 3));
      return { q: `$y=x^{${p}}$（$x>0$）`, a: trend(p.n > 0), note: '当 $x>0$ 时，$p>0$ 则 $x^p$ 单调递增，$p<0$ 则单调递减' };
    }, 12),
    quiz('trend-negative-side', '幂函数（x < 0）', TREND, 'word', (d) => {
      const [text, isUp] = d.pick<[string, boolean]>([
        ['x^2', false], ['x^3', true], ['\\frac{1}{x}', false], ['x^4', false], ['|x|', false], ['-x^2', true], ['\\frac{1}{x^2}', true], ['-\\frac{1}{x}', true], ['-|x|', true],
      ]);
      return { q: `$y=${text}$（$x<0$）`, a: trend(isUp), note: '偶函数在对称区间上单调性相反，奇函数则相同' };
    }, 16),
    quiz('increasing-quadratic', '二次函数的单调区间', INTERVAL, 'set', (d) => {
      const [k, h, isUp, c] = [d.pick([1, 1, 2, -1, -2]), d.int(-6, 6), d.is(), d.int(-9, 9)];
      const isRight = k > 0 === isUp;
      return { q: `求函数 $y=${poly([k, -2 * k * h, c])}$ 的单调递${isUp ? '增' : '减'}区间（包括端点）`, a: isRight ? above(h, true) : below(h, true), note: '在 $x=-\\frac{b}{2a}$ 处改变单调性' };
    }, 45),
    quiz('increasing-absolute', '|x-a| 的单调区间', INTERVAL, 'set', (d) => {
      const [h, isUp] = [d.int(-9, 9), d.is()];
      return { q: `求函数 $y=|${shift(-h)}|$ 的单调递${isUp ? '增' : '减'}区间（包括端点）`, a: isUp ? above(h, true) : below(h, true), note: '在 $x=a$ 处改变单调性' };
    }, 20),
    quiz('increasing-parameter', '由单调性求参数', INTERVAL, 'set', (d) => {
      const h = d.int(-6, 6);
      return { q: `$x^2-2ax+1$ 在 $${above(h, true)}$ 上单调递增，求 $a$ 的取值范围`, a: below(h, true), note: '对称轴 $x=a$ 不在区间左端点的右侧' };
    }, 45),
    quiz('monotone-order', '解 f(x) < f(a)', INTERVAL, 'set', (d) => {
      const [m, a, isUp] = [d.other(-6, 6), d.int(-6, 6), d.is()];
      return { q: `$f$ 在 $\\mathbb{R}$ 上单调递${isUp ? '增' : '减'}，解不等式 $f(${shift(m)})<f(${a})$`, a: isUp ? below(a - m) : above(a - m), note: '增函数保持不等号方向，减函数改变方向' };
    }),
  ]),
  group('power-functions', '幂函数的性质', [
    quiz('power-domain', '定义域', INTERVAL, 'set', (d) => {
      const [text, domain] = d.pick([
        ['x^{\\frac{1}{2}}', above(0, true)], ['x^{\\frac{3}{2}}', above(0, true)], ['x^{-\\frac{1}{2}}', above(0)], ['x^{\\frac{1}{3}}', '\\mathbb{R}'], ['x^{\\frac{2}{3}}', '\\mathbb{R}'],
        ['x^{-1}', without(0)], ['x^{-2}', without(0)], ['x^{-\\frac{1}{3}}', without(0)], ['x^{3}', '\\mathbb{R}'], ['x^{\\frac{3}{4}}', above(0, true)], ['x^{-\\frac{3}{2}}', above(0)],
      ]);
      return { q: `函数 $y=${text}$ 的定义域`, a: domain, note: '$x^{\\frac{m}{n}}=\\sqrt[n]{x^m}$：开偶次方要求 $\\ge0$，负指数要求 $\\ne0$' };
    }, 20),
    quiz('power-parity', '幂函数的奇偶性', PARITY, 'word', (d) => {
      const [n, isNegative] = [d.pick([1, 3, 5, 2, 4]), d.is(0.3)];
      const p = fr((isNegative ? -1 : 1) * d.int(1, 5), n);
      const kind = p.d % 2 === 0 ? 'neither' : p.n % 2 ? 'odd' : 'even';
      return { q: `$y=x^{${p}}$`, a: parityOf(kind), note: '$x^{\\frac{m}{n}}$ 化为最简分数后：$n$ 为偶数则非奇非偶，否则由 $m$ 的奇偶决定' };
    }, 20),
    quiz('power-find', '由图象上的点求指数', '输入指数。', 'number', (d) => {
      const [a, p] = d.pick<[number, [number, number]]>([[2, [3, 1]], [4, [1, 2]], [2, [-2, 1]], [8, [1, 3]], [9, [1, 2]], [3, [-1, 1]], [4, [3, 2]], [8, [2, 3]], [16, [1, 4]], [9, [-1, 2]], [2, [5, 1]]]);
      const value = a ** (p[0] / p[1]);
      const text = value >= 1 ? `${Math.round(value)}` : `\\frac{1}{${Math.round(1 / value)}}`;
      return { q: `幂函数 $y=x^k$ 的图象过点 $\\left(${a},${text}\\right)$，求 $k$`, a: fr(...p), note: '把两个数写成同底数的幂' };
    }, 45),
    quiz('power-point', '幂函数的定点', POINT, 'tuple', (d) => {
      const [a, b] = [d.int(-6, 6), d.int(-6, 6)];
      return { q: `函数 $y=(${shift(-a)})^k${b ? signed(b) : ''}$ 的图象恒过哪个定点？`, a: `(${a + 1},${b + 1})`, note: '$y=x^k$ 恒过点 $(1,1)$' };
    }),
  ]),
  group('same-functions', '同一函数', [
    quiz('same-function-domain', '定义域是否相同', '定义域相同吗？输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
      const [f, g, isSame] = d.pick<[string, string, boolean]>([
        ['x', '\\frac{x^2}{x}', false], ['x', '(\\sqrt{x})^2', false], ['x', '\\sqrt[3]{x^3}', true], ['|x|', '\\sqrt{x^2}', true], ['\\ln x^2', '2\\ln x', false],
        ['x+1', '\\frac{x^2-1}{x-1}', false], ['1', 'x^0', false], ['1', '\\sin^2x+\\cos^2x', true], ['x', '\\ln e^x', true], ['x', 'e^{\\ln x}', false],
      ]);
      return { q: `$f(x)=${f}$，$g(x)=${g}$`, a: yes(isSame), note: '定义域不同的两个函数一定不是同一函数' };
    }, 20),
    quiz('same-function', '是否为同一函数', YES_NO, 'word', (d) => {
      const [f, g, isSame] = d.pick<[string, string, boolean]>([
        ['x', '\\sqrt{x^2}', false], ['|x|', '\\sqrt{x^2}', true], ['x', '\\sqrt[3]{x^3}', true], ['x', '(\\sqrt{x})^2', false], ['x', '(\\sqrt[3]{x})^3', true],
        ['x^2-1', '\\frac{x^4-1}{x^2+1}', true], ['x-1', '\\frac{x^2-1}{x+1}', false], ['x', '\\frac{x^3+x}{x^2+1}', true], ['x', '\\lg 10^x', true], ['x', '10^{\\lg x}', false],
        ['x^2', 't^2', true], ['x', '|x|', false],
      ]);
      const letter = g === 't^2' ? 't' : 'x';
      return { q: `$f(x)=${f}$ 与 $g(${letter})=${g}$ 是同一函数吗？`, a: yes(isSame), note: '定义域与对应关系都要相同' };
    }, 25),
  ]),
  group('quadratic-functions', '二次函数的图象', [
    quiz('vertex-x', '对称轴', '输入 x。', 'number', (d) => {
      const [a, b, c] = [d.other(-4, 4), d.other(-9, 9), d.int(-9, 9)];
      return { q: `求 $y=${poly([a, b, c])}$ 的对称轴`, a: fr(-b, 2 * a), note: '$x=-\\frac{b}{2a}$' };
    }, 20),
    quiz('vertex-form', '由顶点式求顶点', POINT, 'tuple', (d) => {
      const [a, h, k] = [d.other(-4, 4), d.other(-9, 9), d.other(-9, 9)];
      return { q: `求 $y=${term(a, `(${shift(-h)})^2`)}${signed(k)}$ 的顶点`, a: `(${h},${k})`, note: '$y=a(x-h)^2+k$ 的顶点为 $(h,k)$' };
    }, 16),
    quiz('vertex', '由一般式求顶点', POINT, 'tuple', (d) => {
      const [a, h, k] = [d.pick([1, 1, 2, -1, -2]), d.other(-5, 5), d.int(-9, 9)];
      return { q: `求 $y=${poly([a, -2 * a * h, a * h * h + k])}$ 的顶点`, a: `(${h},${k})`, wrong: [`(${-h},${k})`, `(${h},${a * h * h + k})`, `(${h},${-k})`, `(${2 * h},${k})`, `(${-h},${a * h * h * 4 + k})`], note: '$x=-\\frac{b}{2a}$，再代入求 $y$' };
    }, 60),
    quiz('quadratic-extreme', '最大值与最小值', VALUE, 'number', (d) => {
      const [a, h, k] = [d.pick([1, 1, 2, -1, -2]), d.other(-5, 5), d.int(-9, 9)];
      return { q: `求 $${poly([a, -2 * a * h, a * h * h + k])}$ 的${a > 0 ? '最小值' : '最大值'}`, a: k, wrong: [a * h * h + k, h, -k, k - a * h * h, 2 * k], note: '$\\frac{4ac-b^2}{4a}$' };
    }, 60),
    quiz('graph-shift', '图象平移', '输入 y = ...', 'value', (d) => {
      const [across, up] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `把 $y=x^2$ 的图象向${across > 0 ? '右' : '左'}平移 ${Math.abs(across)} 个单位，再向${up > 0 ? '上' : '下'}平移 ${Math.abs(up)} 个单位`, a: `y=(${shift(-across)})^2${signed(up)}`, note: '向右平移 $h$ 个单位：把 $x$ 换成 $x-h$' };
    }),
    quiz('graph-distance', '两个零点间的距离', VALUE, 'value', (d) => {
      for (;;) {
        const [b, c] = [d.int(-7, 7), d.int(-9, 4)];
        const D = b * b - 4 * c;
        if (c && D > 0 && (isSquare(D) || d.is(0.4))) return { q: `求 $y=${poly([1, b, c])}$ 的两个零点间的距离`, a: root(D), wrong: [Math.abs(b), root(Math.abs(b * b + 4 * c)), D, rootOf(fr(D, 4)), root(Math.abs(b * b - c))], note: '$|x_1-x_2|=\\frac{\\sqrt{\\Delta}}{|a|}$' };
      }
    }, 60),
  ]),
]);
