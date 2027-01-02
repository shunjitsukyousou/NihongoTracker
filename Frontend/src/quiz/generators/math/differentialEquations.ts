import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, piTimes, root, rootOf, signed, sum, surd, term, type Dice, type Fraction, type Real } from '../tools';
import { claims, entries, exp, factorial, from, IN_X, matrix, multiply, piSquared, power, ROWS, tuple, vector } from './write';

/** The question of an equation with its values at the start. `calculus.test.ts` reads this form and tries the answer. */
const solve = (equation: string, at: Real, value: Real | string, slope?: Real) => `解 $${equation}$，$y(${at})=${value}$${slope === undefined ? '' : `，$y'(${at})=${slope}$`}，求 $y(x)$`;
/** y''+py'+qy. */
const second = (p: Real, q: Real) => sum([1, 'y\'\''], [p, 'y\''], [q, 'y']);
/** A sum of a factor times e^{rx}. Terms with the factor 0 are left out. */
const exps = (...parts: [Real, Real][]) => sum(...parts.map(([factor, r]): [Real, string] => [factor, fr(1).times(r).n ? exp(r) : '']));
const LIST = '输入所有的根，用逗号隔开。';

/** A matrix with these eigenvectors as columns and these eigenvalues. */
function systemOf(d: Dice, a: number, b: number) {
  const [u, v] = d.pick([[[1, 1], [1, -1]], [[1, 0], [1, 1]], [[2, 1], [1, 1]], [[1, 2], [0, 1]], [[1, 1], [1, 2]], [[1, -1], [0, 1]]]);
  const size = u[0] * v[1] - v[0] * u[1];
  const back = [[v[1] / size, -v[0] / size], [-u[1] / size, u[0] / size]];
  const rows = multiply(multiply([[u[0], v[0]], [u[1], v[1]]], [[a, 0], [0, b]]), back);
  return { u, v, rows };
}
const isWhole = (rows: number[][]) => rows.flat().every(Number.isInteger);
function wholeSystem(d: Dice, a: number, b: number): ReturnType<typeof systemOf> {
  const made = systemOf(d, a, b);
  return isWhole(made.rows) ? { ...made, rows: made.rows.map((row) => row.map((value) => value || 0)) } : wholeSystem(d, a, b);
}
const PORTRAITS = ['稳定结点', '不稳定结点', '鞍点', '稳定焦点', '不稳定焦点', '中心'];

