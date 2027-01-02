import { group, INTERVAL, NUMBER, POINT, quiz, VALUE } from '../quiz';
import { above, below, fr, open, piTimes, poly, rootOf, signed, sum, surd, term, TRIPLES, type Real } from '../tools';
import { claims, EQUATION, exp, factorial, from, IN_X, limit, overPi, power, tuple } from './write';

/** A rule and the question for its derivative. `calculus.test.ts` reads this form and computes the derivative again. */
const derivative = (rule: string) => `$f(x)=${rule}$，求 $f'(x)$`;
const polyAt = (factors: number[], x: number) => factors.reduce((all, factor) => all * x + factor, 0);
const slopes = (factors: number[]) => factors.slice(0, -1).map((factor, place) => factor * (factors.length - 1 - place));

export const limits = group('limits-continuity', '极限与连续', [
  group('limits', '函数的极限', [
    quiz('limit-factor', '约去公因式', NUMBER, 'number', (d) => {
      const [a, b, c] = d.shuffled(d.several(3, -6, 6));
      return { q: `求 $${limit(a, `\\frac{${poly([1, -a - b, a * b])}}{${poly([1, -a - c, a * c])}}`)}$`, a: fr(a - b, a - c), note: '分子、分母都含因式 $x-a$，约去后再代入' };
    }, 50),
    quiz('limit-conjugate', '分子有理化', NUMBER, 'number', (d) => {
      const [a, k] = [d.int(1, 9), d.other(-9, 9)];
      return { q: `求 $${limit(0, `\\frac{\\sqrt{${sum([k, 'x'], [a * a, ''])}}-${a}}{x}`)}$`, a: fr(k, 2 * a), note: '分子、分母同乘 $\\sqrt{kx+a^2}+a$' };
    }, 50),
    quiz('one-sided-limit', '单侧极限', NUMBER, 'number', (d) => {
      const [a, b, c, e, isLeft] = [d.int(-4, 4), d.other(-5, 5), d.other(-5, 5), d.int(-6, 6), d.is()];
      return { q: `$f(x)=\\begin{cases}${sum([1, 'x^2'], [b, ''])},&x<${a}\\\\${sum([c, 'x'], [e, ''])},&x\\ge${a}\\end{cases}$，求 $${limit(`${a}^{${isLeft ? '-' : '+'}}`, 'f(x)')}$`, a: isLeft ? a * a + b : c * a + e, note: '左极限用 $x$ 较小的一段，右极限用 $x$ 较大的一段' };
    }, 30),
    claims('limit-facts', '极限的性质', [
      ['$\\lim_{x\\to a}f(x)$ 与 $f(a)$ 的值无关', true, '极限只看 $a$ 附近的值'],
      ['左极限与右极限都存在，极限就存在', false, '两者还要相等'],
      ['$\\lim_{x\\to0}\\frac{|x|}{x}$ 存在', false, '左极限为 $-1$，右极限为 1'],
      ['$\\lim_{x\\to0}x\\sin\\frac{1}{x}=0$', true, '夹逼定理：$|x\\sin\\frac{1}{x}|\\le|x|$'],
      ['$\\lim_{x\\to0}\\sin\\frac{1}{x}=0$', false, '函数不断振荡，极限不存在'],
      ['若 $f$ 与 $g$ 的极限都不存在，则 $f+g$ 的极限一定不存在', false, '取 $g=-f$'],
      ['若 $g\\le f\\le h$，且 $g$、$h$ 有相同的极限，则 $f$ 也有这个极限', true, '夹逼定理'],
      ['“$\\frac{0}{0}$”的极限一定不存在', false, '例如 $\\lim_{x\\to0}\\frac{2x}{x}=2$'],
    ]),
  ]),
  group('continuity', '连续性', [
    quiz('make-continuous', '使函数连续', '输入 k。', 'number', (d) => {
      const [a, b, c, e] = [d.other(-4, 4), d.other(-5, 5), d.int(-6, 6), d.int(-6, 6)];
      return { q: `$f(x)=\\begin{cases}${sum([1, 'x^2'], [b, 'x'], [c, ''])},&x<${a}\\\\${sum([1, 'kx'], [e, ''])},&x\\ge${a}\\end{cases}$ 在实数集上连续，求 $k$`, a: fr(a * a + b * a + c - e, a), note: '两段在分界点处的值相等' };
    }, 50),
    quiz('fill-the-hole', '补充定义', '输入 k。', 'number', (d) => {
      const [a, b, c] = d.shuffled(d.several(3, -6, 6));
      return { q: `$f(x)=\\begin{cases}\\frac{${poly([1, -a - b, a * b])}}{${sum([1, 'x'], [-a, ''])}},&x\\ne${a}\\\\k${signed(c || 7)},&x=${a}\\end{cases}$ 连续，求 $k$`, a: a - b - (c || 7), note: '$f(a)$ 要等于 $x\\to a$ 时的极限' };
    }, 50),
    quiz('kind-of-break', '间断点的类型', '输入 1 可去、2 跳跃、3 无穷。', 'word', (d) => {
      const [[a, b], kind, m] = [d.shuffled(d.several(2, -6, 6)), d.int(1, 3), d.int(1, 5)];
      const rule = kind === 1 ? `\\frac{${poly([1, -a - b, a * b])}}{${sum([1, 'x'], [-a, ''])}}` : kind === 2 ? `\\frac{${m === 1 ? '' : m}|${sum([1, 'x'], [-a, ''])}|}{${sum([1, 'x'], [-a, ''])}}` : `\\frac{${m}}{${sum([1, 'x'], [-a, ''])}}`;
      return { q: `$x=${a}$ 是 $f(x)=${rule}$ 的哪一类间断点？`, a: [`${kind}`, ['可去', '跳跃', '无穷'][kind - 1], `${['可去', '跳跃', '无穷'][kind - 1]}间断点`], note: '极限存在为可去，左右极限不等为跳跃，趋于无穷为无穷间断点' };
    }, 30),
  ]),
  group('special-limits', '重要极限', [
    quiz('sine-over-x', '含正弦的极限', NUMBER, 'number', (d) => {
      const [a, b, isBoth] = [d.int(1, 9), d.int(2, 9), d.is(0.4)];
      return { q: `求 $${limit(0, `\\frac{\\sin ${term(a, 'x')}}{${isBoth ? `\\sin ${b}x` : `${b}x`}}`)}$`, a: fr(a, b), note: '$\\lim_{x\\to0}\\frac{\\sin x}{x}=1$' };
    }, 25),
    quiz('one-minus-cosine', '含余弦的极限', NUMBER, 'number', (d) => {
      const [a, b] = [d.int(1, 9), d.int(1, 6)];
      return { q: `求 $${limit(0, `\\frac{1-\\cos ${term(a, 'x')}}{${term(b, 'x^2')}}`)}$`, a: fr(a * a, 2 * b), note: '$\\lim_{x\\to0}\\frac{1-\\cos x}{x^2}=\\frac{1}{2}$' };
    }, 35),
    quiz('exp-log-limit', '含指数与对数的极限', NUMBER, 'number', (d) => {
      const [a, b, isLog] = [d.other(-9, 9), d.int(1, 9), d.is()];
      return { q: `求 $${limit(0, `\\frac{${isLog ? `\\ln(${sum([1, ''], [a, 'x'])})` : `${exp(a)}-1`}}{${term(b, 'x')}}`)}$`, a: fr(a, b), note: '$\\lim_{x\\to0}\\frac{e^x-1}{x}=1$，$\\lim_{x\\to0}\\frac{\\ln(1+x)}{x}=1$' };
    }, 30),
    quiz('power-to-e', '1 的无穷次幂', '输入精确值，例如 e^2。', 'value', (d) => {
      const [a, b] = [d.other(-5, 5), d.int(1, 5)];
      return { q: `求 $${limit(0, `(${sum([1, ''], [a, 'x'])})^{\\frac{${b}}{x}}`)}$`, a: `e^{${a * b}}`, note: '$\\lim_{x\\to0}(1+x)^{\\frac{1}{x}}=e$' };
    }, 35),
  ]),
  group('limit-definition', '极限的精确定义', [
    quiz('largest-delta', '求最大的 δ', '输入 delta 的值。', 'number', (d) => {
      const [a, b, x, n] = [d.other(-9, 9, 1, -1), d.int(-9, 9), d.int(-5, 5), d.int(1, 20)];
      return { q: `要使 $0<|${sum([1, 'x'], [-x, ''])}|<\\delta$ 时 $|(${sum([a, 'x'], [b, ''])})-(${a * x + b})|<${n / 10}$，$\\delta$ 最大是多少？`, a: fr(n, 10 * Math.abs(a)), note: '$|a||x-x_0|<\\varepsilon$，所以 $\\delta=\\frac{\\varepsilon}{|a|}$' };
    }, 50),
    claims('epsilon-delta-facts', 'ε 与 δ 的意义', [
      ['在极限的定义中，先给出 $\\varepsilon$，再找 $\\delta$', true, '$\\forall\\varepsilon>0\\;\\exists\\delta>0$'],
      ['一个 $\\delta$ 合适时，更小的正数也合适', true, '条件变强'],
      ['一个 $\\delta$ 对某个 $\\varepsilon$ 合适时，对更小的 $\\varepsilon$ 也一定合适', false, '$\\varepsilon$ 越小，要求越高'],
      ['定义中的 $0<|x-a|$ 排除了 $x=a$', true, '极限与 $f(a)$ 无关'],
      ['要说明 $L$ 不是极限，必须对每个 $\\varepsilon$ 都找不到 $\\delta$', false, '只要有一个 $\\varepsilon$ 找不到 $\\delta$'],
      ['$\\delta$ 可以依赖于 $\\varepsilon$', true, '通常 $\\varepsilon$ 越小，$\\delta$ 越小'],
      ['$\\lim_{x\\to\\infty}f(x)=L$ 的定义用“存在 $M$，当 $x>M$ 时”', true, '用很大的数 $M$ 代替 $\\delta$'],
      ['只对 $\\varepsilon=0.01$ 找到了 $\\delta$，就证明了极限', false, '要对每个正数 $\\varepsilon$'],
    ]),
  ]),
  claims('intermediate-value', '介值定理与最值定理', [
    ['$f$ 在 $[a,b]$ 上连续，$f(a)<0<f(b)$，则 $f$ 在 $(a,b)$ 内有零点', true, '介值定理'],
    ['$f(a)<0<f(b)$，则 $f$ 在 $(a,b)$ 内一定有零点', false, '还需要连续'],
    ['$f$ 在 $[a,b]$ 上连续，$f(a)f(b)>0$，则 $f$ 在 $(a,b)$ 内没有零点', false, '例如 $x^2-1$ 在 $[-2,2]$ 上'],
    ['闭区间上的连续函数有最大值与最小值', true, '最值定理'],
    ['开区间上的连续函数一定有最大值', false, '$y=x$ 在 $(0,1)$ 上没有'],
    ['$x^3+x-1=0$ 在 $(0,1)$ 内有解', true, '$f(0)=-1$，$f(1)=1$'],
    ['$\\cos x=x$ 在 $\\left(0,\\frac{\\pi}{2}\\right)$ 内有解', true, '$\\cos x-x$ 在两端异号'],
    ['奇数次的实系数多项式至少有一个实根', true, '两端趋于相反的无穷'],
    ['$f(x)=\\frac{1}{x}$，$f(-1)<0<f(1)$，所以 $f$ 在 $(-1,1)$ 内有零点', false, '它在 0 处不连续'],
    ['介值定理还给出零点的个数', false, '它只说明至少有一个'],
  ]),
  group('limits-infinity', '无穷远处的极限', [
    quiz('rational-at-infinity', '有理函数', NUMBER, 'number', (d) => {
      const [n, a, b, c, e, isLower] = [d.int(1, 3), d.other(-9, 9), d.other(-9, 9), d.other(-9, 9), d.other(-9, 9), d.is(0.25)];
      return { q: `求 $${limit('\\infty', `\\frac{${sum([a, power('x', n)], [b, ''])}}{${sum([c, power('x', n + Number(isLower))], [e, ''])}}`)}$`, a: isLower ? 0 : fr(a, c), note: '同除以 $x$ 的最高次幂' };
    }, 25),
    quiz('root-at-minus-infinity', '负无穷与根式', NUMBER, 'number', (d) => {
      const [a, b, c, isMinus] = [d.int(1, 6), d.other(-9, 9), d.int(1, 9), d.is(0.7)];
      return { q: `求 $${limit(isMinus ? '-\\infty' : '+\\infty', `\\frac{\\sqrt{${sum([a * a, 'x^2'], [b, 'x'])}}}{${term(c, 'x')}}`)}$`, a: fr(isMinus ? -a : a, c), note: '$x<0$ 时 $\\sqrt{x^2}=-x$' };
    }, 50),
    quiz('root-gap-at-infinity', '根式之差', NUMBER, 'number', (d) => {
      const [a, b] = d.shuffled(d.several(2, -9, 9));
      return { q: `求 $${limit('+\\infty', `\\left(\\sqrt{${sum([1, 'x^2'], [a, 'x'])}}-\\sqrt{${sum([1, 'x^2'], [b, 'x'])}}\\right)`)}$`, a: fr(a - b, 2), note: '分子有理化，再同除以 $x$' };
    }, 60),
  ]),
]);

