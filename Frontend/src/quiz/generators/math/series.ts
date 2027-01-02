import { group, NUMBER, quiz, yes, YES_NO } from '../quiz';
import { fr, interval, sum, term, type Real } from '../tools';
import { claims, exp, factorial, IN_X, integral, limit, power } from './write';

const total = (from: number, inner: string) => `\\sum_{n=${from}}^{\\infty}${inner}`;
const CONVERGES = '收敛吗？';
/** Series with a known answer, and the reason. */
const COMPARED: [string, boolean, string][] = [
  ['\\frac{1}{n^2+1}', true, '小于 $\\frac{1}{n^2}$'], ['\\frac{1}{2n+1}', false, '与 $\\frac{1}{n}$ 比较，比的极限为 $\\frac{1}{2}$'],
  ['\\frac{n}{n^3+1}', true, '与 $\\frac{1}{n^2}$ 比较'], ['\\frac{n+1}{n^2}', false, '大于 $\\frac{1}{n}$'],
  ['\\frac{1}{\\sqrt{n^3+1}}', true, '与 $\\frac{1}{n^{3/2}}$ 比较'], ['\\frac{1}{\\sqrt{n^2+1}}', false, '与 $\\frac{1}{n}$ 比较'],
  ['\\frac{1}{2^n+1}', true, '小于 $\\frac{1}{2^n}$'], ['\\frac{\\sin^2n}{n^2}', true, '不大于 $\\frac{1}{n^2}$'],
  ['\\frac{\\ln n}{n}', false, '$n\\ge3$ 时大于 $\\frac{1}{n}$'], ['\\frac{\\ln n}{n^2}', true, '$\\ln n<\\sqrt{n}$，与 $\\frac{1}{n^{3/2}}$ 比较'],
  ['\\sin\\frac{1}{n}', false, '与 $\\frac{1}{n}$ 比较，比的极限为 1'], ['\\left(1-\\cos\\frac{1}{n}\\right)', true, '与 $\\frac{1}{n^2}$ 比较，比的极限为 $\\frac{1}{2}$'],
  ['\\frac{3^n}{4^n+5^n}', true, '小于 $\\left(\\frac{3}{5}\\right)^n$'], ['\\frac{2^n}{2^n+n}', false, '一般项趋于 1'],
];
const SIGNED: [string, 1 | 2 | 3, string][] = [
  ['\\frac{(-1)^n}{n}', 2, '交错级数收敛，$\\sum\\frac{1}{n}$ 发散'], ['\\frac{(-1)^n}{n^2}', 1, '$\\sum\\frac{1}{n^2}$ 收敛'],
  ['\\frac{(-1)^n}{\\sqrt{n}}', 2, '$\\sum\\frac{1}{\\sqrt{n}}$ 发散'], ['\\frac{(-1)^nn}{n+1}', 3, '一般项不趋于 0'],
  ['\\frac{(-1)^n}{2^n}', 1, '等比级数'], ['\\frac{(-1)^n}{\\ln(n+1)}', 2, '$\\frac{1}{\\ln(n+1)}$ 递减到 0，但绝对值的级数发散'],
  ['\\frac{\\sin n}{n^2}', 1, '$|\\sin n|\\le1$'], ['(-1)^n', 3, '一般项不趋于 0'],
  ['\\frac{(-1)^nn}{n^2+1}', 2, '绝对值与 $\\frac{1}{n}$ 比较'], ['\\frac{(-1)^nn^3}{3^n}', 1, '比值判别法：极限为 $\\frac{1}{3}$'],
  ['(-1)^n\\left(1+\\frac{1}{n}\\right)^n', 3, '$\\left(1+\\frac{1}{n}\\right)^n\\to e$'],
];
const KINDS = ['绝对收敛', '条件收敛', '发散'];