export const firstOrder = group('first-order-equations', '一阶微分方程', [
  group('ode-concept', '微分方程与初值', [
    quiz('equation-order', '方程的阶', NUMBER, 'number', (d) => {
      const [text, order] = d.pick<[string, number]>([['y\'\'+(y\')^3=x', 2], ['y\'+y^4=0', 1], ['(y\')^2=y', 1], ['y\'\'\'+xy=0', 3], ['x^3y\'\'+y\'=x^5', 2], ['y^{(4)}-y\'\'=0', 4], ['(y\'\')^2+y\'\'\'=1', 3], ['y\'=\\sin y', 1]]);
      return { q: `求方程 $${text}$ 的阶`, a: order, note: '最高阶导数的阶数，与幂次无关' };
    }, 15),
    quiz('check-solution', '代入检验', '输入 k 的所有值。', 'list', (d) => {
      const [a, b] = d.several(2, -6, 6).filter(Boolean).concat(1, 2).slice(0, 2);
      return d.is() ? { q: `$y=e^{kx}$ 满足 $${second(-a - b, a * b)}=0$，求 $k$`, a: `${a},${b}`, note: '代入得 $k^2+pk+q=0$' } : { q: `$y=x^k$（$x>0$）满足 $${sum([1, 'xy\''], [-a, 'y'])}=0$，求 $k$`, a, note: '$xy\'=kx^k$' };
    }, 40),
    quiz('initial-constant', '由初值定常数', '输入 C。', 'number', (d) => {
      const [k, a, b] = [d.other(-5, 5), d.int(-9, 9), d.int(-9, 9)];
      return d.is() ? { q: `通解为 $y=Ce^{${k === 1 ? '' : k === -1 ? '-' : k}x}${a ? signed(a) : ''}$，$y(0)=${b}$，求 $C$`, a: b - a, note: '代入 $x=0$' } : { q: `通解为 $y=x^2+\\frac{C}{x}$，$y(${Math.abs(k)})=${b}$，求 $C$`, a: Math.abs(k) * (b - k * k), note: '代入初值' };
    }, 25),
    claims('ode-facts', '通解与特解', [
      ['$n$ 阶方程的通解含 $n$ 个任意常数', true, '要 $n$ 个初值来确定'],
      ['$y=\\sin x$ 满足 $y\'\'+y=0$', true, '$(\\sin x)\'\'=-\\sin x$'],
      ['$y=e^{2x}$ 满足 $y\'=y$', false, '$y\'=2e^{2x}$'],
      ['$y\'+y^2=0$ 是线性方程', false, '含 $y^2$'],
      ['$y\'+x^2y=\\sin x$ 是线性方程', true, '$y$ 与 $y\'$ 都是一次'],
      ['$yy\'=x$ 是线性方程', false, '含 $yy\'$'],
      ['线性齐次方程的两个解之和仍是解', true, '叠加原理'],
      ['$y=0$ 总是线性齐次方程的解', true, '代入即可'],
    ], 25),
  ]),
  group('direction-fields', '方向场与积分曲线', [
    quiz('field-slope', '方向场的斜率', NUMBER, 'number', (d) => {
      const [a, b, c, x, y] = [d.other(-3, 3), d.other(-3, 3), d.int(-3, 3), d.int(-3, 3), d.int(-3, 3)];
      return { q: `$y'=${sum([a, 'x'], [b, 'y'], [c, 'xy'])}$，求积分曲线在 $(${x},${y})$ 处的斜率`, a: a * x + b * y + c * x * y, note: '直接代入右边' };
    }, 20),
    quiz('isocline', '等倾线', '输入等倾线的方程。', 'value', (d) => {
      const [a, b, m] = [d.other(-3, 3), d.pick([1, -1]), d.int(-4, 4)];
      return { q: `求 $y'=${sum([a, 'x'], [b, 'y'])}$ 的斜率为 ${m} 的等倾线`, a: `y=${sum([-a * b, 'x'], [m * b, ''])}`, note: '令右边等于 $m$' };
    }, 30),
    claims('direction-field-facts', '积分曲线的性质', [
      ['$y\'=f(x)$ 的方向场在同一条竖直线上斜率相同', true, '斜率与 $y$ 无关'],
      ['$y\'=f(y)$ 的方向场在同一条水平线上斜率相同', true, '斜率与 $x$ 无关'],
      ['$f$ 与 $f_y$ 连续时，两条积分曲线可以相交', false, '由唯一性，它们不相交'],
      ['$y\'=y$ 的积分曲线左右平移后仍是积分曲线', true, '方程不含 $x$'],
      ['$y\'=x$ 的积分曲线上下平移后仍是积分曲线', true, '$y=\\frac{x^2}{2}+C$'],
      ['等倾线一定是积分曲线', false, '只是斜率相同的点的集合'],
      ['$y\'=x-y$ 的直线解是 $y=x-1$', true, '$y\'=1$，$x-(x-1)=1$'],
    ], 25),
  ]),
  group('separable-equations', '可分离变量的方程', [
    quiz('separate-product', '含 y 的乘积', IN_X, 'value', (d) => {
      const [k, n, c] = [d.other(-3, 3), d.int(0, 2), d.other(-6, 6)];
      const right = term(k * (n + 1), n ? `${power('x', n)}y` : 'y');
      return { q: solve(`y'=${right}`, 0, c), a: term(c, exp(k, power('x', n + 1))), note: '$\\frac{\\mathrm{d}y}{y}=f(x)\\,\\mathrm{d}x$，$y=Ce^{F(x)}$' };
    }, 50),
    quiz('separate-square', '含 y 的平方', IN_X, 'value', (d) => {
      const [k, c] = [d.other(-4, 4), d.int(1, 4)];
      return { q: solve(`y'=${term(k, 'y^2')}`, 0, fr(1, c)), a: `\\frac{1}{${sum([c, ''], [-k, 'x'])}}`, note: '$-\\frac{1}{y}=kx+C$' };
    }, 50),
    quiz('separate-quotient', '右边是商', IN_X, 'value', (d) => {
      const [k, c] = [d.int(1, 5), d.int(1, 6)];
      return { q: solve(`y'=\\frac{${term(k, 'x')}}{y}`, 0, c), a: `\\sqrt{${sum([k, 'x^2'], [c * c, ''])}}`, note: '$y\\,\\mathrm{d}y=kx\\,\\mathrm{d}x$，由初值取正根' };
    }, 50),
  ]),
  group('linear-first-order', '一阶线性方程', [
    quiz('integrating-factor', '积分因子', IN_X, 'value', (d) => {
      const [k, kind] = [d.other(-5, 5), d.int(0, 2)];
      if (kind === 0) return { q: `求 $${sum([1, 'y\''], [k, 'y'])}=x$ 的积分因子`, a: exp(k), note: '$e^{\\int p\\,\\mathrm{d}x}$' };
      if (kind === 1) return { q: `求 $y'${k < 0 ? '-' : '+'}\\frac{${Math.abs(k)}}{x}y=1$（$x>0$）的积分因子`, a: `x^{${k}}`, note: '$e^{k\\ln x}=x^k$' };
      return { q: `求 $${sum([1, 'y\''], [2 * k, 'xy'])}=x$ 的积分因子`, a: exp(k, 'x^2'), note: '$e^{\\int p\\,\\mathrm{d}x}$' };
    }, 25),
    quiz('linear-constant-right', '右边是常数', IN_X, 'value', (d) => {
      const [k, m] = [d.other(-4, 4), d.other(-5, 5)];
      const c = d.other(-6, 6, m);
      return { q: solve(`${sum([1, 'y\''], [k, 'y'])}=${k * m}`, 0, c), a: exps([m, 0], [c - m, -k]), note: '常数解加上齐次方程的通解' };
    }, 50),
    quiz('linear-exp-right', '右边是指数函数', IN_X, 'value', (d) => {
      const [k, r, c] = [d.other(-4, 4), d.other(-4, 4), d.int(-5, 5)];
      if (k + r === 0) return { q: solve(`${sum([1, 'y\''], [k, 'y'])}=${exp(-k)}`, 0, c), a: `(x${c ? signed(c) : ''})${exp(-k)}`, note: '乘以积分因子后，右边为常数' };
      return { q: solve(`${sum([1, 'y\''], [k, 'y'])}=${term(k + r, exp(r))}`, 0, c), a: exps([1, r], [c - 1, -k]), note: '乘以 $e^{kx}$，再积分' };
    }, 60),
    quiz('linear-variable', '变系数', IN_X, 'value', (d) => {
      const [n, m, c] = [d.int(1, 4), d.int(0, 3), d.int(-5, 5)];
      // x y' + n y = (n+m+1) x^{m+1}, so y = x^{m+1} + (c-1) x^{-n}.
      const extra = c === 1 ? '' : `${c - 1 < 0 ? '-' : '+'}\\frac{${Math.abs(c - 1)}}{${power('x', n)}}`;
      return { q: solve(`xy'+${term(n, 'y')}=${term(n + m + 1, power('x', m + 1))}`, 1, c), a: `${power('x', m + 1)}${extra}`, note: '先除以 $x$，积分因子为 $x^n$' };
    }, 75),
  ]),
  group('exact-equations', '恰当方程', [
    quiz('exact-value', '恰当的条件', '输入 k。', 'number', (d) => {
      const [a, n, b, c] = [d.other(-6, 6), d.int(1, 3), d.int(-5, 5), d.int(-5, 5)];
      return { q: `$(${sum([a, `x${power('y', n)}`], [b, 'x'])})\\,\\mathrm{d}x+(${sum([1, `kx^2${n === 1 ? '' : power('y', n - 1)}`], [c, 'y'])})\\,\\mathrm{d}y=0$ 是恰当方程，求 $k$`, a: fr(a * n, 2), note: '$M_y=N_x$' };
    }, 40),
    quiz('exact-solution', '求通积分', '输入 F(x,y)，其中 F=C 是通解，F(0,0)=0。', 'value', (d) => {
      const [a, b, c] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4)];
      return { q: `$(${sum([2 * a, 'xy'], [b, ''])})\\,\\mathrm{d}x+(${sum([a, 'x^2'], [2 * c, 'y'])})\\,\\mathrm{d}y=\\mathrm{d}F$，求 $F$`, a: sum([a, 'x^2y'], [b, 'x'], [c, 'y^2']), note: '$F_x=M$，$F_y=N$' };
    }, 60),
    quiz('is-exact', '是否恰当', YES_NO, 'word', (d) => {
      const [a, b, off] = [d.other(-5, 5), d.int(1, 4), d.is() ? 0 : d.int(1, 2)];
      return { q: `$(${sum([b, 'x'], [a, 'y'])})\\,\\mathrm{d}x+(${sum([a + off || 7, 'x'], [b, 'y^2'])})\\,\\mathrm{d}y=0$ 是恰当方程吗？`, a: yes((a + off || 7) === a), note: '检验 $M_y=N_x$' };
    }, 20),
  ]),
  group('ode-substitutions', '齐次方程与伯努利方程', [
    quiz('bernoulli', '伯努利方程', IN_X, 'value', (d) => {
      const [a, m] = [d.other(-3, 3), d.int(1, 4)];
      const c = d.other(1, 5, m);
      // With u = 1/y: u' - au = -am, so u = m + (c-m)e^{ax}.
      return { q: solve(`${sum([1, 'y\''], [a, 'y'])}=${term(a * m, 'y^2')}`, 0, fr(1, c)), a: `\\frac{1}{${exps([m, 0], [c - m, a])}}`, note: '设 $u=y^{-1}$，得到线性方程 $u\'-au=-b$' };
    }, 90),
    quiz('homogeneous-equation', '齐次方程', IN_X, 'value', (d) => {
      const [k, c] = [d.other(-5, 5), d.int(-5, 5)];
      return { q: solve(`y'=\\frac{y}{x}${signed(k)}`, 1, c), a: sum([k, 'x\\ln x'], [c, 'x']), note: '设 $y=ux$，得 $xu\'=k$' };
    }, 60),
    quiz('bernoulli-power', '代换的指数', '输入 k，其中 $u=y^k$。', 'number', (d) => {
      const n = d.pick([2, 3, 4, 5, -1, -2, -3]);
      return { q: `用 $u=y^k$ 把 $y'+p(x)y=q(x)y^{${n}}$ 化为线性方程，求 $k$`, a: 1 - n, note: '$k=1-n$' };
    }, 20),
  ]),
  group('ode-models', '混合、冷却与电路', [
    quiz('tank-limit', '水箱中的盐', NUMBER, 'number', (d) => {
      const [V, rate, c, asksRate] = [d.int(2, 20) * 10, d.int(1, 9), d.int(1, 9), d.is(0.4)];
      return asksRate ? { q: `水箱有 ${V} 升水，浓度每升 ${c} 克的盐水以每分 ${rate} 升流入，混合后以同样的速度流出，$S'=a-bS$，求 $b$`, a: fr(rate, V), note: '流出的盐为 $\\frac{r}{V}S$' } : { q: `水箱有 ${V} 升水，浓度每升 ${c} 克的盐水以每分 ${rate} 升流入，混合后以同样的速度流出，很久以后水箱中有多少克盐？`, a: V * c, note: '浓度趋于流入的浓度' };
    }, 40),
    quiz('newton-cooling', '牛顿冷却定律', '输入温度（度）。', 'number', (d) => {
      const [room, start, p, n] = [d.int(1, 5) * 5, d.int(5, 10) * 8, d.pick([fr(1, 2), fr(1, 4)]), d.int(2, 3)];
      const gap = fr(start).times(p);
      const after = gap.times(Array.from({ length: n - 1 }).reduce<Fraction>((all) => all.times(p), fr(1)));
      return { q: `室温为 ${room} 度，物体从 ${room + start} 度冷却，10 分钟后为 $${gap.plus(room)}$ 度，${10 * n} 分钟后为多少度？`, a: after.plus(room), note: '与室温之差每 10 分钟乘以同一个数' };
    }, 60),
    quiz('time-constant', '电路的时间常数', NUMBER, 'number', (d) => {
      const [R, C, V, kind] = [d.int(2, 20), d.int(1, 9), d.int(1, 24), d.int(0, 1)];
      return kind ? { q: `电感 $L=${C}$、电阻 $R=${R}$ 串联，$LI'+RI=${V}$，求电流的极限值`, a: fr(V, R), note: '$I\'=0$ 时 $I=\\frac{V}{R}$' } : { q: `电感 $L=${C}$、电阻 $R=${R}$ 串联，$LI'+RI=${V}$，求时间常数 $\\tau$`, a: fr(C, R), note: '$e^{-Rt/L}=e^{-t/\\tau}$' };
    }, 30),
  ]),
  group('autonomous-equations', '自治方程与稳定性', [
    quiz('equilibria', '平衡解', '输入所有平衡解的 y 值。', 'list', (d) => {
      const [a, b, hasZero] = [...d.several(2, 1, 9), d.is()] as [number, number, boolean];
      return hasZero ? { q: `求 $y'=y${from(a, 'y')}${from(b, 'y')}$ 的平衡解`, a: `0,${a},${b}`, note: '令右边为 0' } : { q: `求 $y'=y^2-${a + b}y+${a * b}$ 的平衡解`, a: `${a},${b}`, note: '令右边为 0' };
    }, 30),
    quiz('equilibrium-stable', '平衡解的稳定性', YES_NO, 'word', (d) => {
      const [[a, b], sign, isFirst] = [d.several(2, -6, 6), d.sign(), d.is()];
      const slope = sign * (isFirst ? a - b : b - a);
      return { q: `$y'=${sign < 0 ? '-' : ''}${from(a, 'y')}${from(b, 'y')}$，平衡解 $y=${isFirst ? a : b}$ 稳定吗？`, a: yes(slope < 0), note: '$f\'(y_0)<0$ 时稳定，$f\'(y_0)>0$ 时不稳定' };
    }, 30),
    quiz('logistic', '逻辑斯谛方程', NUMBER, 'number', (d) => {
      const [K, r, y0, kind] = [d.int(1, 10) * 10, d.int(1, 5), d.int(1, 9), d.int(0, 1)];
      return kind ? { q: `$y'=${r === 1 ? '' : r}y\\left(1-\\frac{y}{${K}}\\right)$，$y(0)=${y0}$，求 $t\\to+\\infty$ 时 $y$ 的极限`, a: K, note: '趋于稳定的平衡解 $K$' } : { q: `$y'=${r === 1 ? '' : r}y\\left(1-\\frac{y}{${K}}\\right)$，$0<y<${K}$，$y$ 为多少时增长最快？`, a: K / 2, note: '$y(K-y)$ 在 $\\frac{K}{2}$ 处最大' };
    }, 30),
  ]),
  claims('existence-uniqueness', '解的存在与唯一', [
    ['$f$ 与 $f_y$ 在一点附近连续，则过该点有唯一的解', true, '存在唯一性定理'],
    ['$y\'=3y^{2/3}$，$y(0)=0$ 的解是唯一的', false, '$y=0$ 与 $y=x^3$ 都是解'],
    ['$y\'=y^2$，$y(0)=1$ 的解对每个 $x>0$ 都存在', false, '$y=\\frac{1}{1-x}$ 在 $x=1$ 处趋于无穷'],
    ['$y\'+p(x)y=q(x)$ 中 $p$、$q$ 在区间上连续，则解在整个区间上存在', true, '线性方程的解不会在中间趋于无穷'],
    ['$xy\'=2y$，$y(0)=0$ 有无穷多个解', true, '$y=Cx^2$；$f=\\frac{2y}{x}$ 在 $x=0$ 处不连续'],
    ['$xy\'=2y$，$y(0)=1$ 有解', false, '在 $x=0$ 处左边为 0'],
    ['只有 $f$ 连续，就能保证唯一性', false, '只能保证存在'],
    ['$y\'=\\sin(xy)$ 过每一点有唯一的解', true, '$f$ 与 $f_y$ 处处连续'],
    ['若 $y_1(x)<y_2(x)$ 在某点成立且满足唯一性，则此后仍成立', true, '积分曲线不相交'],
  ], 45),
]);