/** Rules that need the logarithm first, with their derivatives. */
const LOGARITHMIC: [string, string][] = [
  ['x^x', 'x^x(\\ln x+1)'], ['x^{2x}', '2x^{2x}(\\ln x+1)'], ['x^{\\sin x}', 'x^{\\sin x}\\left(\\cos x\\ln x+\\frac{\\sin x}{x}\\right)'],
  ['x^{\\sqrt{x}}', 'x^{\\sqrt{x}}\\frac{\\ln x+2}{2\\sqrt{x}}'], ['x^{\\ln x}', '\\frac{2\\ln x}{x}x^{\\ln x}'], ['x^{\\frac{1}{x}}', 'x^{\\frac{1}{x}}\\frac{1-\\ln x}{x^2}'],
  ['x^{-x}', '-x^{-x}(\\ln x+1)'], ['(x^2+1)^x', '(x^2+1)^x\\left(\\ln(x^2+1)+\\frac{2x^2}{x^2+1}\\right)'], ['x^{x^2}', 'x^{x^2}(2x\\ln x+x)'], ['x^{\\cos x}', 'x^{\\cos x}\\left(\\frac{\\cos x}{x}-\\sin x\\ln x\\right)'],
];
/** A chain of two rules: what is inside, and its derivative. */
const INNER: [string, string][] = [['x^2', '2x'], ['x^3', '3x^2'], ['\\sqrt{x}', '\\frac{1}{2\\sqrt{x}}'], ['\\ln x', '\\frac{1}{x}'], ['e^x', 'e^x'], ['\\sin x', '\\cos x'], ['\\frac{1}{x}', '\\left(-\\frac{1}{x^2}\\right)']];