export const infiniteSeries = group('series', '无穷级数', [
  group('series-convergence', '级数的收敛', [
    quiz('telescoping-series', '裂项相消', NUMBER, 'number', (d) => {
      const [k, a] = [d.int(1, 3), d.int(0, 3)];
      // The terms that stay are 1/(a+1) to 1/(a+k).
      const sumOf = Array.from({ length: k }, (_, place) => fr(1, a + place + 1)).reduce((all, value) => all.plus(value), fr(0));
      return { q: `求 $${total(1, `\\frac{1}{${a ? `(n+${a})` : 'n'}(n+${a + k})}`)}$`, a: sumOf.over(k), note: '$\\frac{1}{n(n+k)}=\\frac{1}{k}\\left(\\frac{1}{n}-\\frac{1}{n+k}\\right)$' };
    }, 75),
    quiz('divergence-test', '用一般项判别发散', YES_NO, 'word', (d) => {
      const [a, b, c, p, q] = [d.int(1, 9), d.int(1, 9), d.int(1, 9), d.int(1, 3), d.int(1, 3)];
      return { q: `由一般项不趋于 0，能断定 $${total(1, `\\frac{${sum([a, power('n', p)], [b, ''])}}{${sum([c, power('n', q)], [1, ''])}}`)}$ 发散吗？`, a: yes(p >= q), note: p >= q ? '一般项不趋于 0' : '一般项趋于 0，这个判别法没有结论' };
    }, 30),
    quiz('partial-sum-term', '由部分和求项', NUMBER, 'number', (d) => {
      const [a, b, n] = [d.int(1, 9), d.int(1, 5), d.int(2, 6)];
      const at = (m: number) => fr(a * m, m + b);
      return d.is(0.4) ? { q: `级数的部分和为 $S_n=\\frac{${term(a, 'n')}}{n+${b}}$，求级数的和`, a, note: '和是 $S_n$ 的极限' } : { q: `级数 $\\sum a_n$ 的部分和为 $S_n=\\frac{${term(a, 'n')}}{n+${b}}$，求 $a_{${n}}$`, a: at(n).minus(at(n - 1)), note: '$a_n=S_n-S_{n-1}$' };
    }, 40),
    claims('series-facts', '级数的性质', [
      ['若 $\\sum a_n$ 收敛，则 $a_n\\to0$', true, '$a_n=S_n-S_{n-1}$'],
      ['若 $a_n\\to0$，则 $\\sum a_n$ 收敛', false, '调和级数是反例'],
      ['$\\sum\\frac{1}{n}$ 收敛', false, '调和级数发散'],
      ['改变级数的前 100 项不影响它是否收敛', true, '只改变和'],
      ['若 $\\sum a_n$ 与 $\\sum b_n$ 都收敛，则 $\\sum(a_n+b_n)$ 收敛', true, '部分和相加'],
      ['若 $\\sum a_n$ 与 $\\sum b_n$ 都发散，则 $\\sum(a_n+b_n)$ 一定发散', false, '取 $b_n=-a_n$'],
      ['若 $\\sum a_n$ 收敛，$\\sum b_n$ 发散，则 $\\sum(a_n+b_n)$ 发散', true, '否则 $\\sum b_n$ 会收敛'],
      ['级数的和是部分和的极限', true, '这就是定义'],
    ], 30),
  ]),
  group('integral-test', '积分判别法与 p 级数', [
    quiz('p-series', 'p 级数', YES_NO, 'word', (d) => {
      const p = fr(d.int(1, 9), d.int(2, 4));
      return { q: `$${total(1, `\\frac{1}{${p.d === 1 && p.n === 1 ? 'n' : `n^{${p}}`}}`)}$ ${CONVERGES}`, a: yes(p.value > 1), note: '$p>1$ 时收敛，$p\\le1$ 时发散' };
    }, 20),
    quiz('tail-bound', '余项的估计', '输入积分给出的上界。', 'number', (d) => {
      const [p, N] = [d.int(2, 4), d.int(2, 10)];
      return { q: `用前 ${N} 项的和代替 $${total(1, `\\frac{1}{n^{${p}}}`)}$，由 $${integral(N, '\\infty', `\\frac{1}{x^{${p}}}`)}$ 得，误差小于多少？`, a: fr(1, (p - 1) * N ** (p - 1)), note: '$\\sum_{n>N}f(n)<\\int_N^{\\infty}f(x)\\,\\mathrm{d}x$' };
    }, 50),
    claims('integral-test-facts', '积分判别法的条件', [
      ['积分判别法要求 $f$ 为正且递减', true, '这样才能用矩形比较面积'],
      ['级数的和等于相应的积分', false, '只有收敛性相同'],
      ['$\\sum\\frac{1}{n\\ln n}$（$n\\ge2$）收敛', false, '$\\int\\frac{\\mathrm{d}x}{x\\ln x}=\\ln(\\ln x)$ 趋于无穷'],
      ['$\\sum\\frac{1}{n(\\ln n)^2}$（$n\\ge2$）收敛', true, '积分为 $-\\frac{1}{\\ln x}$'],
      ['$\\sum ne^{-n^2}$ 收敛', true, '$\\int xe^{-x^2}\\,\\mathrm{d}x$ 收敛'],
      ['$\\sum\\frac{1}{n^{1.01}}$ 收敛', true, '$p=1.01>1$'],
      ['$1+\\frac{1}{2}+\\cdots+\\frac{1}{n}$ 与 $\\ln n$ 之差趋于无穷', false, '差趋于欧拉常数，约 0.577'],
      ['$\\sum\\frac{1}{\\sqrt{n}}$ 收敛', false, '$p=\\frac{1}{2}\\le1$'],
    ]),
  ]),
  quiz('comparison-tests', '比较判别法', YES_NO, 'word', (d) => {
    const [inner, isTrue, note] = d.pick(COMPARED);
    return { q: `$${total(1, inner)}$ ${CONVERGES}`, a: yes(isTrue), note };
  }, 45),
  group('alternating-series', '交错级数', [
    quiz('alternating-error', '交错级数的误差', '输入误差的上界。', 'number', (d) => {
      const [N, [text, at]] = [d.int(2, 9), d.pick<[string, (n: number) => number]>([['n', (n) => n], ['n^2', (n) => n * n], ['n^3', (n) => n ** 3], ['2n+1', (n) => 2 * n + 1]])];
      return { q: `用前 ${N} 项的和代替 $${total(1, `\\frac{(-1)^{n+1}}{${text}}`)}$，由交错级数的估计，误差不大于多少？`, a: fr(1, at(N + 1)), note: '误差不大于第一个略去的项' };
    }, 40),
    quiz('alternating-terms', '需要多少项', '输入最少的项数。', 'number', (d) => {
      const [k, isSquare] = [d.int(3, 12), d.is()];
      const limitOf = isSquare ? k * k : k * 10;
      return { q: `要使 $${total(1, `\\frac{(-1)^{n+1}}{${isSquare ? 'n^2' : 'n'}}`)}$ 的第一个略去的项不大于 $\\frac{1}{${limitOf}}$，最少要取几项？`, a: isSquare ? k - 1 : limitOf - 1, note: '$b_{N+1}\\le\\varepsilon$' };
    }, 40),
    claims('alternating-facts', '交错级数的性质', [
      ['$b_n$ 递减且趋于 0 时，$\\sum(-1)^nb_n$ 收敛', true, '莱布尼茨判别法'],
      ['$b_n$ 不趋于 0 时，$\\sum(-1)^nb_n$ 可能收敛', false, '一般项不趋于 0'],
      ['和总在相邻的两个部分和之间', true, '部分和在和的两边交替'],
      ['$1-\\frac{1}{2}+\\frac{1}{3}-\\cdots=\\ln2$', true, '$\\ln(1+x)$ 在 $x=1$ 处的级数'],
      ['$1-\\frac{1}{3}+\\frac{1}{5}-\\cdots=\\frac{\\pi}{2}$', false, '和为 $\\arctan1=\\frac{\\pi}{4}$'],
      ['$\\sum(-1)^n\\frac{1}{n}$ 发散，因为 $\\sum\\frac{1}{n}$ 发散', false, '它条件收敛'],
      ['$\\sum(-1)^n\\cos\\frac{1}{n}$ 收敛', false, '$\\cos\\frac{1}{n}\\to1$'],
      ['只有 $b_n\\to0$ 而不递减时，交错级数一定收敛', false, '正项与负项可以有不同的大小，使部分和趋于无穷'],
    ]),
  ]),
  quiz('absolute-convergence', '绝对收敛与条件收敛', '输入 1 绝对收敛、2 条件收敛、3 发散。', 'word', (d) => {
    const [inner, kind, note] = d.pick(SIGNED);
    return { q: `$${total(1, inner)}$ 怎样收敛？`, a: [`${kind}`, KINDS[kind - 1]], note };
  }, 45),
  group('ratio-root-tests', '比值与根值判别法', [
    quiz('ratio-limit', '比值的极限', '输入 $\\lim\\left|\\frac{a_{n+1}}{a_n}\\right|$。', 'value', (d) => {
      const [a, b, p, kind] = [d.int(2, 7), d.int(2, 9), d.int(1, 5), d.int(0, 3)];
      if (kind === 0) return { q: `$a_n=\\frac{${power('n', p)}\\cdot${a}^n}{${b}^n}$，求相邻两项之比的极限`, a: fr(a, b), note: '幂 $n^p$ 的比趋于 1' };
      if (kind === 1) return { q: `$a_n=\\frac{${a}^n}{n!}$，求相邻两项之比的极限`, a: 0, note: '比为 $\\frac{a}{n+1}$，所以级数收敛' };
      if (kind === 2) return { q: `$a_n=\\frac{${a}^nn!}{n^n}$，求相邻两项之比的极限`, a: `\\frac{${a}}{e}`, note: '$\\frac{n^n}{(n+1)^n}\\to\\frac{1}{e}$' };
      return { q: `$a_n=\\frac{(n!)^2\\cdot${a}^n}{(2n)!}$，求相邻两项之比的极限`, a: fr(a, 4), note: '$\\frac{(n+1)^2}{(2n+1)(2n+2)}\\to\\frac{1}{4}$' };
    }, 60),
    quiz('root-test-limit', '根值的极限', '输入 $\\lim\\sqrt[n]{|a_n|}$。', 'value', (d) => {
      const [a, b, c, isE] = [d.int(1, 9), d.int(1, 9), d.int(1, 9), d.is(0.3)];
      if (isE) return { q: `$a_n=\\left(1-\\frac{${a}}{n}\\right)^{n^2}$，求 $\\sqrt[n]{|a_n|}$ 的极限`, a: `e^{${-a}}`, note: '$\\left(1-\\frac{a}{n}\\right)^n\\to e^{-a}$' };
      return { q: `$a_n=\\left(\\frac{${sum([a, 'n'], [1, ''])}}{${sum([b, 'n'], [c, ''])}}\\right)^n$，求 $\\sqrt[n]{|a_n|}$ 的极限`, a: fr(a, b), note: '极限小于 1 时收敛，大于 1 时发散' };
    }, 40),
    quiz('ratio-conclusion', '比值判别法的结论', '输入 1 收敛、2 发散、3 没有结论。', 'word', (d) => {
      const [n, m] = [d.int(0, 8), 4];
      const kind = n < m ? 1 : n > m ? 2 : 3;
      return { q: `相邻两项之比的绝对值趋于 $${fr(n, m)}$，级数怎样？`, a: [`${kind}`, ['收敛', '发散', '没有结论'][kind - 1]], note: '$L<1$ 绝对收敛，$L>1$ 发散，$L=1$ 没有结论' };
    }, 15),
  ]),
  group('power-series', '幂级数与收敛半径', [
    quiz('radius', '收敛半径', '输入 R。', 'number', (d) => {
      const [a, b, p, c] = [d.int(1, 6), d.int(1, 9), d.int(1, 3), d.int(-5, 5)];
      const inner = c ? `(x${c > 0 ? '-' : '+'}${Math.abs(c)})^n` : 'x^n';
      const factor = d.pick([`\\frac{${a === 1 ? '1' : `${a}^n`}}{${power('n', p)}\\cdot${b + 1}^n}`, `\\frac{${power('n', p)}${a === 1 ? '' : `\\cdot${a}^n`}}{${b + 1}^n}`]);
      return { q: `求 $${total(1, `${factor}${inner}`)}$ 的收敛半径 $R$`, a: fr(b + 1, a), note: '比值的极限小于 1：$|x-c|<R$' };
    }, 50),
    quiz('convergence-interval', '收敛区间与端点', '输入收敛域，注意端点。', 'set', (d) => {
      const [c, R, kind] = [d.int(-5, 5), d.int(1, 5), d.int(0, 2)];
      const inner = c ? `(x${c > 0 ? '-' : '+'}${Math.abs(c)})^n` : 'x^n';
      const factor = [`\\frac{1}{${R === 1 ? '' : `${R}^n`}}`, `\\frac{1}{n${R === 1 ? '' : `\\cdot${R}^n`}}`, `\\frac{1}{n^2${R === 1 ? '' : `\\cdot${R}^n`}}`][kind].replace('\\frac{1}{}', '');
      return { q: `求 $${total(1, `${factor}${inner}`)}$ 的收敛域`, a: interval(c - R, c + R, kind > 0, kind === 2), note: '先求半径，再把两个端点分别代入' };
    }, 75),
    claims('power-series-facts', '幂级数的收敛', [
      ['幂级数在它的中心总是收敛', true, '只剩常数项'],
      ['$\\sum c_nx^n$ 在 $x=3$ 处收敛，则在 $x=-2$ 处也收敛', true, '$|-2|<3\\le R$'],
      ['$\\sum c_nx^n$ 在 $x=3$ 处收敛，则在 $x=-3$ 处也收敛', false, '端点要分别检验'],
      ['$\\sum c_nx^n$ 在 $x=2$ 处发散，则在 $x=5$ 处也发散', true, '$R\\le2$'],
      ['$\\sum\\frac{x^n}{n!}$ 对每个 $x$ 收敛', true, '比值趋于 0'],
      ['$\\sum n!\\,x^n$ 的收敛半径为 1', false, '半径为 0'],
      ['$\\frac{1}{1+x^2}$ 在 0 处的幂级数的收敛半径为 $\\infty$', false, '半径为 1，即到 $\\pm i$ 的距离'],
      ['$\\sum c_nx^n$ 与 $\\sum nc_nx^n$ 的收敛半径相同', true, '$\\sqrt[n]{n}\\to1$'],
    ]),
  ]),
  group('power-series-calculus', '幂级数的求导与积分', [
    quiz('sum-with-n', '逐项求导求和', NUMBER, 'number', (d) => {
      const [x, kind] = [fr(1, d.int(2, 9)), d.int(0, 2)];
      const rest = fr(1).minus(x);
      const base = `${x.d}^n`;
      if (kind === 0) return { q: `求 $${total(1, `\\frac{n}{${base}}`)}$`, a: x.over(rest.times(rest)), note: '$\\sum nx^n=\\frac{x}{(1-x)^2}$' };
      if (kind === 1) return { q: `求 $${total(1, `\\frac{n}{${x.d}^{n-1}}`)}$`, a: fr(1).over(rest.times(rest)), note: '$\\sum nx^{n-1}=\\frac{1}{(1-x)^2}$' };
      return { q: `求 $${total(1, `\\frac{n^2}{${base}}`)}$`, a: x.times(x.plus(1)).over(rest.times(rest).times(rest)), note: '$\\sum n^2x^n=\\frac{x(1+x)}{(1-x)^3}$' };
    }, 75),
    quiz('sum-over-n', '逐项积分求和', '输入精确值，例如 ln(3/2)。', 'value', (d) => {
      const [a, isAlternating] = [d.int(2, 9), d.is()];
      return isAlternating ? { q: `求 $${total(1, `\\frac{(-1)^{n+1}}{n\\cdot${a}^n}`)}$`, a: `\\ln\\left(${fr(a + 1, a)}\\right)`, note: '$\\ln(1+x)=\\sum\\frac{(-1)^{n+1}x^n}{n}$' } : { q: `求 $${total(1, `\\frac{1}{n\\cdot${a}^n}`)}$`, a: a === 2 ? '\\ln 2' : `\\ln\\left(${fr(a, a - 1)}\\right)`, note: '$-\\ln(1-x)=\\sum\\frac{x^n}{n}$' };
    }, 60),
    quiz('series-to-function', '幂级数的和函数', IN_X, 'value', (d) => {
      const [k, kind] = [d.int(2, 5), d.int(0, 3)];
      const ending = `（$|x|<${kind === 0 ? fr(1, k) : 1}$）`;
      if (kind === 0) return { q: `求 $${total(0, `${k}^nx^n`)}$ 的和${ending}`, a: `\\frac{1}{1-${k}x}`, note: '等比级数' };
      if (kind === 1) return { q: `求 $${total(0, `(-1)^nx^{${k}n}`)}$ 的和${ending}`, a: `\\frac{1}{1+x^{${k}}}`, note: '等比级数，公比为 $-x^k$' };
      if (kind === 2) return { q: `求 $${total(1, `nx^{n+${k}}`)}$ 的和${ending}`, a: `\\frac{x^{${k + 1}}}{(1-x)^2}`, note: '$\\sum nx^{n-1}=\\frac{1}{(1-x)^2}$' };
      return { q: `求 $${total(1, `\\frac{x^{n+${k}}}{n}`)}$ 的和${ending}`, a: `-x^{${k}}\\ln(1-x)`, note: '$\\sum\\frac{x^n}{n}=-\\ln(1-x)$' };
    }, 60),
  ]),
  group('taylor-series', '泰勒级数', [
    quiz('recognize-series', '认出常见的级数', '输入精确值，例如 e^2 或 cos(1)。', 'value', (d) => {
      const [a, kind] = [d.int(1, 6), d.int(0, 3)];
      const up = (text: string) => (a === 1 ? '1' : `${a}^{${text}}`);
      if (kind === 0) return { q: `求 $${total(0, `\\frac{${a === 1 ? '1' : `${a}^n`}}{n!}`)}$`, a: a === 1 ? 'e' : `e^{${a}}`, note: '$e^x=\\sum\\frac{x^n}{n!}$' };
      if (kind === 1) return { q: `求 $${total(0, `\\frac{(-1)^n${a === 1 ? '' : `\\cdot${a}^n`}}{n!}`)}$`, a: `e^{-${a}}`, note: '$e^x=\\sum\\frac{x^n}{n!}$' };
      if (kind === 2) return { q: `求 $${total(0, `\\frac{(-1)^n${a === 1 ? '' : `\\cdot${up('2n')}`}}{(2n)!}`)}$`, a: `\\cos ${a}`, note: '$\\cos x=\\sum\\frac{(-1)^nx^{2n}}{(2n)!}$' };
      return { q: `求 $${total(0, `\\frac{(-1)^n${a === 1 ? '' : `\\cdot${up('2n+1')}`}}{(2n+1)!}`)}$`, a: `\\sin ${a}`, note: '$\\sin x=\\sum\\frac{(-1)^nx^{2n+1}}{(2n+1)!}$' };
    }, 45),
    quiz('high-derivative', '高阶导数', '输入高阶导数的值。', 'number', (d) => {
      const [k, m, kind] = [d.int(2, 3), d.int(1, 3), d.int(0, 2)];
      const n = k * m;
      if (kind === 0) return { q: `$f(x)=e^{x^{${k}}}$，求 $f^{(${n})}(0)$`, a: factorial(n) / factorial(m), note: '$f^{(n)}(0)$ 等于 $x^n$ 的系数乘以 $n!$' };
      if (kind === 1) return { q: `$f(x)=\\frac{1}{1-x^{${k}}}$，求 $f^{(${n})}(0)$`, a: factorial(n), note: '$\\frac{1}{1-x^k}=\\sum x^{kn}$' };
      return { q: `$f(x)=x^{${k}}e^x$，求 $f^{(${k + m})}(0)$`, a: factorial(k + m) / factorial(m), note: '$x^ke^x=\\sum\\frac{x^{n+k}}{n!}$' };
    }, 60),
    quiz('product-series', '乘积的系数', NUMBER, 'number', (d) => {
      const [a, b, n] = [d.other(-5, 5), d.other(-5, 5), d.int(2, 4)];
      const isExp = d.is();
      const at = (m: number): Real => (isExp ? fr(1, factorial(m)) : 1);
      return { q: `求 $(${sum([a, ''], [b, 'x'])})${isExp ? 'e^x' : '\\cdot\\frac{1}{1-x}'}$ 的幂级数中 $x^{${n}}$ 的系数`, a: fr(a).times(at(n)).plus(fr(b).times(at(n - 1))), note: '把已知的级数逐项相乘' };
    }, 50),
  ]),
  group('taylor-applications', '泰勒级数的应用', [
    quiz('limit-by-series', '用级数求极限', NUMBER, 'number', (d) => {
      const [a, kind] = [d.int(1, 4), d.int(0, 3)];
      const x = term(a, 'x');
      if (kind === 0) return { q: `求 $${limit(0, `\\frac{\\cos ${x}-1+\\frac{${a === 1 ? '' : a * a}x^2}{2}}{x^4}`)}$`, a: fr(a ** 4, 24), note: '$\\cos u=1-\\frac{u^2}{2}+\\frac{u^4}{24}-\\cdots$' };
      if (kind === 1) return { q: `求 $${limit(0, `\\frac{\\sin ${x}-${x}\\cos ${x}}{x^3}`)}$`, a: fr(a ** 3, 3), note: '$-\\frac{1}{6}+\\frac{1}{2}=\\frac{1}{3}$' };
      if (kind === 2) return { q: `求 $${limit(0, `\\frac{${exp(a)}-1-\\sin ${x}}{x^2}`)}$`, a: fr(a * a, 2), note: '$e^u=1+u+\\frac{u^2}{2}+\\cdots$，$\\sin u=u-\\frac{u^3}{6}+\\cdots$' };
      return { q: `求 $${limit(0, `\\frac{${x}-\\arctan ${x}}{x^3}`)}$`, a: fr(a ** 3, 3), note: '$\\arctan u=u-\\frac{u^3}{3}+\\cdots$' };
    }, 75),
    quiz('integral-by-series', '用级数求积分', '输入前三项之和。', 'number', (d) => {
      const [k, kind] = [d.int(1, 4), d.int(0, 1)];
      const sums = kind ? [fr(1), fr(-1, 2 * (2 * k + 1)), fr(1, 24 * (4 * k + 1))] : [fr(1), fr(-1, k + 1), fr(1, 2 * (2 * k + 1))];
      return { q: `把被积函数展开成级数，用前三项估计 $${integral(0, 1, kind ? `\\cos(${power('x', k)})` : `e^{-${power('x', k)}}`)}$`, a: sums[0].plus(sums[1]).plus(sums[2]), note: '逐项积分：$\\int_0^1x^m\\,\\mathrm{d}x=\\frac{1}{m+1}$' };
    }, 75),
  ]),
  group('uniform-convergence', '一致收敛', [
    quiz('sup-of-difference', '最大的误差', '输入上确界。', 'value', (d) => {
      const [kind, n, b] = [d.int(0, 2), d.int(2, 5), d.int(2, 9)];
      if (kind === 0) return { q: `$f_n(x)=x^n$ 在 $\\left[0,\\frac{1}{${b}}\\right]$ 上收敛到 0，求 $\\sup|f_{${n}}(x)|$`, a: fr(1, b ** n), note: '$x^n$ 在右端最大' };
      if (kind === 1) return { q: `$f_n(x)=\\frac{x}{1+n^2x^2}$ 在实数集上收敛到 0，求 $\\sup|f_{${n}}(x)|$`, a: fr(1, 2 * n), note: '最大值在 $x=\\frac{1}{n}$，它趋于 0，所以一致收敛' };
      return { q: `$f_n(x)=\\frac{nx}{1+n^2x^2}$ 在实数集上收敛到 0，求 $\\sup|f_{${n}}(x)|$`, a: fr(1, 2), note: '最大值在 $x=\\frac{1}{n}$，它不趋于 0，所以不一致收敛' };
    }, 60),
    claims('uniform-facts', '一致收敛的性质', [
      ['连续函数一致收敛的极限是连续函数', true, '这是一致收敛最重要的性质'],
      ['连续函数逐点收敛的极限一定连续', false, '$x^n$ 在 $[0,1]$ 上的极限不连续'],
      ['$x^n$ 在 $[0,1)$ 上一致收敛到 0', false, '上确界总是 1'],
      ['$x^n$ 在 $[0,0.9]$ 上一致收敛到 0', true, '上确界 $0.9^n\\to0$'],
      ['一致收敛时，可以交换极限与有限区间上的积分', true, '误差不大于上确界乘以区间的长度'],
      ['一致收敛时，导数也一定收敛到极限的导数', false, '$\\frac{\\sin nx}{\\sqrt{n}}$ 是反例'],
      ['幂级数在收敛区间内的每个闭区间上一致收敛', true, '用强级数判别法'],
      ['若 $|f_n(x)|\\le M_n$ 且 $\\sum M_n$ 收敛，则 $\\sum f_n$ 一致收敛', true, '强级数判别法'],
    ]),
  ]),
]);