export const secondOrder = group('second-order-equations', '二阶与高阶微分方程', [
  group('second-order-homogeneous', '常系数齐次方程', [
    quiz('distinct-roots', '两个不同的实根', IN_X, 'value', (d) => {
      const [[a, b], p, q] = [d.several(2, -4, 4), d.int(-3, 3), d.other(-3, 3)];
      return { q: solve(`${second(-a - b, a * b)}=0`, 0, p + q, a * p + b * q), a: exps([p, a], [q, b]), note: '特征方程 $r^2+pr+q=0$，$y=C_1e^{r_1x}+C_2e^{r_2x}$' };
    }, 90),
    quiz('repeated-root', '重根', IN_X, 'value', (d) => {
      const [r, p, q] = [d.other(-4, 4), d.int(-4, 4), d.other(-4, 4)];
      return { q: solve(`${second(-2 * r, r * r)}=0`, 0, p, r * p + q), a: `(${sum([p, ''], [q, 'x'])})${exp(r)}`, note: '$y=(C_1+C_2x)e^{rx}$' };
    }, 75),
    quiz('complex-roots-solution', '共轭复根', IN_X, 'value', (d) => {
      const [a, b, p, q] = [d.int(-3, 3), d.int(1, 4), d.int(-4, 4), d.other(-4, 4)];
      const wave = sum([p, `\\cos ${term(b, 'x')}`], [q, `\\sin ${term(b, 'x')}`]);
      return { q: solve(`${second(-2 * a, a * a + b * b)}=0`, 0, p, a * p + b * q), a: a ? `${exp(a)}(${wave})` : wave, note: '$r=\\alpha\\pm\\beta i$，$y=e^{\\alpha x}(C_1\\cos\\beta x+C_2\\sin\\beta x)$' };
    }, 90),
  ]),
  group('wronskian', '叠加原理与朗斯基行列式', [
    quiz('wronskian-value', '计算朗斯基行列式', IN_X, 'value', (d) => {
      const [[a, b], kind, n] = [d.several(2, -4, 4), d.int(0, 2), d.int(2, 5)];
      if (kind === 0) return { q: `求 $${exp(a)}$ 与 $${exp(b)}$ 的朗斯基行列式`, a: term(b - a, exp(a + b)), note: '$W=y_1y_2\'-y_2y_1\'$' };
      if (kind === 1) return { q: `求 $\\cos ${n}x$ 与 $\\sin ${n}x$ 的朗斯基行列式`, a: n, note: '$n(\\cos^2nx+\\sin^2nx)$' };
      return { q: `求 $x$ 与 $${power('x', n)}$ 的朗斯基行列式`, a: term(n - 1, power('x', n)), note: '$W=y_1y_2\'-y_2y_1\'$' };
    }, 40),
    quiz('abel-formula', '阿贝尔公式', '输入精确值，例如 2e^(-3)。', 'value', (d) => {
      const [p, q, w, x] = [d.other(-4, 4), d.int(1, 9), d.int(1, 6), d.int(1, 3)];
      return { q: `$y_1$、$y_2$ 是 $${second(p, q)}=0$ 的解，$W(0)=${w}$，求 $W(${x})$`, a: term(w, `e^{${-p * x}}`), note: '$W\'=-pW$，$W=W(0)e^{-px}$' };
    }, 35),
    claims('wronskian-facts', '线性无关的解', [
      ['二阶线性齐次方程的解空间是二维的', true, '由两个初值决定'],
      ['两个解的朗斯基行列式或者恒为 0，或者处处不为 0', true, '阿贝尔公式'],
      ['$e^x$ 与 $e^{x+1}$ 可以组成基本解组', false, '它们成比例'],
      ['$e^x$ 与 $xe^x$ 线性无关', true, '比不是常数'],
      ['非齐次方程的两个解之差满足齐次方程', true, '右边相消'],
      ['非齐次方程的两个解之和仍是它的解', false, '右边变为两倍'],
      ['$\\sinh x$ 与 $\\cosh x$ 是 $y\'\'=y$ 的基本解组', true, '$W=\\pm1$'],
      ['非齐次方程的通解是特解加上齐次方程的通解', true, '$y=y_p+y_h$'],
    ], 25),
  ]),
  group('undetermined-coefficients', '待定系数法', [
    quiz('particular-exp', '右边是指数函数', '输入 A。', 'number', (d) => {
      for (;;) {
        const [p, q, r, k] = [d.int(-4, 4), d.int(-6, 6), d.other(-3, 3), d.other(-9, 9)];
        const size = r * r + p * r + q;
        if (size) return { q: `$${second(p, q)}=${term(k, exp(r))}$ 有特解 $y=A${exp(r)}$，求 $A$`, a: fr(k, size), note: '$A=\\frac{k}{r^2+pr+q}$' };
      }
    }, 40),
    quiz('particular-polynomial', '右边是多项式', '输入特解，它是多项式。', 'value', (d) => {
      const [p, q, a, b] = [d.int(-4, 4), d.other(-3, 3), d.other(-4, 4), d.int(-4, 4)];
      return { q: `求 $${second(p, q)}=${sum([q * a, 'x'], [p * a + q * b, ''])}$ 的多项式特解`, a: sum([a, 'x'], [b, '']), note: '设 $y=ax+b$，比较系数' };
    }, 50),
    quiz('particular-form', '特解的形式', '输入 x 的次数 s，特解为 $x^sAe^{rx}$。', 'number', (d) => {
      const [[a, b], kind] = [d.several(2, -4, 4), d.int(0, 2)];
      const [r, s] = kind === 2 ? [a, 2] : kind === 1 ? [a, 1] : [a + b === a || a + b === b ? a + b + 7 : a + b, 0];
      const equation = kind === 2 ? second(-2 * a, a * a) : second(-a - b, a * b);
      return { q: `$${equation}=${exp(r) === '1' ? '1' : exp(r)}$，特解应设为 $x^sA${exp(r) === '1' ? '' : exp(r)}$，求 $s$`, a: s, note: '$s$ 是 $r$ 作为特征根的重数' };
    }, 40),
    quiz('particular-trig', '右边是正弦或余弦', '输入特解。', 'value', (d) => {
      for (;;) {
        const [q, w, k, name] = [d.int(1, 9), d.int(1, 4), d.other(-9, 9), d.pick(['sin', 'cos'])];
        if (q !== w * w) return { q: `求 $${second(0, q)}=${term(k, `\\${name} ${term(w, 'x')}`)}$ 的形如 $A\\${name} ${term(w, 'x')}$ 的特解`, a: term(fr(k, q - w * w), `\\${name} ${term(w, 'x')}`), note: '$A=\\frac{k}{q-\\omega^2}$' };
      }
    }, 40),
  ]),
  group('exponential-response', '算子与指数响应公式', [
    quiz('operator-value', '特征多项式的值', NUMBER, 'number', (d) => {
      const [p, q, r] = [d.int(-5, 5), d.int(-6, 6), d.other(-4, 4)];
      return { q: `$P(D)=${sum([1, 'D^2'], [p, 'D'], [q, ''])}$，$P(D)${exp(r)}=k${exp(r)}$，求 $k$`, a: r * r + p * r + q, note: '$P(D)e^{rx}=P(r)e^{rx}$' };
    }, 25),
    quiz('resonant-response', '共振的情形', '输入 A，特解为 $Axe^{rx}$。', 'number', (d) => {
      const [[a, b], k] = [d.several(2, -4, 4), d.other(-9, 9)];
      const [r, other] = a ? [a, b] : [b, a];
      return { q: `$${second(-a - b, a * b)}=${term(k, exp(r))}$ 有特解 $y=Ax${exp(r)}$，求 $A$`, a: fr(k, r - other), note: '$P(r)=0$ 时 $A=\\frac{k}{P\'(r)}$' };
    }, 45),
    quiz('complex-gain', '复增益', VALUE, 'value', (d) => {
      const [c, q, w] = [d.int(1, 6), d.int(1, 9), d.int(1, 4)];
      const [re, im] = [q - w * w, c * w];
      return { q: `$y''+${term(c, 'y\'')}+${term(q, 'y')}=\\cos ${term(w, 't')}$，求稳态响应的振幅`, a: rootOf(fr(1, re * re + im * im)), note: '$\\left|\\frac{1}{P(i\\omega)}\\right|=\\frac{1}{\\sqrt{(q-\\omega^2)^2+c^2\\omega^2}}$' };
    }, 60),
  ]),
  group('variation-parameters', '常数变易法', [
    quiz('varied-derivative', '系数的导数', IN_X, 'value', (d) => {
      const [[right, sine, cosine], isFirst] = [d.pick([['\\frac{1}{\\cos x}', '\\tan x', '1'], ['\\tan x', '\\frac{\\sin^2x}{\\cos x}', '\\sin x'], ['x', 'x\\sin x', 'x\\cos x'], ['e^x', 'e^x\\sin x', 'e^x\\cos x'], ['\\frac{1}{\\sin x}', '1', '\\frac{\\cos x}{\\sin x}']]), d.is()];
      return { q: `$y''+y=${right}$，$y=u\\cos x+v\\sin x$，$u'\\cos x+v'\\sin x=0$，求 $${isFirst ? 'u' : 'v'}'$`, a: isFirst ? `-${sine}` : cosine, note: '$u\'=-\\frac{y_2f}{W}$，$v\'=\\frac{y_1f}{W}$，这里 $W=1$' };
    }, 50),
    quiz('varied-solution', '用公式求特解', '输入特解在 x=1 处的值。', 'number', (d) => {
      const [n, k] = [d.int(0, 4), d.int(1, 9)];
      return { q: `$y''=${n ? term(k, power('x', n)) : k}$，由公式 $y=\\int_0^x(x-t)f(t)\\,\\mathrm{d}t$，求 $y(1)$`, a: fr(k, (n + 1) * (n + 2)), note: '$y_1=1$，$y_2=x$，$W=1$' };
    }, 45),
    claims('variation-facts', '常数变易法的使用', [
      ['常数变易法可以用于变系数的线性方程', true, '只要知道齐次方程的两个解'],
      ['常数变易法要求右边是指数、三角函数或多项式', false, '右边可以是任何连续函数'],
      ['用公式前，要把 $y\'\'$ 的系数化为 1', true, '否则 $f$ 不对'],
      ['附加条件是 $u\'y_1+v\'y_2=0$', true, '它使计算简化'],
      ['$y\'\'+y=\\tan x$ 可以用待定系数法', false, '$\\tan x$ 的导数不在有限维空间中'],
      ['公式中的 $W$ 是 $y_1$、$y_2$ 的朗斯基行列式', true, '它不为 0'],
      ['积分时取不同的常数，得到的仍是特解', true, '只是加上齐次方程的解'],
    ], 30),
  ]),
  group('damped-oscillations', '阻尼、受迫振动与共振', [
    quiz('damping-kind', '阻尼的类型', '输入 1 欠阻尼、2 临界阻尼、3 过阻尼。', 'word', (d) => {
      const [w, kind] = [d.int(1, 5), d.int(1, 3)];
      const c = kind === 2 ? 2 * w : kind === 1 ? d.int(1, 2 * w - 1) : d.int(2 * w + 1, 2 * w + 6);
      return { q: `$x''+${term(c, 'x\'')}+${term(w * w, 'x')}=0$ 是哪一种阻尼？`, a: [`${kind}`, ['欠阻尼', '临界阻尼', '过阻尼'][kind - 1]], note: '看 $c^2-4mk$ 的符号：负为欠阻尼，0 为临界阻尼，正为过阻尼' };
    }, 30),
    quiz('natural-frequency', '固有角频率', VALUE, 'value', (d) => {
      const [m, k, isCritical] = [d.int(1, 9), d.int(1, 36), d.is(0.4)];
      return isCritical ? { q: `$${term(m, 'x\'\'')}+cx'+${term(k, 'x')}=0$，求临界阻尼的 $c$`, a: surd(2, m * k), note: '$c^2=4mk$' } : { q: `求 $${term(m, 'x\'\'')}+${term(k, 'x')}=0$ 的固有角频率`, a: rootOf(fr(k, m)), note: '$\\omega_0=\\sqrt{\\frac{k}{m}}$' };
    }, 30),
    quiz('resonance-frequency', '共振', '输入 w。', 'value', (d) => {
      const [k, c, hasDamping] = [d.int(3, 40), d.int(1, 2), d.is(0.4)];
      return hasDamping ? { q: `$x''+${term(c, 'x\'')}+${k}x=\\cos\\omega t$，$\\omega$ 为多少时稳态振幅最大？`, a: rootOf(fr(2 * k - c * c, 2)), note: '$\\omega^2=\\omega_0^2-\\frac{c^2}{2}$' } : { q: `$x''+${k}x=\\cos\\omega t$，$\\omega>0$ 为多少时发生共振？`, a: root(k), note: '$\\omega=\\omega_0$' };
    }, 40),
    claims('damped-motion-facts', '振动的性质', [
      ['欠阻尼时，位移反复经过平衡位置', true, '特征根是复数'],
      ['过阻尼时，位移最多经过平衡位置一次', true, '两个指数函数之和最多有一个零点'],
      ['阻尼使振动的角频率变大', false, '$\\omega_d=\\sqrt{\\omega_0^2-\\frac{c^2}{4}}<\\omega_0$'],
      ['无阻尼共振时，振幅随时间线性增长', true, '特解含 $t\\sin\\omega_0t$'],
      ['有阻尼时，初值的影响逐渐消失', true, '齐次方程的解趋于 0'],
      ['稳态响应的频率等于固有频率', false, '等于外力的频率'],
      ['两个相近频率的叠加产生拍', true, '振幅缓慢变化'],
    ], 25),
  ]),
  group('higher-order-equations', '高阶线性方程', [
    quiz('characteristic-roots', '特征根', LIST, 'list', (d) => {
      const [[a, b], kind, w] = [d.several(2, -4, 4), d.int(0, 2), d.int(1, 5)];
      if (kind === 0) return { q: `求 $${sum([1, 'y\'\'\''], [-w * w, 'y\''])}=0$ 的特征根`, a: `0,${w},-${w}`, note: '$r^3-a^2r=0$' };
      if (kind === 1) return { q: `求 $${sum([1, 'y^{(4)}'], [-(w ** 4), 'y'])}=0$ 的特征根`, a: `${w},-${w},${w === 1 ? '' : w}i,-${w === 1 ? '' : w}i`, note: '$r^4=a^4$' };
      return { q: `求 $${sum([1, 'y\'\'\''], [-a - b, 'y\'\''], [a * b, 'y\''])}=0$ 的不同的特征根`, a: [...new Set([0, a, b])].join(','), note: '提取 $r$' };
    }, 50),
    quiz('solution-from-roots', '由特征根求方程', '输入 (p, q, r)。', 'tuple', (d) => {
      const [a, b, c] = d.several(3, -3, 4);
      return { q: `$y'''+py''+qy'+ry=0$ 的特征根为 ${a}、${b}、${c}，求 $p$、$q$、$r$`, a: tuple(-(a + b + c), a * b + b * c + c * a, -a * b * c), note: '展开 $(r-r_1)(r-r_2)(r-r_3)$' };
    }, 50),
    claims('higher-order-facts', '高阶方程的解', [
      ['$y\'\'\'=0$ 的通解为 $C_1+C_2x+C_3x^2$', true, '0 是三重特征根'],
      ['四阶方程的特征根 $2$ 为三重时，有解 $x^2e^{2x}$', true, '$x^ke^{rx}$，$k$ 小于重数'],
      ['二重的复根 $\\pm i$ 给出 $x\\cos x$ 与 $x\\sin x$', true, '与实的重根相同'],
      ['$y^{(4)}+2y\'\'+y=0$ 的每个解都有界', false, '$\\pm i$ 是二重根，有解 $x\\sin x$'],
      ['所有特征根的实部为负时，每个解趋于 0', true, '指数函数趋于 0'],
      ['$y\'\'\'=y$ 的解都是实指数函数的组合', false, '还有复根 $-\\frac{1}{2}\\pm\\frac{\\sqrt{3}}{2}i$'],
      ['$n$ 阶常系数线性齐次方程的解空间是 $n$ 维的', true, '特征根按重数共 $n$ 个'],
    ], 35),
  ]),
  group('euler-cauchy', '欧拉-柯西方程', [
    quiz('euler-exponents', '指数', '输入 r 的所有值。', 'list', (d) => {
      const [a, b] = d.several(2, -4, 5);
      return { q: `$y=x^r$ 满足 $${sum([1, 'x^2y\'\''], [1 - a - b, 'xy\''], [a * b, 'y'])}=0$，求 $r$`, a: `${a},${b}`, note: '$r(r-1)+pr+q=0$' };
    }, 50),
    quiz('euler-solution', '求解', '输入 x 的表达式（x>0）。', 'value', (d) => {
      const [[a, b], p, q, isDouble] = [d.several(2, -3, 4), d.int(-3, 3), d.other(-3, 3), d.is(0.3)];
      const at = (r: number) => (r === 0 ? '' : r === 1 ? 'x' : `x^{${r}}`);
      if (isDouble) return { q: solve(`${sum([1, 'x^2y\'\''], [1 - 2 * b, 'xy\''], [b * b, 'y'])}=0`, 1, p, b * p + q), a: `${at(b)}(${sum([p, ''], [q, '\\ln x'])})`, note: '重根时 $y=x^r(C_1+C_2\\ln x)$' };
      return { q: solve(`${sum([1, 'x^2y\'\''], [1 - a - b, 'xy\''], [a * b, 'y'])}=0`, 1, p + q, a * p + b * q), a: sum([p, at(a)], [q, at(b)]), note: '$y=C_1x^{r_1}+C_2x^{r_2}$' };
    }, 90),
  ]),
  group('series-solutions', '幂级数解法', [
    quiz('series-coefficient', '级数解的系数', NUMBER, 'number', (d) => {
      const [kind, k, n] = [d.int(0, 2), d.int(1, 3), d.int(2, 5)];
      if (kind === 0) return { q: `$y'=${term(k, 'y')}$，$y(0)=1$，$y=\\sum a_nx^n$，求 $a_{${n}}$`, a: fr(k ** n, factorial(n)), note: '$(n+1)a_{n+1}=ka_n$' };
      if (kind === 1) return { q: `$y''=${term(k, 'xy')}$，$y(0)=1$，$y'(0)=0$，$y=\\sum a_nx^n$，求 $a_{${n > 3 ? 6 : 3}}$`, a: n > 3 ? fr(k * k, 180) : fr(k, 6), note: '$(n+2)(n+1)a_{n+2}=ka_{n-1}$' };
      return { q: `$y'=${term(2 * k, 'xy')}$，$y(0)=1$，$y=\\sum a_nx^n$，求 $a_4$`, a: fr(k * k, 2), note: '$(n+1)a_{n+1}=2ka_{n-1}$，它是 $e^{kx^2}$' };
    }, 75),
    quiz('recurrence-factor', '递推公式', '输入 k。', 'number', (d) => {
      const [n, c] = [d.int(0, 6), d.int(1, 9)];
      return { q: `$y''+${term(c, 'y')}=0$，$y=\\sum a_nx^n$，$a_{${n + 2}}=ka_{${n}}$，求 $k$`, a: fr(-c, (n + 1) * (n + 2)), note: '$(n+2)(n+1)a_{n+2}=-ca_n$' };
    }, 40),
    quiz('guaranteed-radius', '保证的收敛半径', VALUE, 'value', (d) => {
      const [a, b, isComplex] = [d.int(0, 5), d.int(1, 6), d.is()];
      return isComplex ? { q: `$(x^2+${b * b})y''+xy'+y=0$ 在 $x=${a}$ 处的幂级数解，收敛半径至少为多少？`, a: root(a * a + b * b), note: `到最近的奇点 $\\pm ${b === 1 ? '' : b}i$ 的距离` } : { q: `$(x-${a + b})y''+y=0$ 在 $x=${a}$ 处的幂级数解，收敛半径至少为多少？`, a: b, note: '到最近的奇点的距离' };
    }, 35),
  ]),
  group('frobenius', '奇点与弗罗贝尼乌斯方法', [
    quiz('indicial-roots', '指标方程的根', '输入 r 的所有值。', 'list', (d) => {
      const [a, b, k] = [fr(d.int(-4, 4), d.int(1, 2)), d.int(-3, 4), d.other(-5, 5)];
      const [p, q] = [fr(1).minus(a).minus(b), a.times(b)];
      const roots = a.value === b ? `${b}` : `${a},${b}`;
      return { q: `求 $${sum([1, 'x^2y\'\''], [p, 'xy\''])}+(${sum([q, ''], [k, 'x'])})y=0$ 在 $x=0$ 处的指标方程的根`, a: roots, note: '$r(r-1)+p_0r+q_0=0$，只用 $x=0$ 处的值' };
    }, 60),
    quiz('singular-kind', '奇点的类型', '输入 1 常点、2 正则奇点、3 非正则奇点。', 'word', (d) => {
      const [text, kind, note] = d.pick<[string, number, string]>([
        ['xy\'\'+y\'+xy=0', 2, '$xp=1$，$x^2q=x^2$'], ['y\'\'+xy\'+y=0', 1, '系数在 0 处解析'], ['x^3y\'\'+y=0', 3, '$x^2q=\\frac{1}{x}$'],
        ['x^2y\'\'+xy\'+(x^2-1)y=0', 2, '贝塞尔方程：$xp=1$，$x^2q=x^2-1$'], ['x^2y\'\'+y\'=0', 3, '$xp=\\frac{1}{x}$'], ['(1-x^2)y\'\'-2xy\'+6y=0', 1, '勒让德方程在 0 处是常点'],
        ['xy\'\'+\\sin x\\cdot y=0', 1, '$\\frac{\\sin x}{x}$ 在 0 处解析'], ['x^2y\'\'+\\sin x\\cdot y\'+y=0', 2, '$xp=\\frac{\\sin x}{x}$，$x^2q=1$'],
      ]);
      return { q: `$x=0$ 是 $${text}$ 的哪一类点？`, a: [`${kind}`, ['常点', '正则奇点', '非正则奇点'][kind - 1]], note: `写成 $y''+py'+qy=0$，看 $xp$ 与 $x^2q$ 是否解析。${note}` };
    }, 50),
    claims('frobenius-facts', '弗罗贝尼乌斯解', [
      ['在正则奇点处，总有一个形如 $x^r\\sum a_nx^n$ 的解', true, '取较大的指标根'],
      ['两个指标根之差不是整数时，有两个这样的解', true, '它们线性无关'],
      ['指标根相等时，第二个解含 $\\ln x$', true, '与欧拉方程的重根相同'],
      ['指标根之差为正整数时，第二个解一定含 $\\ln x$', false, '有时不含，例如半整数阶的贝塞尔方程'],
      ['指标根必须是整数', false, '它可以是任何数'],
      ['在常点处，解可以展开为幂级数', true, '系数是解析的'],
      ['弗罗贝尼乌斯方法可以用于每个奇点', false, '只用于正则奇点'],
    ], 30),
  ]),
  group('special-functions', '贝塞尔函数与勒让德多项式', [
    quiz('legendre-value', '勒让德多项式的值', NUMBER, 'number', (d) => {
      const [n, x] = [d.int(2, 4), d.pick([fr(0), fr(1), fr(-1), fr(1, 2), fr(2), fr(-1, 2), fr(3)])];
      // (n+1)P = (2n+1)xP - nP.
      let [low, high] = [fr(1), x];
      for (let k = 1; k < n; k += 1) [low, high] = [high, x.times(high).times(2 * k + 1).minus(low.times(k)).over(k + 1)];
      return { q: `$P_0=1$，$P_1=x$，$(n+1)P_{n+1}=(2n+1)xP_n-nP_{n-1}$，求 $P_{${n}}\\left(${x}\\right)$`, a: high, note: '$P_2=\\frac{3x^2-1}{2}$，$P_3=\\frac{5x^3-3x}{2}$' };
    }, 60),
    quiz('legendre-integral', '勒让德多项式的正交性', NUMBER, 'number', (d) => {
      const [m, n] = [d.int(0, 8), d.int(0, 8)];
      const other = d.is() ? m : n;
      return { q: `求 $\\int_{-1}^1P_{${m}}(x)P_{${other}}(x)\\,\\mathrm{d}x$`, a: m === other ? fr(2, 2 * m + 1) : 0, note: '$m\\ne n$ 时为 0，$m=n$ 时为 $\\frac{2}{2n+1}$' };
    }, 25),
    quiz('bessel-coefficient', '贝塞尔函数的级数', NUMBER, 'number', (d) => {
      const [nu, k] = [d.int(0, 2), d.int(0, 2)];
      return { q: `$J_n(x)=\\sum_{k=0}^{\\infty}\\frac{(-1)^k}{k!\\,(k+n)!}\\left(\\frac{x}{2}\\right)^{2k+n}$，求 $J_{${nu}}$ 中 $${power('x', 2 * k + nu)}$ 的系数${2 * k + nu ? '' : '（常数项）'}`, a: fr(k % 2 ? -1 : 1, factorial(k) * factorial(k + nu) * 2 ** (2 * k + nu)), note: '代入相应的 $k$' };
    }, 40),
    claims('special-function-facts', '特殊函数的性质', [
      ['$J_0(0)=1$', true, '级数的第一项'],
      ['$J_1(0)=1$', false, '$J_1(0)=0$'],
      ['$J_0\'(x)=-J_1(x)$', true, '逐项求导'],
      ['$J_0$ 有无穷多个正零点', true, '它像衰减的余弦'],
      ['$P_n(1)=1$ 对每个 $n$ 成立', true, '标准化'],
      ['$P_n$ 是 $n$ 次多项式', true, '由递推公式得到'],
      ['$Y_0$ 在 $x=0$ 处有界', false, '它含 $\\ln x$'],
      ['圆形鼓面的振动用贝塞尔函数描述', true, '极坐标下分离变量'],
      ['$P_3$ 是偶函数', false, '$P_n$ 的奇偶与 $n$ 相同'],
    ], 25),
  ]),
]);