export const derivatives = group('derivatives', '导数', [
  group('derivative-concept', '导数的概念', [
    quiz('average-rate', '平均变化率', NUMBER, 'number', (d) => {
      const [f, [a, b]] = [[d.other(-3, 3), d.int(-5, 5), d.int(-9, 9)], d.several(2, -4, 5)];
      return { q: `求 $f(x)=${poly(f)}$ 在 $[${a},${b}]$ 上的平均变化率`, a: fr(polyAt(f, b) - polyAt(f, a), b - a), note: '$\\frac{f(b)-f(a)}{b-a}$' };
    }, 40),
    quiz('derivative-as-limit', '由定义求极限', NUMBER, 'number', (d) => {
      const [m, k, c] = [d.other(-9, 9), d.other(-4, 4, 1), d.int(1, 4)];
      return { q: `$f'(2)=${m}$，求 $\\lim_{h\\to0}\\frac{f(${sum([2, ''], [k, 'h'])})-f(2)}{${term(c, 'h')}}$`, a: fr(m * k, c), note: '凑成 $\\frac{f(a+kh)-f(a)}{kh}$，它的极限是 $f\'(a)$' };
    }, 45),
    claims('derivative-facts', '可导与连续', [
      ['可导的函数一定连续', true, '差商的分母趋于 0，所以分子也趋于 0'],
      ['连续的函数一定可导', false, '$|x|$ 在 0 处连续而不可导'],
      ['$f\'(a)$ 是曲线在 $x=a$ 处切线的斜率', true, '割线斜率的极限'],
      ['$y=\\sqrt[3]{x}$ 在 $x=0$ 处可导', false, '切线竖直，斜率为无穷'],
      ['位移的导数是速度', true, '瞬时变化率'],
      ['$|x-1|$ 在 $x=1$ 处可导', false, '左导数为 $-1$，右导数为 1'],
      ['若 $f\'(a)=0$，则 $f$ 在 $a$ 处一定有极值', false, '$x^3$ 在 0 处没有极值'],
      ['$x|x|$ 在 $x=0$ 处可导', true, '差商为 $|h|$，极限是 0'],
    ]),
  ]),
  group('derivative-rules', '求导法则', [
    quiz('differentiate-polynomial', '多项式', IN_X, 'value', (d) => {
      const f = [d.int(-4, 4), d.other(-6, 6), d.int(-9, 9), d.other(-9, 9)];
      return { q: derivative(poly(f)), a: poly(slopes(f)), note: '$(x^n)\'=nx^{n-1}$' };
    }, 30),
    quiz('differentiate-power', '负指数与分数指数', IN_X, 'value', (d) => {
      const [k, n] = [d.int(1, 9), d.int(1, 5)];
      if (d.is()) return { q: derivative(`\\frac{${k}}{${power('x', n)}}`), a: `-\\frac{${k * n}}{x^{${n + 1}}}`, note: '写成 $kx^{-n}$ 再求导' };
      return { q: derivative(`${k === 1 ? '' : k}${n === 1 ? '' : power('x', n - 1)}\\sqrt{x}`), a: `${fr(k * (2 * n - 1), 2)}x^{${fr(2 * n - 3, 2)}}`.replace(/^1x/, 'x'), note: '$\\sqrt{x}=x^{\\frac{1}{2}}$，先合并指数' };
    }, 45),
    quiz('product-rule-value', '乘积的导数', NUMBER, 'number', (d) => {
      const [f, g, m, n] = [d.int(-5, 5), d.int(-5, 5), d.int(-5, 5), d.int(-5, 5)];
      return { q: `$f(1)=${f}$，$g(1)=${g}$，$f'(1)=${m}$，$g'(1)=${n}$，$h(x)=f(x)g(x)$，求 $h'(1)$`, a: m * g + f * n, note: '$(fg)\'=f\'g+fg\'$' };
    }, 30),
    quiz('quotient-rule', '商的导数', IN_X, 'value', (d) => {
      const [a, b, c, e] = [d.int(1, 5), d.int(-6, 6), d.int(1, 5), d.other(-6, 6)];
      return { q: derivative(`\\frac{${sum([a, 'x'], [b, ''])}}{${sum([c, 'x'], [e, ''])}}`), a: a * e === b * c ? 0 : `\\frac{${a * e - b * c}}{(${sum([c, 'x'], [e, ''])})^2}`, note: '$\\left(\\frac{u}{v}\\right)\'=\\frac{u\'v-uv\'}{v^2}$' };
    }, 60),
  ]),
  group('tangent-lines', '切线', [
    quiz('tangent-equation', '切线的方程', EQUATION, 'value', (d) => {
      const [f, x] = [[d.int(0, 1), d.other(-3, 3), d.int(-5, 5), d.int(-6, 6)], d.int(-2, 3)];
      const m = polyAt(slopes(f), x);
      return { q: `求曲线 $y=${poly(f)}$ 在 $x=${x}$ 处的切线的方程`, a: `y=${sum([m, 'x'], [polyAt(f, x) - m * x, ''])}`, note: '$y-f(a)=f\'(a)(x-a)$' };
    }, 60),
    quiz('normal-slope', '法线的斜率', NUMBER, 'number', (d) => {
      for (;;) {
        const [f, x] = [[d.other(-3, 3), d.int(-5, 5), d.int(-6, 6)], d.int(-3, 3)];
        const m = polyAt(slopes(f), x);
        if (m) return { q: `求曲线 $y=${poly(f)}$ 在 $x=${x}$ 处的法线的斜率`, a: fr(-1, m), note: '法线垂直于切线：$-\\frac{1}{f\'(a)}$' };
      }
    }, 40),
    quiz('point-with-slope', '已知斜率求切点', POINT, 'tuple', (d) => {
      const [a, b, c, x] = [d.other(-3, 3), d.int(-5, 5), d.int(-6, 6), d.int(-4, 4)];
      return { q: `曲线 $y=${poly([a, b, c])}$ 在哪一点处的切线斜率为 ${2 * a * x + b}？`, a: tuple(x, polyAt([a, b, c], x)), note: '解 $f\'(x)=k$' };
    }, 45),
  ]),
  group('chain-rule', '链式法则', [
    quiz('chain-power', '幂的复合', IN_X, 'value', (d) => {
      const [a, b, n] = [d.other(-5, 5), d.other(-9, 9), d.int(3, 8)];
      return { q: derivative(`(${sum([a, 'x'], [b, ''])})^{${n}}`), a: `${a * n}(${sum([a, 'x'], [b, ''])})^{${n - 1}}`, note: '$(u^n)\'=nu^{n-1}u\'$' };
    }, 30),
    quiz('chain-root', '根式的复合', IN_X, 'value', (d) => {
      const [a, b] = [d.int(1, 6), d.int(1, 9)];
      return { q: derivative(`\\sqrt{${sum([a, 'x^2'], [b, ''])}}`), a: `\\frac{${term(a, 'x')}}{\\sqrt{${sum([a, 'x^2'], [b, ''])}}}`, note: '$(\\sqrt{u})\'=\\frac{u\'}{2\\sqrt{u}}$' };
    }, 45),
    quiz('chain-values', '由函数值求', NUMBER, 'number', (d) => {
      const [inner, m, n] = [d.int(2, 5), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$g(1)=${inner}$，$g'(1)=${m}$，$f'(1)=${d.other(-9, 9)}$，$f'(${inner})=${n}$，$h(x)=f(g(x))$，求 $h'(1)$`, a: m * n, note: '$h\'(x)=f\'(g(x))\\,g\'(x)$' };
    }, 30),
  ]),
  group('derivative-special', '三角、指数与对数函数的导数', [
    quiz('differentiate-trig', '三角函数', IN_X, 'value', (d) => {
      const [k, a] = [d.int(1, 5), d.int(1, 6)];
      const inner = term(a, 'x');
      const [rule, result] = d.pick([[`\\sin ${inner}`, term(k * a, `\\cos ${inner}`)], [`\\cos ${inner}`, term(-k * a, `\\sin ${inner}`)], [`\\tan ${inner}`, `\\frac{${k * a}}{\\cos^2(${inner})}`]]);
      return { q: derivative(`${k === 1 ? '' : k}${rule}`), a: result, note: '$(\\sin x)\'=\\cos x$，$(\\cos x)\'=-\\sin x$，$(\\tan x)\'=\\sec^2x$' };
    }, 25),
    quiz('differentiate-exp', '指数函数', IN_X, 'value', (d) => {
      const [k, a] = [d.other(-6, 6), d.other(-6, 6)];
      if (d.is(0.25)) return { q: derivative(`${Math.abs(a) + 1}^x`), a: `${Math.abs(a) + 1}^x\\ln ${Math.abs(a) + 1}`, note: '$(a^x)\'=a^x\\ln a$' };
      return { q: derivative(term(k, exp(a))), a: term(k * a, exp(a)), note: '$(e^{ax})\'=ae^{ax}$' };
    }, 25),
    quiz('differentiate-log', '对数函数', IN_X, 'value', (d) => {
      const [a, b, isSquare] = [d.int(1, 9), d.int(1, 9), d.is()];
      const inner = sum([a, isSquare ? 'x^2' : 'x'], [b, '']);
      return { q: derivative(`\\ln(${inner})`), a: `\\frac{${isSquare ? term(2 * a, 'x') : a}}{${inner}}`, note: '$(\\ln u)\'=\\frac{u\'}{u}$' };
    }, 30),
    quiz('differentiate-product', '乘积', IN_X, 'value', (d) => {
      const [n, a, kind] = [d.int(1, 3), d.int(1, 5), d.int(0, 2)];
      const [x, lower] = [power('x', n), n === 1 ? '' : term(n, power('x', n - 1))];
      if (kind === 0) return { q: derivative(`${x}${exp(a)}`), a: `${lower}${exp(a)}+${term(a, `${x}${exp(a)}`)}`, note: '$(uv)\'=u\'v+uv\'$' };
      if (kind === 1) return { q: derivative(`${x}\\sin ${term(a, 'x')}`), a: `${lower}\\sin(${term(a, 'x')})+${term(a, `${x}\\cos(${term(a, 'x')})`)}`, note: '$(uv)\'=u\'v+uv\'$' };
      return { q: derivative(`${x}\\ln x`), a: `${lower}\\ln x+${n === 1 ? '1' : power('x', n - 1)}`, note: '$(uv)\'=u\'v+uv\'$' };
    }, 45),
    quiz('nested-chain', '函数的复合', IN_X, 'value', (d) => {
      const [[inner, slope], kind] = [d.pick(INNER), d.int(0, 2)];
      if (kind === 0) return { q: derivative(`e^{${inner}}`), a: `${slope}\\cdot e^{${inner}}`, note: '$(e^u)\'=e^u\\,u\'$' };
      if (kind === 1) return { q: derivative(`\\sin\\left(${inner}\\right)`), a: `${slope}\\cdot\\cos\\left(${inner}\\right)`, note: '$(\\sin u)\'=\\cos u\\cdot u\'$' };
      return { q: derivative(`\\left(${inner}\\right)^{4}`), a: `4\\left(${inner}\\right)^{3}\\cdot ${slope}`, note: '$(u^4)\'=4u^3u\'$' };
    }, 45),
  ]),
  group('implicit-differentiation', '隐函数求导', [
    quiz('implicit-slope', '曲线上一点的斜率', '输入 $\\frac{\\mathrm{d}y}{\\mathrm{d}x}$ 的值。', 'number', (d) => {
      for (;;) {
        const [a, b, c, x, y] = [d.other(-3, 3), d.int(-3, 3), d.other(-3, 3), d.int(-3, 3), d.other(-3, 3)];
        const below = b * x + 2 * c * y;
        if (below) return { q: `曲线 $${sum([a, 'x^2'], [b, 'xy'], [c, 'y^2'])}=${a * x * x + b * x * y + c * y * y}$，求点 $(${x},${y})$ 处的 $\\frac{\\mathrm{d}y}{\\mathrm{d}x}$`, a: fr(-(2 * a * x + b * y), below), note: '两边对 $x$ 求导，$y$ 是 $x$ 的函数：$(y^2)\'=2yy\'$' };
      }
    }, 75),
    quiz('implicit-cubic', '高次的隐函数', '输入 $\\frac{\\mathrm{d}y}{\\mathrm{d}x}$ 的值。', 'number', (d) => {
      for (;;) {
        const [k, x, y] = [d.other(-6, 6), d.other(-3, 3), d.other(-3, 3)];
        const below = 3 * y * y + k * x;
        if (below) return { q: `曲线 $x^3+y^3${signed(k) === '+1' ? '+' : signed(k) === '-1' ? '-' : signed(k)}xy=${x ** 3 + y ** 3 + k * x * y}$，求点 $(${x},${y})$ 处的 $\\frac{\\mathrm{d}y}{\\mathrm{d}x}$`, a: fr(-(3 * x * x + k * y), below), note: '$3x^2+3y^2y\'+k(y+xy\')=0$' };
      }
    }, 75),
  ]),
  quiz('log-differentiation', '对数求导法', IN_X, 'value', (d) => {
    const [rule, a] = d.pick(LOGARITHMIC);
    return { q: derivative(rule), a, note: '先取对数：$\\ln y=v\\ln u$，再求导，最后乘以 $y$' };
  }, 75),
  group('derivative-inverse', '反函数的导数', [
    quiz('inverse-slope', '反函数在一点的导数', NUMBER, 'number', (d) => {
      const [a, b, x] = [d.int(1, 6), d.int(-9, 9), d.int(-2, 2)];
      const y = x ** 3 + a * x + b;
      return { q: `$f(x)=${poly([1, 0, a, b])}$ 的反函数为 $g$，求 $g'(${y})$`, a: fr(1, 3 * x * x + a), note: `$g'(f(a))=\\frac{1}{f'(a)}$，其中 $f(${x})=${y}$` };
    }, 60),
    quiz('inverse-trig-slope', '反三角函数的导数', IN_X, 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 2)];
      const square = term(a * a, 'x^2');
      if (kind === 0) return { q: derivative(`\\arctan ${term(a, 'x')}`), a: `\\frac{${a}}{1+${square}}`, note: '$(\\arctan x)\'=\\frac{1}{1+x^2}$' };
      const sign = kind === 1 ? '' : '-';
      return { q: derivative(`\\arc${kind === 1 ? 'sin' : 'cos'}\\frac{x}{${a + 1}}`), a: `${sign}\\frac{1}{\\sqrt{${(a + 1) ** 2}-x^2}}`, note: '$(\\arcsin x)\'=\\frac{1}{\\sqrt{1-x^2}}$，$(\\arccos x)\'=-\\frac{1}{\\sqrt{1-x^2}}$' };
    }, 40),
  ]),
  group('derivative-hyperbolic', '双曲函数的微积分', [
    quiz('hyperbolic-slope', '双曲函数的导数', NUMBER, 'number', (d) => {
      const [a, [rule, kind]] = [d.int(2, 9), d.pick<[string, number]>([['\\sinh x', 0], ['\\cosh x', 1], ['\\tanh x', 2], ['\\ln(\\cosh x)', 3]])];
      const [s, c] = [fr(a * a - 1, 2 * a), fr(a * a + 1, 2 * a)];
      return { q: `$f(x)=${rule}$，求 $f'(\\ln ${a})$`, a: [c, s, fr(1).over(c.times(c)), s.over(c)][kind], note: '$(\\sinh x)\'=\\cosh x$，$(\\cosh x)\'=\\sinh x$，$(\\tanh x)\'=\\frac{1}{\\cosh^2x}$' };
    }, 50),
    quiz('hyperbolic-integral', '双曲函数的积分', NUMBER, 'number', (d) => {
      const [a, isSinh] = [d.int(2, 9), d.is()];
      return { q: `求 $\\int_0^{\\ln ${a}}\\${isSinh ? 'sinh' : 'cosh'} x\\,\\mathrm{d}x$`, a: isSinh ? fr((a - 1) ** 2, 2 * a) : fr(a * a - 1, 2 * a), note: '$\\int\\sinh x\\,\\mathrm{d}x=\\cosh x+C$，且 $\\cosh0=1$' };
    }, 50),
    claims('hyperbolic-calculus-facts', '导数的符号', [
      ['$(\\cosh x)\'=-\\sinh x$', false, '没有负号：$(\\cosh x)\'=\\sinh x$'],
      ['$(\\sinh x)\'\'=\\sinh x$', true, '求导两次回到自身'],
      ['$(\\tanh x)\'=1-\\tanh^2x$', true, '它等于 $\\frac{1}{\\cosh^2x}$'],
      ['$y=\\cosh x$ 满足 $y\'\'=-y$', false, '$y\'\'=y$'],
      ['$\\sinh^{-1}x$ 的导数为 $\\frac{1}{\\sqrt{x^2+1}}$', true, '由反函数的导数得到'],
      ['$\\tanh^{-1}x$ 的导数为 $\\frac{1}{1-x^2}$', true, '$|x|<1$'],
      ['$\\cosh^{-1}x$ 的导数为 $\\frac{1}{\\sqrt{x^2+1}}$', false, '应为 $\\frac{1}{\\sqrt{x^2-1}}$'],
      ['$\\cosh x$ 在 $x=0$ 处取得最小值', true, '$\\sinh0=0$，且二阶导数为正'],
    ], 25),
  ]),
]);

/** A cubic with the given places of its extrema: f' = 3k(x-a)(x-b), for a+b even. */
const cubicWith = (k: number, a: number, b: number, c: number) => [2 * k, -3 * k * (a + b), 6 * k * a * b, c];

export const derivativeUses = group('derivative-uses', '导数的应用', [
  group('derivative-monotonicity', '导数与单调性', [
    quiz('increasing-where', '三次函数的单调区间', INTERVAL, 'set', (d) => {
      const [[a, b], k, c, isUp] = [d.several(2, -5, 5), d.pick([1, -1]), d.int(-9, 9), d.is()];
      const isInside = (k > 0) !== isUp;
      return { q: `$f(x)=${poly(cubicWith(k, a, b, c))}$ 在哪里单调${isUp ? '递增' : '递减'}？`, a: isInside ? open(a, b) : `${below(a)}\\cup${above(b)}`, note: `$f'(x)=${6 * k}${from(a)}${from(b)}$` };
    }, 75),
    quiz('increasing-exp', '含指数的单调区间', INTERVAL, 'set', (d) => {
      const [b, isUp] = [d.other(-6, 6), d.is()];
      const at = -1 - b;
      return { q: `$f(x)=(${sum([1, 'x'], [b, ''])})e^x$ 在哪里单调${isUp ? '递增' : '递减'}？`, a: isUp ? above(at) : below(at), note: `$f'(x)=(${sum([1, 'x'], [b + 1, ''])})e^x$` };
    }, 50),
  ]),
  group('mean-value-theorem', '中值定理', [
    quiz('mean-value-point', '求中值点', '输入 c。', 'value', (d) => {
      if (d.is()) {
        const [[a, b], m, n] = [d.several(2, -6, 8), d.other(-5, 5), d.int(-5, 5)];
        return { q: `对 $f(x)=${poly([1, m, n])}$ 在 $[${a},${b}]$ 上用拉格朗日中值定理，求 $c$`, a: fr(a + b, 2), note: '二次函数的 $c$ 总是区间的中点' };
      }
      const b = d.int(1, 9);
      return { q: `对 $f(x)=x^3$ 在 $[0,${b}]$ 上用拉格朗日中值定理，求 $c$`, a: surd(fr(b, 3), 3), note: '$3c^2=\\frac{b^3-0}{b}$' };
    }, 50),
    quiz('bound-by-slope', '由导数估计', NUMBER, 'number', (d) => {
      const [a, start, m, h] = [d.int(-3, 3), d.int(-9, 9), d.int(1, 6), d.int(1, 6)];
      return { q: `$f(${a})=${start}$，且对每个 $x$ 有 $f'(x)\\le${m}$，$f(${a + h})$ 最大可能是多少？`, a: start + m * h, note: '$f(b)-f(a)=f\'(c)(b-a)$' };
    }, 35),
    claims('mean-value-facts', '中值定理的条件', [
      ['罗尔定理要求 $f(a)=f(b)$', true, '结论是某处 $f\'(c)=0$'],
      ['$|x|$ 在 $[-1,1]$ 上满足罗尔定理的条件', false, '它在 0 处不可导'],
      ['若在区间上 $f\'(x)=0$，则 $f$ 为常数', true, '中值定理的推论'],
      ['若在区间上 $f\'=g\'$，则 $f=g$', false, '它们可以差一个常数'],
      ['中值点 $c$ 在开区间 $(a,b)$ 内', true, '它不是端点'],
      ['中值点总是唯一的', false, '$\\sin x$ 在长区间上有许多'],
      ['$|\\sin a-\\sin b|\\le|a-b|$', true, '导数的绝对值不大于 1'],
      ['若 $f$ 有三个不同的零点且可导，则 $f\'$ 至少有两个零点', true, '在相邻的零点之间用罗尔定理'],
    ]),
  ]),
  group('extrema', '极值与最值', [
    quiz('local-extremum', '三次函数的极值点', '输入 x 的值。', 'number', (d) => {
      const [[a, b], k, c, isMax] = [d.several(2, -5, 5), d.pick([1, -1]), d.int(-9, 9), d.is()];
      return { q: `$f(x)=${poly(cubicWith(k, a, b, c))}$ 在 $x=$ ? 处取得极${isMax ? '大' : '小'}值`, a: (k > 0) === isMax ? a : b, note: `$f'(x)=${6 * k}${from(a)}${from(b)}$，$f'$ 由正变负为极大，由负变正为极小` };
    }, 75),
    quiz('global-on-interval', '闭区间上的最值', NUMBER, 'number', (d) => {
      const [a, c, isMax] = [d.int(1, 3), d.int(-9, 9), d.is()];
      const [low, high] = [-d.int(0, 4), d.int(1, 4)];
      const f = [1, 0, -3 * a * a, c];
      const values = [low, high, a, -a].filter((x) => x >= low && x <= high).map((x) => polyAt(f, x));
      return { q: `求 $f(x)=${poly(f)}$ 在 $[${low},${high}]$ 上的最${isMax ? '大' : '小'}值`, a: isMax ? Math.max(...values) : Math.min(...values), note: '比较端点的值与区间内驻点的值' };
    }, 75),
  ]),
  group('linear-approximation', '线性近似与微分', [
    quiz('approximate-root', '近似求根', '输入线性近似的值。', 'number', (d) => {
      const [a, h] = [d.int(2, 12), d.other(-3, 3)];
      return { q: `用 $f(x)=\\sqrt{x}$ 在 $x=${a * a}$ 处的线性近似，估计 $\\sqrt{${a * a + h}}$`, a: fr(2 * a * a + h, 2 * a), note: '$\\sqrt{a^2+h}\\approx a+\\frac{h}{2a}$' };
    }, 45),
    quiz('approximate-near', '由切线估计', NUMBER, 'number', (d) => {
      const [a, f, m, h] = [d.int(-5, 5), d.int(-9, 9), d.other(-6, 6), d.pick([-2, -1, 1, 2])];
      return { q: `$f(${a})=${f}$，$f'(${a})=${m}$，用线性近似估计 $f(${Number((a + h / 10).toFixed(1))})$`, a: Number((f + (m * h) / 10).toFixed(1)), note: '$f(a+h)\\approx f(a)+f\'(a)h$' };
    }, 30),
    quiz('relative-error', '相对误差', '输入百分数，例如 6%。', 'quantity', (d) => {
      const [[name, n], p] = [d.pick<[string, number]>([['正方形的面积', 2], ['正方体的体积', 3], ['球的表面积', 2], ['球的体积', 3]]), fr(d.int(1, 9), 2)];
      return { q: `长度的测量有 ${p.value}% 的误差，用微分估计${name}的相对误差`, a: p.times(n).over(100), note: '$\\frac{\\mathrm{d}y}{y}=n\\frac{\\mathrm{d}x}{x}$' };
    }, 30),
  ]),
  group('related-rates', '相关变化率', [
    quiz('circle-growth', '圆与球的变化', '输入精确值，可以含 pi。', 'value', (d) => {
      const [r, v, isSphere] = [d.int(1, 9), d.int(1, 5), d.is()];
      return { q: `${isSphere ? '球' : '圆'}的半径以每秒 ${v} 的速度增加，半径为 ${r} 时，${isSphere ? '体积' : '面积'}每秒增加多少？`, a: piTimes(isSphere ? 4 * r * r * v : 2 * r * v), note: '$\\frac{\\mathrm{d}S}{\\mathrm{d}t}=2\\pi r\\frac{\\mathrm{d}r}{\\mathrm{d}t}$，$\\frac{\\mathrm{d}V}{\\mathrm{d}t}=4\\pi r^2\\frac{\\mathrm{d}r}{\\mathrm{d}t}$' };
    }, 45),
    quiz('sliding-ladder', '滑动的梯子', NUMBER, 'number', (d) => {
      const [[a, b, c], k, v] = [d.pick(TRIPLES), d.int(1, 2), d.int(1, 4)];
      const [x, y] = d.is() ? [a * k, b * k] : [b * k, a * k];
      return { q: `长 ${c * k} 的梯子靠在墙上，底端以每秒 ${v} 的速度离开墙，底端离墙 ${x} 时，顶端每秒下降多少？`, a: fr(x * v, y), note: '$x^2+y^2=L^2$，求导得 $x x\'+y y\'=0$' };
    }, 75),
    quiz('filling-cone', '注水的圆锥', '输入精确值，可以含 pi。', 'value', (d) => {
      const [k, h, v] = [d.int(1, 3), d.int(1, 6), d.int(1, 9)];
      return { q: `水以每秒 ${v} 的体积注入圆锥形的容器，水面的半径总是水深的 $${fr(1, k + 1)}$，水深为 ${h} 时，水深每秒增加多少？`, a: overPi(v * (k + 1) ** 2, h * h), note: '$V=\\frac{1}{3}\\pi r^2h$，先用 $r=ch$ 消去 $r$，再求导' };
    }, 90),
  ]),
  group('curve-sketching', '二阶导数与作图', [
    quiz('inflection-point', '拐点', '输入拐点的坐标。', 'tuple', (d) => {
      const [x, b, c] = [d.int(-3, 3), d.int(-6, 6), d.int(-9, 9)];
      const f = [1, -3 * x, b, c];
      return { q: `求 $y=${poly(f)}$ 的拐点`, a: tuple(x, polyAt(f, x)), note: '$y\'\'=0$ 且变号' };
    }, 50),
    quiz('concave-where', '凹凸区间', INTERVAL, 'set', (d) => {
      const [x, b, c, isUp, k] = [d.int(-3, 3), d.int(-6, 6), d.int(-9, 9), d.is(), d.sign()];
      return { q: `$f(x)=${poly([k, -3 * x * k, b, c])}$ 在哪里 $f''(x)${isUp ? '>' : '<'}0$？`, a: (k > 0) === isUp ? above(x) : below(x), note: '$f\'\'>0$ 时图象向上弯（切线在下方），$f\'\'<0$ 时向下弯' };
    }, 45),
    quiz('second-derivative-test', '二阶导数判别', '输入 1 极大、2 极小、3 不能判断。', 'word', (d) => {
      const [a, m] = [d.int(-9, 9), d.is(0.25) ? 0 : d.other(-9, 9)];
      const kind = m < 0 ? 1 : m > 0 ? 2 : 3;
      return { q: `$f'(${a})=0$，$f''(${a})=${m}$，$f$ 在 $x=${a}$ 处怎样？`, a: [`${kind}`, ['极大', '极小', '不能判断'][kind - 1], ['极大值', '极小值', '无法判断'][kind - 1]], note: '$f\'\'<0$ 为极大，$f\'\'>0$ 为极小，$f\'\'=0$ 时要用别的方法' };
    }, 20),
  ]),
  group('optimization', '最优化问题', [
    quiz('fence-area', '围栏的面积', '输入最大面积。', 'number', (d) => {
      const [k, hasWall] = [d.int(2, 20) * 4, d.is()];
      return hasWall ? { q: `用长 ${k} 的篱笆围一个矩形，一边靠墙不用篱笆，求最大面积`, a: (k * k) / 8, note: '$S=x(L-2x)$，$x=\\frac{L}{4}$' } : { q: `用长 ${k} 的篱笆围一个矩形，求最大面积`, a: (k * k) / 16, note: '$S=x\\left(\\frac{L}{2}-x\\right)$，正方形最大' };
    }, 50),
    quiz('open-box', '无盖的盒子', '输入最大体积。', 'number', (d) => {
      const a = d.int(1, 8) * 3;
      return { q: `边长为 ${a} 的正方形纸板，四角各剪去一个小正方形，折成无盖的盒子，求最大体积`, a: fr(2 * a ** 3, 27), note: '$V=x(a-2x)^2$，$x=\\frac{a}{6}$' };
    }, 90),
    quiz('smallest-sum', '和的最小值', VALUE, 'value', (d) => {
      const [a, b] = [d.int(1, 9), d.int(1, 9)];
      return { q: `$x>0$，求 $${term(a, 'x')}+\\frac{${b}}{x}$ 的最小值`, a: surd(2, a * b), note: '$a-\\frac{b}{x^2}=0$，$x=\\sqrt{\\frac{b}{a}}$' };
    }, 50),
    quiz('closest-point', '最近的点', '输入最短距离。', 'value', (d) => {
      const c = fr(d.int(1, 12), 2);
      const isFar = c.value > 0.5;
      return { q: `求点 $(0,${c})$ 到曲线 $y=x^2$ 的最短距离`, a: isFar ? rootOf(c.minus(fr(1, 4))) : c, note: '$D^2=y+(y-c)^2$，$y\\ge0$，$y=c-\\frac{1}{2}$' };
    }, 90),
  ]),
  group('lhopital', '洛必达法则', [
    quiz('lhopital-twice', '用两次或三次', NUMBER, 'number', (d) => {
      const [a, kind] = [d.int(1, 6), d.int(0, 2)];
      if (kind === 0) return { q: `求 $${limit(0, `\\frac{${exp(a)}-1-${term(a, 'x')}}{x^2}`)}$`, a: fr(a * a, 2), note: '用两次洛必达法则' };
      if (kind === 1) return { q: `求 $${limit(0, `\\frac{${term(a, 'x')}-\\sin ${term(a, 'x')}}{x^3}`)}$`, a: fr(a ** 3, 6), note: '用三次洛必达法则' };
      return { q: `求 $${limit(0, `\\frac{${term(a, 'x')}-\\ln(1+${term(a, 'x')})}{x^2}`)}$`, a: fr(a * a, 2), note: '用两次洛必达法则' };
    }, 75),
    quiz('lhopital-once', '用一次', NUMBER, 'number', (d) => {
      const [a, b, n] = [d.int(1, 9), d.int(1, 9), d.int(2, 5)];
      return d.is() ? { q: `求 $${limit(1, `\\frac{${term(a, '\\ln x')}}{x^{${n}}-1}`)}$`, a: fr(a, n), note: '分子、分母分别求导，再代入' }
        : { q: `求 $${limit(0, `\\frac{${exp(a)}-${exp(-b)}}{\\sin ${n}x}`)}$`, a: fr(a + b, n), note: '分子、分母分别求导，再代入' };
    }, 50),
    quiz('zero-times-infinity', '其他的未定式', VALUE, 'value', (d) => {
      const [a, n, kind] = [d.other(-6, 6), d.int(1, 5), d.int(0, 2)];
      if (kind === 0) return { q: `求 $${limit('0^+', `${power('x', n)}\\ln x`)}$`, a: 0, note: '写成 $\\frac{\\ln x}{x^{-n}}$' };
      if (kind === 1) return { q: `求 $${limit('0^+', `x^{${term(n, 'x')}}`)}$`, a: 1, note: '取对数：$nx\\ln x\\to0$' };
      return { q: `求 $${limit('+\\infty', `x\\left(e^{${a < 0 ? '-' : ''}\\frac{${Math.abs(a)}}{x}}-1\\right)`)}$`, a, note: '设 $t=\\frac{1}{x}$，变为 $\\frac{e^{at}-1}{t}$' };
    }, 60),
    claims('growth-order', '增长的快慢', [
      ['$\\lim_{x\\to+\\infty}\\frac{x^{100}}{e^x}=0$', true, '指数函数比每个幂函数增长得快'],
      ['$\\lim_{x\\to+\\infty}\\frac{\\ln x}{\\sqrt{x}}=0$', true, '对数比每个正次幂增长得慢'],
      ['$\\lim_{x\\to+\\infty}\\frac{x}{(\\ln x)^5}=0$', false, '极限为 $+\\infty$'],
      ['$\\frac{1}{0}$ 型的极限可以用洛必达法则', false, '只有 $\\frac{0}{0}$ 与 $\\frac{\\infty}{\\infty}$ 型可以'],
      ['$\\infty-\\infty$ 型的极限总是 0', false, '它可以是任何值，先通分'],
      ['$\\lim_{x\\to+\\infty}\\frac{2^x}{3^x}=0$', true, '$\\left(\\frac{2}{3}\\right)^x\\to0$'],
      ['$\\frac{f}{g}$ 的导数就是 $\\frac{f\'}{g\'}$', false, '洛必达法则说的是极限，不是商的导数'],
      ['若 $\\frac{f\'}{g\'}$ 没有极限，则 $\\frac{f}{g}$ 也没有', false, '例如 $\\frac{x+\\sin x}{x}$，极限为 1'],
    ]),
  ]),
  group('derivative-inequalities', '用导数证明不等式与讨论零点', [
    quiz('cubic-zero-count', '三次方程的解的个数', '输入实数解的个数。', 'number', (d) => {
      const [a, isEdge] = [d.int(1, 3), d.is(0.25)];
      const top = 2 * a ** 3;
      const k = isEdge ? d.sign() * top : d.int(-top - 6, top + 6);
      return { q: `方程 $x^3-${3 * a * a}x=${k}$ 有几个不同的实数解？`, a: Math.abs(k) < top ? 3 : Math.abs(k) === top ? 2 : 1, note: `极大值 $f(-${a})=${top}$，极小值 $f(${a})=-${top}$` };
    }, 60),
    quiz('exp-line-count', '指数与直线', '输入实数解的个数。', 'number', (d) => {
      const n = d.other(-20, 30);
      const k = n / 5;
      return { q: `方程 $e^x=${k === 1 ? '' : k === -1 ? '-' : k}x$ 有几个实数解？`, a: k < 0 ? 1 : k < Math.E ? 0 : 2, note: '过原点的切线为 $y=ex$：$k<0$ 时 1 个，$0\\le k<e$ 时 0 个，$k>e$ 时 2 个' };
    }, 45),
    quiz('best-constant', '恒成立的参数', '输入 k 的最大值。', 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 1)];
      if (kind) return { q: `对每个 $x>0$，$${exp(a)}\\ge kx$ 成立，求 $k$ 的最大值`, a: a === 1 ? 'e' : `${a}e`, note: '求 $\\frac{e^{ax}}{x}$ 的最小值，它在 $x=\\frac{1}{a}$ 处' };
      return { q: `对每个 $x>0$，$x-${term(a, '\\ln x')}\\ge k$ 成立，求 $k$ 的最大值`, a: a === 1 ? '1' : `${a}-${a}\\ln ${a}`, note: '求左边的最小值，它在 $x=a$ 处' };
    }, 75),
    claims('useful-inequalities', '常用的不等式', [
      ['对每个实数 $x$，$e^x\\ge1+x$', true, '$e^x-1-x$ 在 0 处取最小值 0'],
      ['对每个 $x>0$，$\\ln x\\le x-1$', true, '等号在 $x=1$'],
      ['对每个 $x>0$，$\\sin x<x$', true, '$x-\\sin x$ 递增，且在 0 处为 0'],
      ['对每个 $x>0$，$\\ln(1+x)>x$', false, '$\\ln(1+x)<x$'],
      ['对每个 $x>0$，$e^x>1+x+\\frac{x^2}{2}$', true, '用两次导数'],
      ['$e^{\\pi}>\\pi^e$', true, '$\\frac{\\ln x}{x}$ 在 $x=e$ 处最大'],
      ['$\\frac{\\ln x}{x}$ 的最大值为 1', false, '最大值为 $\\frac{1}{e}$'],
      ['对每个 $0<x<\\frac{\\pi}{2}$，$\\tan x<x$', false, '$\\tan x>x$'],
    ]),
  ]),
  group('taylor', '泰勒多项式', [
    quiz('taylor-coefficient', '常见展开式的系数', NUMBER, 'number', (d) => {
      const [a, n, kind] = [d.other(-3, 3), d.int(2, 5), d.int(0, 4)];
      const rules: [string, Real][] = [
        [exp(a), fr(a ** n, factorial(n))],
        [`\\sin ${term(Math.abs(a), 'x')}`, n % 2 ? fr((n % 4 === 1 ? 1 : -1) * Math.abs(a) ** n, factorial(n)) : 0],
        [`\\cos ${term(Math.abs(a), 'x')}`, n % 2 ? 0 : fr((n % 4 ? -1 : 1) * Math.abs(a) ** n, factorial(n))],
        [`\\ln(${sum([1, ''], [a, 'x'])})`, fr((n % 2 ? 1 : -1) * a ** n, n)],
        [`\\frac{1}{${sum([1, ''], [-a, 'x'])}}`, a ** n],
      ];
      return { q: `求 $${rules[kind][0]}$ 在 $x=0$ 处的泰勒多项式中 $${power('x', n)}$ 的系数`, a: rules[kind][1], note: '系数为 $\\frac{f^{(n)}(0)}{n!}$' };
    }, 45),
    quiz('second-order-taylor', '二阶泰勒多项式', IN_X, 'value', (d) => {
      const [a, f, m, k] = [d.int(-3, 3), d.int(-9, 9), d.other(-6, 6), d.other(-4, 4)];
      return { q: `$f(${a})=${f}$，$f'(${a})=${m}$，$f''(${a})=${2 * k}$，写出 $f$ 在 $x=${a}$ 处的二阶泰勒多项式`, a: sum([f, ''], [m, from(a)], [k, `${from(a)}^2`]), note: '$f(a)+f\'(a)(x-a)+\\frac{f\'\'(a)}{2}(x-a)^2$' };
    }, 45),
    quiz('remainder-bound', '余项的估计', '输入分数。', 'number', (d) => {
      const [n, x] = [d.int(2, 5), fr(1, d.int(1, 5))];
      const isSine = d.is();
      return { q: `用 $\\${isSine ? 'sin' : 'cos'} x$ 在 0 处的 ${n} 阶泰勒多项式计算 $x=${x}$ 时的值，由拉格朗日余项，误差不大于多少？（用 $|f^{(${n + 1})}|\\le1$）`, a: fr(1, factorial(n + 1) * x.d ** (n + 1)), note: '$|R_n|\\le\\frac{M|x|^{n+1}}{(n+1)!}$' };
    }, 50),
  ]),
]);