export const systemsAndPdes = group('systems-and-pdes', '方程组与偏微分方程', [
  group('linear-ode-systems', '线性微分方程组', [
    quiz('system-solution', '用特征值求解', '输入 $x(t),y(t)$ 两个分量。', 'tuple', (d) => {
      const [[a, b], p, q] = [d.several(2, -3, 3), d.int(-3, 3), d.other(-3, 3)];
      const { u, v, rows } = wholeSystem(d, a, b);
      const part = (place: number) => sum([p * u[place], a ? exp(a, 't') : ''], [q * v[place], b ? exp(b, 't') : '']);
      return { q: `$\\vec{x}\\,'=${matrix(rows)}\\vec{x}$，$\\vec{x}(0)=(${p * u[0] + q * v[0]},${p * u[1] + q * v[1]})$，求 $\\vec{x}(t)$`, a: tuple(part(0), part(1)), note: '$\\vec{x}=C_1e^{\\lambda_1t}\\vec{v}_1+C_2e^{\\lambda_2t}\\vec{v}_2$' };
    }, 150),
    quiz('companion-matrix', '化为一阶方程组', ROWS, 'tuple', (d) => {
      const [p, q] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `设 $x_1=y$，$x_2=y'$，把 $${second(p, q)}=0$ 写成 $\\vec{x}\\,'=A\\vec{x}$，求 $A$`, a: entries([[0, 1], [-q, -p]]), note: '$x_1\'=x_2$，$x_2\'=-qx_1-px_2$' };
    }, 30),
    claims('system-facts', '解的走向', [
      ['所有特征值的实部为负时，每个解趋于 0', true, '$e^{\\lambda t}\\to0$'],
      ['有一个正的特征值时，每个非零解都趋于无穷', false, '沿其他特征方向的解可以趋于 0'],
      ['特征值为 $\\pm2i$ 时，解是周期的', true, '周期为 $\\pi$'],
      ['$n$ 个方程的一阶线性齐次方程组的解空间是 $n$ 维的', true, '由 $\\vec{x}(0)$ 决定'],
      ['$e^{\\lambda t}\\vec{v}$ 是解，当且仅当 $A\\vec{v}=\\lambda\\vec{v}$（$\\vec{v}\\ne0$）', true, '代入即可'],
      ['特征值 $-1\\pm3i$ 的解向外旋转', false, '实部为负，向内旋转'],
      ['重特征值只有一个特征向量时，解含 $te^{\\lambda t}$', true, '若尔当块'],
    ], 30),
  ]),
  group('fundamental-matrix', '基本解矩阵与非齐次方程组', [
    quiz('liouville', '刘维尔公式', '输入精确值，例如 3e^4。', 'value', (d) => {
      const [rows, w, t] = [[vector(d, 2, -3, 3), vector(d, 2, -3, 3)], d.int(1, 5), d.int(1, 2)];
      const trace = rows[0][0] + rows[1][1];
      return { q: `$\\Phi'=${matrix(rows)}\\Phi$，$\\det\\Phi(0)=${w}$，求 $\\det\\Phi(${t})$`, a: trace ? term(w, `e^{${trace * t}}`) : w, note: '$\\det\\Phi(t)=\\det\\Phi(0)\\,e^{t\\cdot\\text{迹}}$' };
    }, 35),
    quiz('constant-source', '常数项与平衡解', '输入平衡解 (x, y)。', 'tuple', (d) => {
      for (;;) {
        const [rows, x] = [[vector(d, 2, -4, 4), vector(d, 2, -4, 4)], [d.int(-5, 5), d.int(-5, 5)]];
        if (rows[0][0] * rows[1][1] === rows[0][1] * rows[1][0]) continue;
        const source = rows.map((row) => -(row[0] * x[0] + row[1] * x[1]) || 0);
        return { q: `求 $\\vec{x}\\,'=${matrix(rows)}\\vec{x}+${matrix(source.map((value) => [value]))}$ 的常数解`, a: tuple(...x), note: '解 $A\\vec{x}=-\\vec{b}$' };
      }
    }, 60),
    claims('fundamental-facts', '基本解矩阵', [
      ['基本解矩阵的列是线性无关的解', true, '所以它总是可逆'],
      ['$e^{At}$ 是在 $t=0$ 处等于 $I$ 的基本解矩阵', true, '$e^{A\\cdot0}=I$'],
      ['$e^{At}=\\Phi(t)\\Phi(0)^{-1}$', true, '两边满足同一个方程与初值'],
      ['$\\Phi$ 为基本解矩阵，$C$ 可逆时，$C\\Phi$ 也总是基本解矩阵', false, '应为 $\\Phi C$'],
      ['非齐次方程组有特解 $\\Phi\\int\\Phi^{-1}\\vec{f}\\,\\mathrm{d}t$', true, '常数变易法'],
      ['$e^{A(t+s)}=e^{At}e^{As}$', true, '$At$ 与 $As$ 可交换'],
      ['初值为 $\\vec{x}(0)$ 的解是 $\\vec{x}(0)e^{At}$', false, '应为 $e^{At}\\vec{x}(0)$'],
    ], 30),
  ]),
  group('phase-portraits', '线性方程组的相图', [
    quiz('portrait-from-values', '由特征值判断', '输入 1 稳定结点、2 不稳定结点、3 鞍点、4 稳定焦点、5 不稳定焦点、6 中心。', 'word', (d) => {
      const [kind, a, b] = [d.int(1, 6), d.int(1, 4), d.int(5, 9)];
      const text = [`${-a} 与 ${-b}`, `${a} 与 ${b}`, `${-a} 与 ${b}`, `$${-a}\\pm${b}i$`, `$${a}\\pm${b}i$`, `$\\pm${b}i$`][kind - 1];
      return { q: `特征值为 ${text}，原点是哪一类？`, a: [`${kind}`, PORTRAITS[kind - 1]], note: '实根同号为结点，异号为鞍点，复根为焦点，纯虚根为中心；实部为负则稳定' };
    }, 20),
    quiz('portrait-from-trace', '由迹与行列式判断', '输入 1 稳定结点、2 不稳定结点、3 鞍点、4 稳定焦点、5 不稳定焦点、6 中心。', 'word', (d) => {
      for (;;) {
        const [t, D] = [d.int(-6, 6), d.other(-8, 12)];
        const gap = t * t - 4 * D;
        if (!gap) continue;
        const kind = D < 0 ? 3 : gap > 0 ? (t < 0 ? 1 : 2) : t < 0 ? 4 : t > 0 ? 5 : 6;
        return { q: `二阶矩阵的迹为 ${t}，行列式为 ${D}，原点是哪一类？`, a: [`${kind}`, PORTRAITS[kind - 1]], note: '$D<0$ 为鞍点；$T^2>4D$ 为结点，$T^2<4D$ 为焦点或中心；$T<0$ 时稳定' };
      }
    }, 35),
  ]),
  group('nonlinear-systems', '非线性方程组与线性化', [
    quiz('system-equilibrium', '平衡点', '输入不是原点的平衡点 (x, y)。', 'tuple', (d) => {
      const [a, b, c, e] = [d.int(1, 9), d.int(1, 9), d.int(1, 9), d.int(1, 9)];
      return { q: `求 $x'=x(${a}-${term(b, 'y')})$，$y'=y(${term(c, 'x')}-${e})$ 在 $x,y>0$ 内的平衡点`, a: tuple(fr(e, c), fr(a, b)), note: '令两个括号都为 0' };
    }, 35),
    quiz('linearize', '在平衡点处线性化', ROWS, 'tuple', (d) => {
      const [a, b, c] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4)];
      // x' = ay + x^2 - px and y' = bx + cxy have an equilibrium at the origin.
      const p = d.other(-4, 4);
      return { q: `求 $x'=${sum([1, 'x^2'], [p, 'x'], [a, 'y'])}$，$y'=${sum([b, 'x'], [c, 'xy'])}$ 在原点处的雅可比矩阵`, a: entries([[p, a], [b, 0]]), note: '只有一次项留下' };
    }, 35),
    claims('linearization-facts', '线性化的结论', [
      ['线性化为鞍点时，非线性系统在该点附近也是鞍点', true, '特征值的实部不为 0'],
      ['线性化为中心时，非线性系统一定是中心', false, '小的改变可以使它成为焦点'],
      ['线性化为稳定焦点时，平衡点是稳定的', true, '解仍然趋于平衡点'],
      ['线性化描述整个平面上的走向', false, '只描述平衡点附近'],
      ['无阻尼的摆在最高点处是鞍点', true, '特征值一正一负'],
      ['有阻尼的摆在最低点处是稳定的', true, '能量减少'],
      ['极限环是线性方程组也有的现象', false, '它是孤立的周期解，只在非线性系统中出现'],
      ['捕食者与猎物的模型有周期解', true, '轨线绕平衡点封闭'],
    ], 30),
  ]),
  group('boundary-values', '边值问题与特征函数', [
    quiz('boundary-eigenvalue', '边值问题的特征值', '输入精确值，可以含 pi。', 'value', (d) => {
      const [n, L, kind] = [d.int(1, 5), d.int(1, 4), d.int(0, 1)];
      if (kind) {
        const m = 2 * n - 1;
        return { q: `$y''+\\lambda y=0$，$y(0)=0$，$y'(${L})=0$，求从小到大第 ${n} 个特征值`, a: piSquared(m * m, 4 * L * L), note: '$\\sin\\frac{(2n-1)\\pi x}{2L}$' };
      }
      return { q: `$y''+\\lambda y=0$，$y(0)=y(${L})=0$，求从小到大第 ${n} 个特征值`, a: piSquared(n * n, L * L), note: '$\\sin\\frac{n\\pi x}{L}$，$\\lambda_n=\\frac{n^2\\pi^2}{L^2}$' };
    }, 45),
    quiz('boundary-solutions', '解的个数', '输入 0、1 或 3，3 表示无穷多个。', 'number', (d) => {
      const [w, c] = [d.int(1, 5), d.int(0, 3)];
      const isHalf = d.is(0.4);
      if (isHalf) return { q: `$y''+${term(w * w, 'y')}=0$，$y(0)=0$，$y\\left(${piTimes(1, 2 * w)}\\right)=${c}$ 有几个解？`, a: 1, note: '$C\\sin\\frac{\\pi}{2}=c$ 有唯一解' };
      return { q: `$y''+${term(w * w, 'y')}=0$，$y(0)=0$，$y(\\pi)=${c}$ 有几个解？`, a: c ? 0 : 3, note: '$\\sin\\omega\\pi=0$，所以只有 $y(\\pi)=0$ 时有解，且有无穷多个' };
    }, 40),
    claims('boundary-facts', '边值问题的性质', [
      ['边值问题总有唯一的解', false, '可以无解或有无穷多个解'],
      ['$y\'\'+\\lambda y=0$，$y(0)=y(L)=0$ 的特征值都为正', true, '$\\lambda\\le0$ 时只有零解'],
      ['$y\'\'+\\lambda y=0$，$y\'(0)=y\'(L)=0$ 有特征值 0', true, '特征函数为常数'],
      ['不同特征值的特征函数在 $[0,L]$ 上正交', true, '分部积分两次'],
      ['区间越长，第一个特征值越大', false, '$\\lambda_1=\\frac{\\pi^2}{L^2}$'],
      ['琴弦的振动频率由这样的特征值决定', true, '频率与 $\\sqrt{\\lambda_n}$ 成正比'],
      ['特征函数乘以常数仍是特征函数', true, '方程是线性齐次的'],
    ], 30),
  ]),
  group('sturm-liouville', '施图姆-刘维尔问题', [
    quiz('sturm-weight', '权函数与标准形式', '输入 x 的表达式。', 'value', (d) => {
      const [text, a, note] = d.pick<[string, string, string]>([
        ['$y\'\'+\\lambda y=0$', '1', '$p=1$，$w=1$'], ['$(xy\')\'+\\lambda xy=0$', 'x', '$\\lambda$ 的系数'], ['$((1-x^2)y\')\'+\\lambda y=0$', '1', '勒让德方程，权为 1'],
        ['$y\'\'-2xy\'+\\lambda y=0$（先乘以 $e^{-x^2}$）', 'e^{-x^2}', '埃尔米特方程'], ['$xy\'\'+(1-x)y\'+\\lambda y=0$（先乘以 $e^{-x}$）', 'e^{-x}', '拉盖尔方程'],
        ['$x^2y\'\'+xy\'+\\lambda y=0$（先除以 $x$）', '\\frac{1}{x}', '$(xy\')\'+\\frac{\\lambda}{x}y=0$'], ['$y\'\'+2y\'+\\lambda y=0$（先乘以 $e^{2x}$）', 'e^{2x}', '$(e^{2x}y\')\'+\\lambda e^{2x}y=0$'],
      ]);
      return { q: `写成 $(py')'+qy+\\lambda wy=0$，求 ${text} 的权函数 $w$`, a, note };
    }, 45),
    quiz('sturm-multiplier', '化为标准形式的乘数', '输入乘数，即 x 的表达式。', 'value', (d) => {
      const [k, kind] = [d.other(-5, 5), d.int(0, 1)];
      return kind ? { q: `$${sum([1, 'y\'\''], [k, 'y\''])}+\\lambda y=0$ 乘以什么，能写成 $(py')'+\\lambda wy=0$？`, a: exp(k), note: '$p=e^{\\int b\\,\\mathrm{d}x}$' } : { q: `$y''${k < 0 ? '-' : '+'}${Math.abs(2 * k)}xy'+\\lambda y=0$ 乘以什么，能写成 $(py')'+\\lambda wy=0$？`, a: exp(k, 'x^2'), note: '$p=e^{\\int b\\,\\mathrm{d}x}$' };
    }, 35),
    claims('sturm-facts', '施图姆-刘维尔理论', [
      ['特征值都是实数', true, '算子是自伴的'],
      ['不同特征值的特征函数对权 $w$ 正交', true, '$\\int y_my_nw\\,\\mathrm{d}x=0$'],
      ['特征值有最大的一个', false, '它们趋于 $+\\infty$'],
      ['第 $n$ 个特征函数在区间内有 $n-1$ 个零点', true, '振荡定理'],
      ['满足条件的函数可以按特征函数展开', true, '特征函数系是完备的'],
      ['傅里叶正弦级数是一个特例', true, '$p=w=1$，$q=0$'],
      ['分离的边界条件下，每个特征值有两个线性无关的特征函数', false, '只有一个'],
      ['它与对称矩阵的谱定理相似', true, '内积换成加权的积分'],
    ], 25),
  ]),
  group('pde-concept', '热方程、波动方程与拉普拉斯方程', [
    quiz('pde-check', '代入偏微分方程', '输入 k。', 'number', (d) => {
      const [a, c, kind] = [d.int(1, 5), d.int(1, 5), d.int(0, 2)];
      if (kind === 0) return { q: `$u=e^{-kt}\\sin ${term(a, 'x')}$ 满足热方程 $u_t=${term(c, 'u_{xx}')}$，求 $k$`, a: c * a * a, note: '$u_t=-ku$，$u_{xx}=-a^2u$' };
      if (kind === 1) return { q: `$u=\\sin ${term(a, 'x')}\\cos kt$（$k>0$）满足波动方程 $u_{tt}=${term(c * c, 'u_{xx}')}$，求 $k$`, a: a * c, note: '$k^2=c^2a^2$' };
      return { q: `$u=e^{kx}\\sin ${term(a, 'y')}$（$k>0$）满足拉普拉斯方程 $u_{xx}+u_{yy}=0$，求 $k$`, a, note: '$k^2-a^2=0$' };
    }, 40),
    claims('pde-facts', '三种方程的性质', [
      ['热方程使温度随时间变得平滑', true, '高频的部分衰减得快'],
      ['波动方程的解保持能量（没有阻尼时）', true, '动能与势能之和不变'],
      ['拉普拉斯方程描述稳定的温度分布', true, '$u_t=0$'],
      ['热方程只要一个初始条件 $u(x,0)$', true, '对 $t$ 是一阶的'],
      ['波动方程只要一个初始条件', false, '还要 $u_t(x,0)$'],
      ['调和函数的最大值在区域内部取得', false, '非常数时，只在边界上取得'],
      ['热方程 $u_t=ku_{xx}$ 的稳定解是一次函数', true, '$u_{xx}=0$'],
      ['热方程倒着求解是稳定的', false, '高频的误差增长得很快'],
    ], 30),
    quiz('steady-temperature', '稳定的温度', '输入温度。', 'number', (d) => {
      const [L, a, b] = [d.int(2, 10), d.int(0, 10) * 10, d.int(0, 10) * 10];
      const at = d.int(1, L - 1);
      return { q: `长为 ${L} 的细杆，两端 $x=0$ 与 $x=${L}$ 的温度保持为 ${a} 与 ${b}，求稳定时 $x=${at}$ 处的温度`, a: fr((b - a) * at, L).plus(a), note: '$u\'\'=0$，温度是 $x$ 的一次函数' };
    }, 30),
  ]),
  group('separation-variables', '分离变量法', [
    quiz('heat-mode-decay', '热方程的衰减', '输入 r，可以含 pi。', 'value', (d) => {
      const [n, L, k] = [d.int(1, 5), d.int(1, 4), d.int(1, 5)];
      return { q: `$u_t=${term(k, 'u_{xx}')}$，$u(0,t)=u(${L},t)=0$，$u(x,0)=\\sin${n === 1 && L === 1 ? '\\pi x' : `\\left(${piTimes(n, L)} x\\right)`}$，$u=e^{-rt}u(x,0)$，求 $r$`, a: piSquared(k * n * n, L * L), note: '$r=k\\left(\\frac{n\\pi}{L}\\right)^2$' };
    }, 45),
    quiz('wave-mode-frequency', '弦的振动', '输入角频率，可以含 pi。', 'value', (d) => {
      const [n, L, c] = [d.int(1, 5), d.int(1, 6), d.int(1, 6)];
      return { q: `$u_{tt}=${term(c * c, 'u_{xx}')}$，$u(0,t)=u(${L},t)=0$，求第 ${n} 个振动模式的角频率`, a: piTimes(n * c, L), note: '$\\omega_n=\\frac{n\\pi c}{L}$' };
    }, 35),
    claims('separation-facts', '分离变量的步骤', [
      ['设 $u=X(x)T(t)$，两边各只含一个变量，所以都等于常数', true, '分离常数'],
      ['边界条件决定允许的分离常数', true, '它们是边值问题的特征值'],
      ['初始条件决定级数的系数', true, '用傅里叶级数'],
      ['两端固定时用余弦级数', false, '用正弦级数'],
      ['两端绝热时用余弦级数', true, '$u_x=0$'],
      ['两端温度为 0 时，$t\\to+\\infty$ 的温度为初始温度的平均值', false, '温度趋于 0；两端绝热时才是平均值'],
      ['高次的模式衰减得更快', true, '衰减的速度与 $n^2$ 成正比'],
    ], 30),
  ]),
  group('dalembert', '行波与达朗贝尔解', [
    quiz('dalembert-value', '达朗贝尔公式', NUMBER, 'number', (d) => {
      const [c, x, t, n] = [d.int(1, 3), d.int(-3, 3), d.int(1, 2), d.int(2, 3)];
      return { q: `$u_{tt}=${term(c * c, 'u_{xx}')}$，$u(x,0)=${power('x', n)}$，$u_t(x,0)=0$，求 $u(${x},${t})$`, a: ((x + c * t) ** n + (x - c * t) ** n) / 2, note: '$u=\\frac{f(x+ct)+f(x-ct)}{2}$' };
    }, 50),
    quiz('dalembert-velocity', '有初速度时', NUMBER, 'number', (d) => {
      const [c, x, t, v] = [d.int(1, 3), d.int(-3, 3), d.int(1, 3), d.other(-4, 4)];
      return { q: `$u_{tt}=${term(c * c, 'u_{xx}')}$，$u(x,0)=0$，$u_t(x,0)=${term(2 * v, 'x')}$，求 $u(${x},${t})$`, a: 2 * v * x * t || 0, note: '$u=\\frac{1}{2c}\\int_{x-ct}^{x+ct}g(s)\\,\\mathrm{d}s$' };
    }, 50),
    quiz('traveling-wave-speed', '行波的速度', '输入速度，向右为正。', 'number', (d) => {
      const [a, b] = [d.int(1, 6), d.other(-9, 9)];
      return { q: `求行波 $u=f(${sum([a, 'x'], [b, 't'])})$ 的速度`, a: fr(-b, a), note: '$f(x-ct)$ 向右，速度为 $c$' };
    }, 25),
  ]),
]);
