import { group, NUMBER, quiz, VALUE } from '../quiz';
import { fr, sum, term, type Dice, type Fraction, type Real } from '../tools';
import { claims, decimal, DECIMAL, entries, exp, factorial, IN_T, IN_X, matrix, multiply, power, ROWS, tuple } from './write';

const PROBABILITY = '输入概率。';
const EXACT = '输入精确值（可以含 e），或保留三位有效数字的小数。';
const total = (values: number[]) => values.reduce((all, value) => all + value, 0);
/** Parts of 1 over the same number, for the table of a random variable. */
function shares(d: Dice, count: number) {
  const parts = Array.from({ length: count }, () => d.int(1, 5));
  return { parts, all: total(parts) };
}
const table = (heads: (Real | string)[], rows: [string, (Real | string)[]][], first: string) =>
  `$\\begin{array}{c|${'c'.repeat(heads.length)}}${first}&${heads.join('&')}\\\\\\hline ${rows.map(([name, row]) => `${name}&${row.join('&')}`).join('\\\\')}\\end{array}$`;
/** The table of a random variable whose mean is a whole number. */
function evenTable(d: Dice) {
  for (;;) {
    const [{ parts, all }, values] = [shares(d, 3), d.several(3, -3, 7)];
    const mean = total(parts.map((part, place) => (part * values[place]) / all));
    const isEven = total(parts.map((part, place) => part * values[place])) % all === 0;
    if (isEven) return { shown: table(values, [['P', parts.map((part) => fr(part, all))]], 'X'), mean: Math.round(mean), variance: fr(total(parts.map((part, place) => part * (values[place] - Math.round(mean)) ** 2)), all) };
  }
}
/** e to a power, with a factor before it. */
const factorExp = (factor: Real, power: Real) => term(factor, `e^{${power}}`);

export const moreStatistics = group('data-and-charts', '数据、图表与抽样', [
  group('reading-charts', '统计表与统计图', [
    quiz('pie-chart', '扇形图', NUMBER, 'number', (d) => {
      const [p, n, asksAngle] = [d.int(1, 15) * 5, d.int(2, 20) * 20, d.is()];
      return asksAngle ? { q: `扇形图中占 ${p}% 的一项，圆心角是多少度？`, a: (360 * p) / 100, note: '$360^\\circ$ 乘以百分比' } : { q: `扇形图中一项占 ${p}%，共有 ${n} 人，这一项有多少人？`, a: (n * p) / 100, note: '总数乘以百分比' };
    }, 25),
    quiz('frequency-table', '频数表', NUMBER, 'number', (d) => {
      const counts = Array.from({ length: 4 }, () => d.int(2, 12));
      const head = table([1, 2, 3, 4], [['n', counts]], 'x');
      const kind = d.int(0, 2);
      if (kind === 0) return { q: `${head}，求平均值（$n$ 为频数）`, a: fr(total(counts.map((count, place) => count * (place + 1))), total(counts)), note: '$\\frac{\\sum xn}{\\sum n}$' };
      if (kind === 1) return { q: `${head}，求 $x\\le2$ 的频率（$n$ 为频数）`, a: fr(counts[0] + counts[1], total(counts)), note: '频数除以总数' };
      return { q: `${head}，共有多少个数据（$n$ 为频数）？`, a: total(counts), note: '各频数之和' };
    }, 45),
    quiz('histogram-density', '频率分布直方图', NUMBER, 'number', (d) => {
      const [width, height, n] = [d.pick([2, 5, 10]), d.int(1, 5), d.int(1, 10) * 100];
      const share = decimal((width * height) / 100);
      return { q: `频率分布直方图中一组的组距为 ${width}，纵坐标（频率除以组距）为 ${height / 100}，样本容量为 ${n}，这一组有多少个数据？`, a: decimal(share * n), note: '频率等于长方形的面积' };
    }, 40),
  ]),
  group('sampling', '总体与样本', [
    quiz('stratified-sample', '分层抽样', NUMBER, 'number', (d) => {
      const [a, b, k, unit] = [d.int(2, 12), d.int(2, 12), d.int(1, 5), d.int(5, 20)];
      return { q: `某校有高一学生 ${a * unit} 人、高二学生 ${b * unit} 人，按比例分层抽取 ${(a + b) * k} 人，高一应抽多少人？`, a: a * k, note: '各层的抽样比相同' };
    }, 35),
    quiz('systematic-sample', '系统抽样', NUMBER, 'number', (d) => {
      const [gap, count, first] = [d.int(5, 20), d.int(5, 20), d.int(1, 5)];
      const place = d.int(3, count);
      return { q: `从编号 1 到 ${gap * count} 的产品中用系统抽样抽 ${count} 件，第一件的编号为 ${first}，第 ${place} 件的编号是多少？`, a: first + (place - 1) * gap, note: '间隔为总数除以样本容量' };
    }, 35),
    claims('sampling-bias', '抽样的好坏', [
      ['简单随机抽样中，每个个体被抽到的概率相同', true, '这就是定义'],
      ['只调查自愿回答的人，结果没有偏差', false, '自愿者往往有更强的意见'],
      ['样本越大，抽样方法的偏差越小', false, '大样本只减小随机误差'],
      ['分层抽样适合内部差别小、各层差别大的总体', true, '它减小误差'],
      ['样本平均数总是等于总体平均数', false, '它随样本改变'],
      ['在图书馆门口调查，可以代表全校的阅读时间', false, '来图书馆的人读得更多'],
      ['实验中随机分组，是为了使两组的其他因素相近', true, '它减小混杂因素的影响'],
      ['相关关系一定说明因果关系', false, '可能有共同的原因'],
    ], 25),
  ]),
  group('linear-regression', '相关与回归直线', [
    quiz('regression-prediction', '用回归直线预测', NUMBER, 'number', (d) => {
      const [a, b, x, seen, isResidual] = [d.int(-9, 20), d.other(-5, 5), d.int(1, 12), d.int(-3, 3), d.is()];
      const guess = a + b * x;
      return isResidual ? { q: `回归直线为 $\\hat{y}=${sum([b, 'x'], [a, ''])}$，$x=${x}$ 时实际的 $y=${guess + seen}$，求残差`, a: seen, note: '残差 $y-\\hat{y}$' } : { q: `回归直线为 $\\hat{y}=${sum([b, 'x'], [a, ''])}$，预测 $x=${x}$ 时的 $y$`, a: guess, note: '代入 $x$' };
    }, 20),
    quiz('regression-slope', '回归直线的系数', '输入 $y=a+bx$ 的 a, b。', 'tuple', (d) => {
      const [x, y] = [d.pick([[1, 2, 3], [0, 1, 2], [1, 3, 5], [2, 4, 6], [1, 2, 6]]), Array.from({ length: 3 }, () => d.int(1, 9))];
      const [sx, sy] = [total(x), total(y)];
      const b = fr(3 * total(x.map((value, place) => value * y[place])) - sx * sy, 3 * total(x.map((value) => value * value)) - sx * sx);
      return { q: `${table(x, [['y', y]], 'x')}，求回归直线`, a: tuple(fr(sy, 3).minus(b.times(fr(sx, 3))), b), note: '$b=\\frac{\\sum(x-\\bar{x})(y-\\bar{y})}{\\sum(x-\\bar{x})^2}$，$a=\\bar{y}-b\\bar{x}$' };
    }, 100),
    quiz('slope-from-correlation', '相关系数与斜率', NUMBER, 'number', (d) => {
      const [r, sx, sy] = [d.other(-9, 9), d.int(1, 9), d.int(1, 9)];
      return { q: `相关系数 $r=${r / 10}$，$s_x=${sx}$，$s_y=${sy}$，求 $y$ 对 $x$ 的回归直线的斜率`, a: fr(r * sy, 10 * sx), note: '$b=r\\frac{s_y}{s_x}$' };
    }, 30),
    claims('correlation-facts', '相关系数的性质', [
      ['相关系数在 $-1$ 与 1 之间', true, '柯西-施瓦茨不等式'],
      ['$r=0$ 说明两个变量没有任何关系', false, '只说明没有线性关系'],
      ['$r=-0.9$ 的线性关系比 $r=0.5$ 更强', true, '看绝对值'],
      ['改变 $x$ 的单位，相关系数不变', true, '它没有单位'],
      ['回归直线总是过 $(\\bar{x},\\bar{y})$', true, '$a=\\bar{y}-b\\bar{x}$'],
      ['$r^2$ 是 $y$ 的变化中由直线解释的比例', true, '决定系数'],
      ['交换 $x$ 与 $y$，回归直线不变', false, '相关系数不变，直线改变'],
      ['$r=0.8$ 说明斜率为 0.8', false, '斜率还与标准差有关'],
    ], 20),
  ]),
]);

export const distributions = group('distributions', '随机变量与分布', [
  group('random-values', '离散型随机变量', [
    quiz('missing-probability', '分布列中的未知数', '输入 p。', 'number', (d) => {
      const { parts, all } = shares(d, 4);
      const values = parts.map((part) => `${fr(part, all)}`);
      return { q: `${table([0, 1, 2, 3], [['P', [values[0], values[1], 'p', values[3]]]], 'X')}，求 $p$`, a: fr(parts[2], all), note: '概率之和为 1' };
    }, 30),
    quiz('distribution-function', '累积概率', PROBABILITY, 'number', (d) => {
      const [{ parts, all }, k, isMore] = [shares(d, 4), d.int(0, 2), d.is()];
      const low = total(parts.slice(0, k + 1));
      return { q: `${table([0, 1, 2, 3], [['P', parts.map((part) => fr(part, all))]], 'X')}，求 $P(X${isMore ? '>' : '\\le'}${k})$`, a: fr(isMore ? all - low : low, all), note: '把符合条件的概率相加' };
    }, 30),
    quiz('distribution-of-function', '随机变量的函数', PROBABILITY, 'number', (d) => {
      const { parts, all } = shares(d, 4);
      return { q: `${table([-1, 0, 1, 2], [['P', parts.map((part) => fr(part, all))]], 'X')}，求 $P(X^2=1)$`, a: fr(parts[0] + parts[2], all), note: '$X=1$ 与 $X=-1$ 的概率相加' };
    }, 30),
  ]),
  group('expectation-variance', '期望与方差', [
    quiz('table-variance', '由分布列求方差', NUMBER, 'number', (d) => {
      const { shown, mean, variance } = evenTable(d);
      return { q: `${shown}，求 $D(X)$`, a: variance, note: `① $E(X)=\\sum x_ip_i=${mean}$；② $D(X)=\\sum(x_i-E(X))^2p_i$，也等于 $E(X^2)-(E(X))^2$` };
    }, 90),
    quiz('variance-from-squares', '方差与平方的期望', NUMBER, 'number', (d) => {
      const [m, v, isBack] = [d.int(-6, 6), d.int(1, 12), d.is()];
      if (isBack) return { q: `$E(X)=${m}$，$D(X)=${v}$，求 $E(X^2)$`, a: v + m * m, note: '$D(X)=E(X^2)-(E(X))^2$，所以 $E(X^2)=D(X)+(E(X))^2$' };
      return { q: `$E(X)=${m}$，$E(X^2)=${v + m * m}$，求 $D(X)$`, a: v, note: '$D(X)=E(X^2)-(E(X))^2$' };
    }, 25),
    quiz('table-linear-change', '由分布列求线性变换的期望与方差', NUMBER, 'number', (d) => {
      const [{ shown, mean, variance }, a, b, isMean] = [evenTable(d), d.other(-4, 4, 1), d.other(-9, 9), d.is(0.35)];
      return { q: `${shown}，$Y=${sum([a, 'X'], [b, ''])}$，求 $${isMean ? 'E' : 'D'}(Y)$`, a: isMean ? a * mean + b : variance.times(a * a), note: isMean ? `$E(X)=${mean}$，$E(aX+b)=aE(X)+b$` : `$E(X)=${mean}$，$D(X)=${variance}$，$D(aX+b)=a^2D(X)$` };
    }, 100),
    quiz('table-from-mean', '由期望求未知的概率', '输入 a, b。', 'tuple', (d) => {
      const [parts, values] = [[d.int(1, 5), d.int(1, 5), d.int(1, 5)], d.several(3, -3, 6)];
      const all = total(parts);
      const mean = fr(total(parts.map((part, place) => part * values[place])), all);
      const place = d.int(0, 2);
      const letters = ['a', 'b'];
      const row = parts.map((part, at) => (at === place ? fr(part, all) : letters.shift()!));
      return { q: `${table(values, [['P', row]], 'X')}，$E(X)=${mean}$，求 $a$、$b$`, a: tuple(...parts.filter((_, at) => at !== place).map((part) => fr(part, all))), note: '两个方程：概率之和为 1，以及 $\\sum x_ip_i=E(X)$' };
    }, 90),
    quiz('mean-gain', '平均收益', '输入数值，平均亏损时为负数。', 'number', (d) => {
      if (d.is()) {
        const [k, win, lose] = [d.int(3, 6), d.int(2, 12), d.int(1, 8)];
        return { q: `掷一枚骰子，点数不小于 ${k} 时得 ${win} 元，否则付 ${lose} 元。求每次的平均收益（元）`, a: fr((7 - k) * win - (k - 1) * lose, 6), note: `得 ${win} 的概率为 $${fr(7 - k, 6)}$，得 $-${lose}$ 的概率为 $${fr(k - 1, 6)}$，再求 $\\sum x_ip_i$` };
      }
      const [n, one, many, large, small, price] = [d.pick([50, 100, 200]), d.int(1, 2), d.int(3, 10), d.pick([50, 100, 200]), d.pick([5, 10, 20]), d.int(1, 5)];
      return { q: `${n} 张奖券中有 ${one} 张奖 ${large} 元，${many} 张奖 ${small} 元，其余没有奖。每张券卖 ${price} 元，买一张的平均收益是多少元？`, a: fr(one * large + many * small, n).minus(price), note: `平均奖金为 $\\frac{${one}\\cdot${large}+${many}\\cdot${small}}{${n}}$，再减去票价` };
    }, 60),
  ]),
  group('geometric-poisson', '几何分布与泊松分布', [
    quiz('geometric-probability', '几何分布', NUMBER, 'number', (d) => {
      const [p, n, kind] = [fr(1, d.int(2, 6)), d.int(2, 4), d.int(0, 2)];
      const q = fr(1).minus(p);
      const start = `每次成功的概率为 $${p}$，各次独立，$X$ 是首次成功时的次数，`;
      const up = (times: number) => Array.from({ length: times }).reduce<Fraction>((all) => all.times(q), fr(1));
      if (kind === 0) return { q: `${start}求 $P(X=${n})$`, a: up(n - 1).times(p), note: '$P(X=n)=(1-p)^{n-1}p$' };
      if (kind === 1) return { q: `${start}求 $P(X>${n})$`, a: up(n), note: '前 $n$ 次都失败' };
      return { q: `${start}求 $E(X)$`, a: p.d, note: '$E(X)=\\frac{1}{p}$' };
    }, 35),
    quiz('poisson-probability', '泊松分布', EXACT, 'quantity', (d) => {
      const [m, k, isSome] = [d.int(1, 6), d.int(0, 4), d.is(0.3)];
      const start = `$X$ 服从参数为 ${m} 的泊松分布，`;
      if (isSome) return { q: `${start}求 $P(X\\ge1)$`, a: `1-e^{-${m}}`, note: '$1-P(X=0)$' };
      return { q: `${start}求 $P(X=${k})$`, a: factorExp(fr(m ** k, factorial(k)), -m), note: '$P(X=k)=\\frac{\\mu^k}{k!}e^{-\\mu}$' };
    }, 45),
    quiz('poisson-parameter', '泊松分布的参数', NUMBER, 'number', (d) => {
      const [rate, t, n, kind] = [d.int(1, 12), d.int(2, 8), d.int(1, 20) * 100, d.int(0, 2)];
      if (kind === 0) return { q: `每小时平均有 ${rate} 个电话，${t} 小时内的电话数服从泊松分布，求参数`, a: rate * t, note: '参数是平均数' };
      if (kind === 1) return { q: `$X$ 服从参数为 ${rate} 的泊松分布，求方差`, a: rate, note: '平均值与方差都等于参数' };
      return { q: `${n} 件产品，每件不合格的概率为 0.01，不合格的件数近似服从泊松分布，求参数`, a: n / 100, note: '$\\mu=np$' };
    }, 20),
  ]),
  group('normal-distribution', '正态分布', [
    quiz('z-score', '标准化', NUMBER, 'number', (d) => {
      const [m, s, x, isBack] = [d.int(5, 20) * 5, d.int(1, 10) * 2, d.other(-25, 25), d.is()];
      return isBack ? { q: `$X\\sim N(${m},${s}^2)$，标准分数为 ${x / 10}，求 $X$`, a: decimal(m + (x * s) / 10), note: '$x=\\mu+z\\sigma$' } : { q: `$X\\sim N(${m},${s}^2)$，求 $X=${m + x}$ 的标准分数`, a: fr(x, s), note: '$z=\\frac{x-\\mu}{\\sigma}$' };
    }, 25),
    quiz('three-sigma', '三倍标准差的规则', '输入百分数或小数，用 68%、95%、99.7%。', 'number', (d) => {
      const [m, s] = [d.int(5, 20) * 5, d.int(1, 10)];
      const [low, high, a] = d.pick<[number, number, number]>([[-1, 1, 0.68], [-2, 2, 0.95], [-3, 3, 0.997], [0, 1, 0.34], [0, 2, 0.475], [-1, 2, 0.815], [1, 2, 0.135]]);
      return { q: `$X\\sim N(${m},${s}^2)$，求 $P(${m + low * s}<X<${m + high * s})$`, a, note: '$\\mu\\pm\\sigma$ 内约 68%，$\\mu\\pm2\\sigma$ 内约 95%，$\\mu\\pm3\\sigma$ 内约 99.7%' };
    }, 40),
    quiz('normal-symmetry', '对称性', PROBABILITY, 'number', (d) => {
      const [m, k, p, kind] = [d.int(0, 10), d.int(1, 5), d.int(5, 45), d.int(0, 2)];
      const start = `$X\\sim N(${m},\\sigma^2)$，$P(X>${m + k})=${p / 100}$，求 `;
      if (kind === 0) return { q: `${start}$P(X<${m - k})$`, a: p / 100, note: '关于 $\\mu$ 对称' };
      if (kind === 1) return { q: `${start}$P(${m - k}<X<${m + k})$`, a: decimal(1 - p / 50), note: '减去两边' };
      return { q: `${start}$P(${m}<X<${m + k})$`, a: decimal(0.5 - p / 100), note: '一半减去右边的部分' };
    }, 30),
  ]),
  group('continuous-variables', '连续型随机变量', [
    quiz('density-constant', '密度函数的常数', '输入 c。', 'number', (d) => {
      const [n, b] = [d.int(1, 4), d.int(1, 3)];
      return { q: `$0<x<${b}$ 时密度为 $f(x)=c${n === 1 ? 'x' : power('x', n)}$，其余为 0，求 $c$`, a: fr(n + 1, b ** (n + 1)), note: '$\\int f\\,\\mathrm{d}x=1$' };
    }, 35),
    quiz('density-probability', '用密度求概率', PROBABILITY, 'number', (d) => {
      const [n, [low, high], b] = [d.int(1, 3), d.several(2, 0, 4), 4];
      return { q: `$0<x<${b}$ 时密度为 $f(x)=${term(fr(n + 1, b ** (n + 1)), power('x', n))}$，求 $P(${low}<X<${high})$`, a: fr(high ** (n + 1) - low ** (n + 1), b ** (n + 1)), note: '$\\int_a^bf\\,\\mathrm{d}x$' };
    }, 45),
    quiz('density-mean', '平均值与方差', NUMBER, 'number', (d) => {
      const [n, b, kind] = [d.int(1, 4), d.int(1, 6), d.int(0, 2)];
      if (kind === 0) return { q: `$X$ 在 $[${n},${n + b}]$ 上均匀分布，求方差`, a: fr(b * b, 12), note: '$\\frac{(b-a)^2}{12}$' };
      if (kind === 1) return { q: `$X$ 在 $[${n},${n + b}]$ 上均匀分布，求平均值`, a: fr(2 * n + b, 2), note: '$\\frac{a+b}{2}$' };
      return { q: `$0<x<1$ 时密度为 $f(x)=${term(n + 1, power('x', n))}$，求 $E(X)$`, a: fr(n + 1, n + 2), note: '$\\int xf(x)\\,\\mathrm{d}x$' };
    }, 40),
    quiz('density-from-distribution', '分布函数与密度', IN_X, 'value', (d) => {
      const [n, k] = [d.int(2, 6), d.int(1, 6)];
      return d.is() ? { q: `$0<x<1$ 时分布函数为 $F(x)=${power('x', n)}$，求这里的密度 $f(x)$`, a: term(n, power('x', n - 1)), note: '$f=F\'$' } : { q: `$x>0$ 时分布函数为 $F(x)=1-${exp(-k)}$，求这里的密度 $f(x)$`, a: term(k, exp(-k)), note: '$f=F\'$' };
    }, 30),
  ]),
  group('transformed-variables', '随机变量的函数', [
    quiz('density-of-function', '函数的密度', '输入 y 的表达式。', 'value', (d) => {
      const [n, a, kind] = [d.int(2, 4), d.int(2, 5), d.int(0, 2)];
      if (kind === 0) return { q: `$X$ 在 $(0,1)$ 上均匀分布，$Y=X^{${n}}$，求 $0<y<1$ 时 $Y$ 的密度`, a: `${fr(1, n)}y^{${fr(1 - n, n)}}`, note: '$F_Y(y)=P(X\\le y^{1/n})=y^{1/n}$，再求导' };
      if (kind === 1) return { q: `$X$ 在 $(0,1)$ 上均匀分布，$Y=-\\frac{1}{${a}}\\ln X$，求 $y>0$ 时 $Y$ 的密度`, a: `${a}e^{-${a}y}`, note: '$P(Y>y)=P(X<e^{-ay})=e^{-ay}$' };
      return { q: `$X$ 在 $(0,1)$ 上均匀分布，$Y=e^{${a}X}$，求 $1<y<e^{${a}}$ 时 $Y$ 的密度`, a: `\\frac{1}{${a}y}`, note: '$F_Y(y)=\\frac{\\ln y}{a}$' };
    }, 60),
    quiz('linear-change', '线性变换', NUMBER, 'number', (d) => {
      const [m, v, a, b, isMean] = [d.int(-5, 9), d.int(1, 9), d.other(-4, 4), d.other(-9, 9), d.is()];
      return { q: `$E(X)=${m}$，$D(X)=${v}$，$Y=${sum([a, 'X'], [b, ''])}$，求 $${isMean ? 'E' : 'D'}(Y)$`, a: isMean ? a * m + b : a * a * v, note: '$E(aX+b)=aE(X)+b$，$D(aX+b)=a^2D(X)$' };
    }, 20),
    quiz('mean-of-function', '函数的平均值', NUMBER, 'number', (d) => {
      const [n, b] = [d.int(1, 5), d.int(1, 3)];
      return { q: `$X$ 在 $(0,${b})$ 上均匀分布，求 $E(X^{${n + 1}})$`, a: fr(b ** (n + 1), n + 2), note: '$E(g(X))=\\int g(x)f(x)\\,\\mathrm{d}x$' };
    }, 30),
  ]),
  group('exponential-distribution', '指数分布与泊松过程', [
    quiz('exponential-tail', '指数分布的概率', EXACT, 'quantity', (d) => {
      const [m, t, isMore] = [d.int(2, 10), d.int(1, 12), d.is()];
      return { q: `等待时间服从平均值为 ${m} 分钟的指数分布，求等待${isMore ? '超过' : '不超过'} ${t} 分钟的概率`, a: isMore ? `e^{${fr(-t, m)}}` : `1-e^{${fr(-t, m)}}`, note: '$P(T>t)=e^{-\\lambda t}$，$\\lambda$ 是平均值的倒数' };
    }, 40),
    quiz('exponential-memory', '无记忆性', EXACT, 'quantity', (d) => {
      const [a, s, t] = [d.int(1, 5), d.int(1, 9), d.int(1, 5)];
      return { q: `$T$ 服从参数 $\\lambda=${a / 10}$ 的指数分布，求 $P(T>${s + t}\\mid T>${s})$`, a: `e^{${fr(-a * t, 10)}}`, note: '无记忆性：等于 $P(T>t)$' };
    }, 30),
    quiz('process-facts', '泊松过程', NUMBER, 'number', (d) => {
      const [a, b, n, kind] = [d.int(1, 9), d.int(1, 9), d.int(2, 6), d.int(0, 2)];
      if (kind === 0) return { q: `两个独立的泊松过程的速率为 ${a} 与 ${b}，合并后的速率是多少？`, a: a + b, note: '速率相加' };
      if (kind === 1) return { q: `独立的泊松过程的速率为 ${a} 与 ${b}，下一个事件来自第一个过程的概率是多少？`, a: fr(a, a + b), note: '$\\frac{\\lambda_1}{\\lambda_1+\\lambda_2}$' };
      return { q: `泊松过程的速率为每小时 ${a}，到第 ${n} 个事件平均要等几小时？`, a: fr(n, a), note: '每个间隔平均为 $\\frac{1}{\\lambda}$' };
    }, 30),
  ]),
  group('gamma-beta', '伽马分布与贝塔分布', [
    quiz('beta-mean', '贝塔分布', NUMBER, 'number', (d) => {
      const [a, b, kind] = [d.int(1, 9), d.int(1, 9), d.int(0, 1)];
      const size = a + b;
      return kind ? { q: `$X$ 服从贝塔分布 $(\\alpha,\\beta)=(${a},${b})$，求方差`, a: fr(a * b, size * size * (size + 1)), note: '$\\frac{\\alpha\\beta}{(\\alpha+\\beta)^2(\\alpha+\\beta+1)}$' } : { q: `$X$ 服从贝塔分布 $(\\alpha,\\beta)=(${a},${b})$，求平均值`, a: fr(a, size), note: '$\\frac{\\alpha}{\\alpha+\\beta}$' };
    }, 25),
    quiz('beta-constant', '贝塔积分', NUMBER, 'number', (d) => {
      const [m, n] = [d.int(1, 5), d.int(1, 4)];
      return { q: `求 $\\int_0^1${power('x', m)}(1-x)${n === 1 ? '' : `^{${n}}`}\\,\\mathrm{d}x$`, a: fr(factorial(m) * factorial(n), factorial(m + n + 1)), note: '$\\frac{m!\\,n!}{(m+n+1)!}$' };
    }, 40),
    quiz('gamma-moments', '伽马分布', NUMBER, 'number', (d) => {
      const [n, rate, isMean] = [d.int(1, 9), d.int(1, 6), d.is()];
      return { q: `$X$ 是 ${n} 个独立的、参数 $\\lambda=${rate}$ 的指数分布之和，求 $X$ 的${isMean ? '平均值' : '方差'}`, a: isMean ? fr(n, rate) : fr(n, rate * rate), note: '伽马分布：平均值 $\\frac{n}{\\lambda}$，方差 $\\frac{n}{\\lambda^2}$' };
    }, 25),
  ]),
  group('normal-density', '正态密度与积分', [
    quiz('normal-peak', '密度的最大值', VALUE, 'value', (d) => {
      const s = d.int(1, 9);
      return d.is() ? { q: `求 $N(${d.int(-5, 5)},${s * s})$ 的密度的最大值`, a: `\\frac{1}{${s === 1 ? '' : s}\\sqrt{2\\pi}}`, note: '$f(x)=\\frac{1}{\\sigma\\sqrt{2\\pi}}e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}$' } : { q: `密度与 $e^{-\\frac{x^2}{${2 * s}}}$ 成正比，求方差`, a: s, note: '指数为 $-\\frac{x^2}{2\\sigma^2}$' };
    }, 35),
    quiz('complete-the-normal', '由指数认出正态分布', '输入平均值与方差。', 'tuple', (d) => {
      const [m, v] = [d.int(-6, 6), d.int(1, 6)];
      // The exponent -(x-m)^2/(2v) without its constant.
      return { q: `密度与 $e^{${sum([fr(-1, 2 * v), 'x^2'], [fr(m, v), 'x'])}}$ 成正比，求平均值与方差`, a: tuple(m, v), note: '配方成 $-\\frac{(x-\\mu)^2}{2\\sigma^2}$' };
    }, 50),
    quiz('normal-moments', '标准正态分布的矩', NUMBER, 'number', (d) => {
      const [n, s] = [d.int(1, 6), d.int(1, 3)];
      const odd = [0, 1, 0, 3, 0, 15][n - 1];
      return { q: `$X\\sim N(0,${s * s})$，求 $E(${power('X', n)})$`, a: odd * s ** n, note: '奇数次为 0；$E(Z^2)=1$，$E(Z^4)=3$，$E(Z^6)=15$' };
    }, 30),
  ]),
]);

export const jointStatistics = group('joint-and-limits', '多个随机变量与极限定理', [
  group('joint-distributions', '联合分布与边缘分布', [
    quiz('joint-table', '联合分布表', PROBABILITY, 'number', (d) => {
      const parts = Array.from({ length: 4 }, () => d.int(1, 5));
      const all = total(parts);
      const head = table([0, 1], [['X=0', parts.slice(0, 2).map((part) => fr(part, all))], ['X=1', parts.slice(2).map((part) => fr(part, all))]], 'Y');
      const [text, a] = d.pick<[string, number]>([['P(X=0)', parts[0] + parts[1]], ['P(Y=1)', parts[1] + parts[3]], ['P(X=Y)', parts[0] + parts[3]], ['P(X+Y=1)', parts[1] + parts[2]]]);
      return { q: `${head}，求 $${text}$`, a: fr(a, all), note: '把符合条件的格相加' };
    }, 40),
    quiz('joint-density', '联合密度', PROBABILITY, 'number', (d) => {
      const [m, n, a] = [d.int(0, 2), d.int(0, 2), fr(1, d.int(2, 4))];
      const up = (times: number) => a.d ** times;
      const factor = (m + 1) * (n + 1);
      const rule = `${m ? power('x', m) : ''}${n ? power('y', n) : ''}`;
      return { q: `在 $0<x,y<1$ 内联合密度为 $${rule ? term(factor, rule) : 1}$，求 $P\\left(X<${a},\\;Y<${a}\\right)$`, a: fr(1, up(m + n + 2)), note: '对区域积分；这里 $X$、$Y$ 独立' };
    }, 50),
    quiz('marginal-density', '边缘密度', IN_X, 'value', (d) => {
      const [kind, n] = [d.int(0, 1), d.int(1, 4)];
      if (kind) return { q: `$0<y<x<1$ 时联合密度为 $${term(n + 2, power('x', n))}$，其余为 0，求 $0<x<1$ 时 $X$ 的密度`, a: term(n + 2, power('x', n + 1)), note: '$f_X(x)=\\int_0^xf(x,y)\\,\\mathrm{d}y$' };
      return { q: `$0<x,y<1$ 时联合密度为 $${sum([1, power('x', n)], [fr(2 * n, n + 1), 'y'])}$，求 $0<x<1$ 时 $X$ 的密度`, a: `${power('x', n)}+${fr(n, n + 1)}`, note: '$f_X(x)=\\int_0^1f(x,y)\\,\\mathrm{d}y$' };
    }, 50),
  ]),
  group('probability-inequalities', '概率不等式', [
    quiz('markov-chebyshev', '马尔可夫与切比雪夫', '输入不等式给出的上界。', 'number', (d) => {
      const [m, k, s, isMarkov] = [d.int(1, 9), d.int(2, 9), d.int(1, 5), d.is()];
      return isMarkov ? { q: `$X\\ge0$，$E(X)=${m}$，用马尔可夫不等式估计 $P(X\\ge${m * k})$`, a: fr(1, k), note: '$P(X\\ge a)\\le\\frac{E(X)}{a}$' } : { q: `$E(X)=${m}$，$D(X)=${s * s}$，用切比雪夫不等式估计 $P(|X-${m}|\\ge${s * k})$`, a: fr(1, k * k), note: '$P(|X-\\mu|\\ge a)\\le\\frac{\\sigma^2}{a^2}$' };
    }, 30),
    claims('jensen-facts', '詹森不等式', [
      ['$E(X^2)\\ge(E(X))^2$', true, '$x^2$ 是下凸函数，差就是方差'],
      ['$E(e^X)\\le e^{E(X)}$', false, '$e^x$ 是下凸函数，方向相反'],
      ['$X>0$ 时，$E(\\ln X)\\le\\ln E(X)$', true, '$\\ln x$ 是上凸函数'],
      ['$X>0$ 时，$E\\left(\\frac{1}{X}\\right)=\\frac{1}{E(X)}$ 总成立', false, '左边不小于右边'],
      ['对线性函数，詹森不等式取等号', true, '$E(aX+b)=aE(X)+b$'],
      ['切比雪夫不等式要求正态分布', false, '只要求方差存在'],
      ['马尔可夫不等式要求 $X\\ge0$', true, '否则可以不成立'],
      ['$E|X|\\ge|E(X)|$', true, '$|x|$ 是下凸函数'],
    ], 25),
  ]),
  group('sums-of-variables', '独立随机变量之和', [
    quiz('sum-of-two', '和的概率', PROBABILITY, 'number', (d) => {
      const [m, n, isUniform] = [d.int(3, 8), d.int(3, 8), d.is()];
      if (isUniform) {
        const t = fr(d.int(1, 3), 4);
        return d.is() ? { q: `$X$、$Y$ 独立，都在 $(0,1)$ 上均匀分布，求 $P\\left(X+Y<${t}\\right)$`, a: t.times(t).over(2), note: '单位正方形中三角形的面积' } : { q: `$X$、$Y$ 独立，都在 $(0,1)$ 上均匀分布，求 $P\\left(X+Y>${t.plus(1)}\\right)$`, a: fr(1).minus(t).times(fr(1).minus(t)).over(2), note: '单位正方形中三角形的面积' };
      }
      const s = d.int(2, m + n);
      const count = Array.from({ length: m }, (_, place) => s - place - 1).filter((other) => other >= 1 && other <= n).length;
      return { q: `$X$ 在 1 到 ${m} 中、$Y$ 在 1 到 ${n} 中等可能地取整数，两者独立，求 $P(X+Y=${s})$`, a: fr(count, m * n), note: '$P(X+Y=s)=\\sum P(X=k)P(Y=s-k)$' };
    }, 50),
    quiz('normal-sum', '正态变量之和', '输入平均值与方差。', 'tuple', (d) => {
      const [m, n, v, w, isMinus] = [d.int(-5, 9), d.int(-5, 9), d.int(1, 9), d.int(1, 9), d.is()];
      return { q: `$X\\sim N(${m},${v})$，$Y\\sim N(${n},${w})$，两者独立，求 $X${isMinus ? '-' : '+'}Y$ 的平均值与方差`, a: tuple(isMinus ? m - n : m + n, v + w), note: '方差总是相加，相减时也一样' };
    }, 25),
    quiz('poisson-sum', '同类分布之和', NUMBER, 'number', (d) => {
      const [a, b, p] = [d.int(1, 12), d.int(1, 12), d.int(1, 9)];
      return d.is() ? { q: `$X$、$Y$ 独立，服从参数为 ${a} 与 ${b} 的泊松分布，$X+Y$ 服从参数为多少的泊松分布？`, a: a + b, note: '参数相加' } : { q: `$X\\sim B(${a},${p / 10})$，$Y\\sim B(${b},${p / 10})$，两者独立，$X+Y\\sim B(n,${p / 10})$，求 $n$`, a: a + b, note: '$p$ 相同时，次数相加' };
    }, 20),
  ]),
  group('covariance', '协方差与相关系数', [
    quiz('covariance-value', '求协方差', NUMBER, 'number', (d) => {
      const [x, y, c, kind] = [d.int(-5, 5), d.int(-5, 5), d.other(-9, 9), d.int(0, 1)];
      const [s, t, r] = [d.int(1, 6), d.int(1, 6), d.other(-9, 9)];
      return kind ? { q: `$E(X)=${x}$，$E(Y)=${y}$，$E(XY)=${x * y + c}$，求协方差`, a: c, note: '$E(XY)-E(X)E(Y)$' } : { q: `$\\sigma_X=${s}$，$\\sigma_Y=${t}$，协方差为 ${decimal((r * s * t) / 10)}，求相关系数`, a: r / 10, note: '协方差除以 $\\sigma_X\\sigma_Y$' };
    }, 25),
    quiz('variance-of-sum', '和的方差', NUMBER, 'number', (d) => {
      const [v, w, a, b] = [d.int(4, 12), d.int(4, 12), d.int(1, 3), d.other(-3, 3)];
      const c = d.int(-3, 3);
      return { q: `$D(X)=${v}$，$D(Y)=${w}$，协方差为 ${c}，求 $D(${sum([a, 'X'], [b, 'Y'])})$`, a: a * a * v + b * b * w + 2 * a * b * c, note: '$a^2D(X)+b^2D(Y)+2ab\\,C$，$C$ 为协方差' };
    }, 35),
    claims('covariance-facts', '协方差的性质', [
      ['独立的随机变量的协方差为 0', true, '$E(XY)=E(X)E(Y)$'],
      ['协方差为 0，则两者独立', false, '$X$ 关于 0 对称时，$X$ 与 $X^2$ 是反例'],
      ['$X$ 与自己的协方差是方差', true, '$E(X^2)-(E(X))^2$'],
      ['$X$ 与 $-X$ 的相关系数为 1', false, '为 $-1$'],
      ['加上常数不改变协方差', true, '减去平均值后消去'],
      ['$D(X+Y)=D(X)+D(Y)$ 总成立', false, '要求协方差为 0'],
      ['相关系数的绝对值不大于 1', true, '柯西-施瓦茨不等式'],
      ['联合正态分布中，不相关就是独立', true, '它的特殊性质'],
    ], 20),
  ]),
  group('conditional-expectation', '条件分布与条件期望', [
    quiz('total-expectation', '全期望公式', NUMBER, 'number', (d) => {
      const [p, a, b] = [d.int(1, 9), d.int(-9, 20), d.int(-9, 20)];
      return { q: `事件 $A$ 的概率为 ${p / 10}，$A$ 发生时 $E(X)=${a}$，不发生时 $E(X)=${b}$，求 $E(X)$`, a: decimal((p * a + (10 - p) * b) / 10), note: '$E(X)=E(E(X\\mid Y))$' };
    }, 30),
    quiz('total-variance', '全方差公式', NUMBER, 'number', (d) => {
      const [v, w, a, gap] = [d.int(1, 12), d.int(1, 12), d.int(0, 9), d.int(1, 6)];
      return { q: `掷一枚硬币：正面时 $X$ 的平均值为 ${a}、方差为 ${v}，反面时平均值为 ${a + 2 * gap}、方差为 ${w}，求 $D(X)$`, a: fr(v + w, 2).plus(gap * gap), note: '$D(X)=E(D(X\\mid Y))+D(E(X\\mid Y))$' };
    }, 50),
    quiz('random-sum', '随机个数之和', NUMBER, 'number', (d) => {
      const [n, m, isSides] = [d.int(2, 20), d.int(2, 20), d.is()];
      return isSides ? { q: `掷一枚有 ${2 * n} 面（1 到 ${2 * n}）的骰子得 $N$，再掷 $N$ 枚硬币，求正面个数的平均值`, a: fr(2 * n + 1, 4), note: '$E\\left(\\frac{N}{2}\\right)$' } : { q: `平均每天有 ${n} 位顾客，每位平均花 ${m} 元，人数与金额独立，求每天的平均收入`, a: n * m, note: '$E(S)=E(N)E(X)$' };
    }, 30),
    quiz('conditional-uniform', '条件密度', NUMBER, 'number', (d) => {
      const x = fr(d.int(1, 9), 10);
      return d.is() ? { q: `$0<y<x<1$ 时联合密度为 2，求 $E\\left(Y\\mid X=${x}\\right)$`, a: x.over(2), note: '给定 $X=x$ 时，$Y$ 在 $(0,x)$ 上均匀分布' } : { q: `$0<y<x<1$ 时联合密度为 2，求 $E\\left(X\\mid Y=${x}\\right)$`, a: x.plus(1).over(2), note: '给定 $Y=y$ 时，$X$ 在 $(y,1)$ 上均匀分布' };
    }, 45),
  ]),
  group('joint-transformations', '联合密度的变量替换', [
    quiz('density-after-map', '线性变换后的密度', NUMBER, 'number', (d) => {
      for (;;) {
        const [a, b, c, e] = [d.int(-3, 3), d.other(-3, 3), d.other(-3, 3), d.int(-3, 3)];
        const size = Math.abs(a * e - b * c);
        if (size > 1) return { q: `$(X,Y)$ 在单位正方形上均匀分布，$U=${sum([a, 'X'], [b, 'Y'])}$，$V=${sum([c, 'X'], [e, 'Y'])}$，求 $(U,V)$ 的密度在它的区域内的值`, a: fr(1, size), note: '除以 $\\left|\\frac{\\partial(u,v)}{\\partial(x,y)}\\right|$' };
      }
    }, 45),
    quiz('polar-density', '极坐标下的分布', '输入 r 的表达式。', 'value', (d) => {
      const [a, isNormal] = [d.int(1, 6), d.is()];
      return isNormal ? { q: `$X$、$Y$ 独立，都服从 $N(0,${a})$，求 $R=\\sqrt{X^2+Y^2}$ 的密度（$r>0$）`, a: `\\frac{r}{${a}}e^{-\\frac{r^2}{${2 * a}}}`, note: '雅可比行列式为 $r$，再对 $\\theta$ 积分' } : { q: `$(X,Y)$ 在半径为 ${a} 的圆内均匀分布，求到圆心的距离 $R$ 的密度（$0<r<${a}$）`, a: `${a === 1 ? 2 : fr(2, a * a)}r`, note: '$P(R\\le r)=\\frac{r^2}{a^2}$' };
    }, 50),
    claims('joint-map-facts', '替换的规则', [
      ['新的密度要乘以 $\\left|\\frac{\\partial(x,y)}{\\partial(u,v)}\\right|$', true, '面积改变的倍数'],
      ['雅可比行列式可以取负值放进密度', false, '要取绝对值'],
      ['两个独立的标准正态变量旋转后仍独立', true, '密度只与 $x^2+y^2$ 有关'],
      ['$X$、$Y$ 独立时，$X+Y$ 与 $X-Y$ 总是独立', false, '方差相同的正态变量才是这样'],
      ['两个独立的标准正态变量之比服从柯西分布', true, '密度为 $\\frac{1}{\\pi(1+x^2)}$'],
      ['柯西分布的平均值为 0', false, '平均值不存在'],
      ['新的变量的区域也要重新求出', true, '积分的范围改变'],
    ], 30),
  ]),
  group('law-large-numbers', '大数定律', [
    quiz('mean-variance-sample', '样本平均值的方差', NUMBER, 'number', (d) => {
      const [v, n] = [d.int(1, 12) * 3, d.int(2, 50)];
      return d.is() ? { q: `总体方差为 ${v}，求 ${n} 个独立观测的平均值的方差`, a: fr(v, n), note: '$\\frac{\\sigma^2}{n}$' } : { q: `总体标准差为 ${v}，要使样本平均值的标准差为 1，要多少个独立观测？`, a: v * v, note: '$\\frac{\\sigma}{\\sqrt{n}}=1$' };
    }, 25),
    quiz('chebyshev-sample', '用切比雪夫估计样本量', '输入最小的 n。', 'number', (d) => {
      const [v, [a, text], p] = [d.int(1, 9), d.pick<[number, string]>([[1, '1'], [2, '0.5'], [10, '0.1']]), d.pick([5, 10, 20])];
      // The bound v/(n a^2) must not be larger than 1/p.
      return { q: `总体方差为 ${v}，由切比雪夫不等式，$n$ 至少为多少时 $P(|\\bar{X}-\\mu|\\ge${text})\\le${1 / p}$？`, a: v * a * a * p, note: '$\\frac{\\sigma^2}{na^2}\\le p$' };
    }, 45),
    claims('large-number-facts', '大数定律的意义', [
      ['样本平均值在概率意义下收敛到总体平均值', true, '弱大数定律'],
      ['连续出现 5 次正面后，反面的概率变大', false, '各次独立，赌徒的错误'],
      ['试验次数增加时，频率趋于概率', true, '大数定律'],
      ['试验次数增加时，正面次数与 $\\frac{n}{2}$ 之差趋于 0', false, '差的大小约为 $\\sqrt{n}$，只有比值趋于 0'],
      ['大数定律要求总体是正态分布', false, '只要平均值存在'],
      ['柯西分布的样本平均值收敛', false, '它的平均值不存在'],
      ['蒙特卡罗方法以大数定律为依据', true, '用平均值估计期望'],
    ], 20),
  ]),
  group('markov-chains', '马尔可夫链', [
    quiz('chain-two-steps', '走两步', '输入两步后的概率。', 'number', (d) => {
      const [p, q, isStay] = [d.int(1, 9), d.int(1, 9), d.is()];
      const rows = [[(10 - p) / 10, p / 10], [q / 10, (10 - q) / 10]];
      return { q: `转移矩阵为 $${matrix(rows)}$（行为现在，列为下一步），从状态 1 出发，求两步后在状态 ${isStay ? 1 : 2} 的概率`, a: decimal(multiply(rows, rows)[0][isStay ? 0 : 1]), note: '$P^2$ 的第一行' };
    }, 45),
    quiz('chain-steady', '平稳分布', '输入两个状态的概率。', 'tuple', (d) => {
      const [p, q] = [d.int(1, 9), d.int(1, 9)];
      return { q: `转移矩阵为 $${matrix([[(10 - p) / 10, p / 10], [q / 10, (10 - q) / 10]])}$（行为现在，列为下一步），求平稳分布`, a: tuple(fr(q, p + q), fr(p, p + q)), note: '$\\pi P=\\pi$，即两个方向的流量相等' };
    }, 45),
    quiz('gambler-ruin', '赌徒破产', NUMBER, 'number', (d) => {
      const [k, n] = d.several(2, 1, 15);
      const isTime = d.is(0.4);
      return isTime ? { q: `每步等可能地加 1 或减 1，从 ${k} 出发，到 0 或 ${n} 停止，平均要走几步？`, a: k * (n - k), note: '$k(N-k)$' } : { q: `每步等可能地加 1 或减 1，从 ${k} 出发，到 0 或 ${n} 停止，求到达 ${n} 的概率`, a: fr(k, n), note: '概率是起点的一次函数' };
    }, 40),
    claims('chain-facts', '马尔可夫链的性质', [
      ['下一步只与现在的状态有关', true, '马尔可夫性'],
      ['不可约且非周期的有限链趋于唯一的平稳分布', true, '与起点无关'],
      ['转移矩阵每一行的和为 1（行为现在）', true, '总要到某个状态'],
      ['状态的平均返回时间是平稳概率的倒数', true, '$\\frac{1}{\\pi_i}$'],
      ['吸收状态可以离开', false, '它以概率 1 留在原处'],
      ['有两个吸收状态的链有唯一的平稳分布', false, '每个吸收状态各给出一个'],
      ['在两个状态之间来回交替的链，分布收敛', false, '它的周期为 2'],
    ], 25),
  ]),
  group('multivariate-normal', '多元正态分布', [
    quiz('normal-combination', '线性组合的方差', NUMBER, 'number', (d) => {
      const [v, w, c, a, b] = [d.int(3, 9), d.int(3, 9), d.int(-2, 2), d.other(-3, 3), d.other(-3, 3)];
      return { q: `$(X,Y)$ 的协方差矩阵为 $${matrix([[v, c], [c, w]])}$，求 $${sum([a, 'X'], [b, 'Y'])}$ 的方差`, a: a * a * v + 2 * a * b * c + b * b * w, note: '$a^T\\Sigma a$' };
    }, 40),
    quiz('conditional-normal', '条件正态分布', '输入条件平均值与条件方差。', 'tuple', (d) => {
      const [m, n, v, c, k] = [d.int(-3, 5), d.int(-3, 5), d.int(1, 5), d.other(-3, 3), d.other(-4, 4)];
      const w = c * c + d.int(1, 6);
      return { q: `$(X,Y)$ 服从正态分布，$E(X)=${m}$，$E(Y)=${n}$，协方差矩阵为 $${matrix([[v, c], [c, w]])}$，求给定 $X=${m + k}$ 时 $Y$ 的平均值与方差`, a: tuple(fr(c * k, v).plus(n), fr(w).minus(fr(c * c, v))), note: '$\\mu_Y+\\frac{C}{\\sigma_X^2}(x-\\mu_X)$，$\\sigma_Y^2-\\frac{C^2}{\\sigma_X^2}$' };
    }, 75),
    quiz('mapped-covariance', '线性变换后的协方差矩阵', ROWS, 'tuple', (d) => {
      const [a, b] = [d.other(-3, 3), d.other(-3, 3)];
      return { q: `$Z_1$、$Z_2$ 独立，都服从标准正态分布，$X=Z_1$，$Y=${sum([a, 'Z_1'], [b, 'Z_2'])}$，求 $(X,Y)$ 的协方差矩阵`, a: entries([[1, a], [a, a * a + b * b]]), note: '$\\Sigma=AA^T$' };
    }, 45),
    claims('multinormal-facts', '多元正态分布的性质', [
      ['联合正态分布的每个线性组合都服从正态分布', true, '这可以作为定义'],
      ['$X$、$Y$ 各自服从正态分布，则 $(X,Y)$ 一定服从联合正态分布', false, '例如 $Y=\\pm X$，符号随机'],
      ['密度的等高线是椭圆', true, '指数是二次型'],
      ['椭圆的轴沿协方差矩阵的特征向量', true, '主成分的方向'],
      ['给定 $X$ 后，$Y$ 的条件方差与 $x$ 的值有关', false, '它是常数'],
      ['协方差矩阵总是半正定的', true, '方差不为负'],
      ['协方差矩阵为对角矩阵时，各分量独立', true, '密度分成乘积'],
    ], 30),
  ]),
  group('moment-generating', '矩母函数', [
    quiz('generating-function', '求矩母函数', IN_T, 'value', (d) => {
      const [a, m, v, kind] = [d.int(1, 9), d.int(1, 6), d.int(1, 6), d.int(0, 3)];
      if (kind === 0) return { q: `$X$ 服从参数 $\\lambda=${a}$ 的指数分布，求 $E(e^{tX})$（$t<${a}$）`, a: `\\frac{${a}}{${a}-t}`, note: '$\\int_0^{+\\infty}e^{tx}\\lambda e^{-\\lambda x}\\,\\mathrm{d}x$' };
      if (kind === 1) return { q: `$X\\sim N(${m},${2 * v})$，求 $E(e^{tX})$`, a: `e^{${term(m, 't')}+${term(v, 't^2')}}`, note: '$e^{\\mu t+\\frac{\\sigma^2t^2}{2}}$' };
      if (kind === 2) return { q: `$X$ 服从参数为 ${a} 的泊松分布，求 $E(e^{tX})$`, a: `e^{${a === 1 ? '' : a}(e^t-1)}`, note: '$e^{\\mu(e^t-1)}$' };
      const p = fr(1, a + 1);
      return { q: `$P(X=1)=${p}$，$P(X=0)=${fr(a, a + 1)}$，求 $E(e^{tX})$`, a: `${fr(a, a + 1)}+${p}e^t`, note: '$1-p+pe^t$' };
    }, 45),
    quiz('moments-from-function', '由矩母函数求矩', NUMBER, 'number', (d) => {
      const [m, v, isSecond] = [d.int(-4, 6), d.int(1, 6), d.is()];
      return { q: `$M(t)=e^{${sum([m, 't'], [v, 't^2'])}}$，求 $${isSecond ? 'E(X^2)' : 'E(X)'}$`, a: isSecond ? 2 * v + m * m : m, note: '$E(X)=M\'(0)$，$E(X^2)=M\'\'(0)$' };
    }, 40),
    claims('generating-facts', '矩母函数的性质', [
      ['独立的随机变量之和的矩母函数是乘积', true, '$E(e^{t(X+Y)})=E(e^{tX})E(e^{tY})$'],
      ['$M(0)=1$', true, '$E(1)=1$'],
      ['$M\'\'(0)$ 是方差', false, '它是 $E(X^2)$'],
      ['矩母函数在 0 附近存在时，它决定分布', true, '唯一性'],
      ['$aX+b$ 的矩母函数为 $e^{bt}M(at)$', true, '代入定义'],
      ['每个随机变量都有矩母函数', false, '柯西分布没有'],
      ['$M$ 的泰勒级数中 $t^n$ 的系数为 $E(X^n)$', false, '还要除以 $n!$'],
    ], 25),
  ]),
  group('central-limit', '中心极限定理', [
    quiz('clt-standardize', '和与平均值的标准化', '输入标准分数。', 'number', (d) => {
      const [r, m, s, k, isSum] = [d.int(3, 12), d.int(1, 10), d.int(1, 5), d.other(-15, 15), d.is()];
      const n = r * r;
      if (isSum) return { q: `总体的平均值为 ${m}，标准差为 ${s}，${n} 个独立观测之和为 ${n * m + k}，求它的标准分数`, a: fr(k, r * s), note: '$\\frac{S-n\\mu}{\\sigma\\sqrt{n}}$' };
      return { q: `总体的平均值为 ${m}，标准差为 ${s * r}，${n} 个独立观测的平均值为 ${decimal(m + k / 10)}，求它的标准分数`, a: fr(k, 10 * s), note: '$\\frac{\\bar{X}-\\mu}{\\sigma/\\sqrt{n}}$' };
    }, 40),
    quiz('clt-coins', '掷硬币的标准差', NUMBER, 'number', (d) => {
      const r = d.int(2, 20);
      return d.is() ? { q: `掷 ${4 * r * r} 次硬币，求正面次数的标准差`, a: r, note: '$\\sqrt{np(1-p)}$' } : { q: `掷 ${4 * r * r} 次硬币，正面次数约有 95% 的概率落在平均值两侧多远以内（用 2 倍标准差）？`, a: 2 * r, note: '$2\\sqrt{np(1-p)}$' };
    }, 30),
    claims('clt-facts', '定理的意义', [
      ['样本平均值近似服从正态分布，即使总体不是正态的', true, '$n$ 足够大，方差有限'],
      ['中心极限定理说明总体近似服从正态分布', false, '说的是平均值，不是总体'],
      ['样本容量变为 4 倍，平均值的标准差变为一半', true, '$\\frac{\\sigma}{\\sqrt{n}}$'],
      ['总体越偏斜，需要的 $n$ 越大', true, '收敛得更慢'],
      ['二项分布在 $np$ 与 $n(1-p)$ 都较大时近似为正态分布', true, '它是独立变量之和'],
      ['用正态近似离散分布时，常作 0.5 的修正', true, '连续性修正'],
      ['中心极限定理要求方差为 1', false, '只要求方差有限'],
    ], 25),
  ]),
]);

/** Critical values that the questions give. */
const Z95 = '$z_{0.025}=1.96$';

export const inference = group('inference', '统计推断', [
  group('estimators', '估计量、偏差与均方误差', [
    quiz('estimator-error', '均方误差', NUMBER, 'number', (d) => {
      const [b, v, n, kind] = [d.other(-5, 5), d.int(1, 9), d.int(2, 9), d.int(0, 1)];
      return kind ? { q: `估计量的偏差为 ${b}，方差为 ${v}，求均方误差`, a: v + b * b, note: '均方误差等于方差加上偏差的平方' } : { q: `总体方差为 $\\sigma^2=${v * n}$，用 $\\frac{1}{n}\\sum(X_i-\\bar{X})^2$ 估计，$n=${n}$，求偏差`, a: -v, note: '平均值为 $\\frac{n-1}{n}\\sigma^2$' };
    }, 30),
    quiz('unbiased-variance', '样本方差', '输入 s² 的值（除以 n-1）。', 'number', (d) => {
      const x = Array.from({ length: d.int(3, 4) }, () => d.int(0, 9));
      const n = x.length;
      return { q: `求 ${x.join('、')} 的样本方差 $s^2$`, a: fr(n * total(x.map((value) => value * value)) - total(x) ** 2, n * (n - 1)), note: '$s^2=\\frac{1}{n-1}\\sum(x_i-\\bar{x})^2$' };
    }, 50),
    claims('estimator-facts', '估计量的性质', [
      ['样本平均值是总体平均值的无偏估计', true, '$E(\\bar{X})=\\mu$'],
      ['$s^2$ 除以 $n-1$，是为了无偏', true, '$E(s^2)=\\sigma^2$'],
      ['$s$ 是 $\\sigma$ 的无偏估计', false, '由詹森不等式，$E(s)<\\sigma$'],
      ['无偏估计的均方误差总是最小', false, '有偏的估计有时误差更小'],
      ['相合估计在 $n\\to\\infty$ 时收敛到真值', true, '这就是定义'],
      ['只用第一个观测估计 $\\mu$ 是无偏的', true, '但它不是相合的'],
      ['有偏的估计不可能是相合的', false, '偏差可以趋于 0'],
    ], 25),
  ]),
  group('maximum-likelihood', '最大似然估计', [
    quiz('likelihood-estimate', '求最大似然估计', NUMBER, 'number', (d) => {
      const [x, n, k, kind] = [Array.from({ length: d.int(3, 5) }, () => d.int(1, 9)), d.int(5, 20), d.int(1, 5), d.int(0, 3)];
      const shown = x.join('、');
      if (kind === 0) return { q: `观测值 ${shown} 来自泊松分布，求参数的最大似然估计`, a: fr(total(x), x.length), note: '样本平均值' };
      if (kind === 1) return { q: `观测值 ${shown} 来自指数分布，求 $\\lambda$ 的最大似然估计`, a: fr(x.length, total(x)), note: '$\\hat{\\lambda}=\\frac{1}{\\bar{x}}$' };
      if (kind === 2) return { q: `${n} 次独立试验中成功 ${k} 次，求成功概率的最大似然估计`, a: fr(k, n), note: '$\\hat{p}=\\frac{k}{n}$' };
      return { q: `观测值 ${shown} 来自 $(0,\\theta)$ 上的均匀分布，求 $\\theta$ 的最大似然估计`, a: Math.max(...x), note: '似然函数 $\\theta^{-n}$ 在 $\\theta\\ge\\max x_i$ 上递减' };
    }, 40),
    quiz('likelihood-power', '幂密度的估计', '输入 theta 的估计值。', 'value', (d) => {
      const [n, k] = [d.int(2, 9), d.int(1, 9)];
      return { q: `密度 $f(x)=\\theta x^{\\theta-1}$（$0<x<1$），${n} 个观测的 $\\sum\\ln x_i=-${k}$，求 $\\theta$ 的最大似然估计`, a: fr(n, k), note: '$\\frac{n}{\\theta}+\\sum\\ln x_i=0$' };
    }, 50),
    claims('likelihood-facts', '最大似然的性质', [
      ['似然函数是参数的函数，数据固定', true, '它不是参数的概率密度'],
      ['取对数不改变最大值点', true, '$\\ln$ 递增'],
      ['最大似然估计总是无偏的', false, '例如正态方差的估计除以 $n$'],
      ['$\\hat{\\theta}$ 为估计时，$g(\\theta)$ 的估计为 $g(\\hat{\\theta})$', true, '不变性'],
      ['样本很大时，最大似然估计近似服从正态分布', true, '方差约为信息量的倒数'],
      ['似然函数的最大值点总可以由导数为 0 求出', false, '均匀分布的最大值在边界上'],
      ['正态分布的 $\\mu$ 的最大似然估计是样本平均值', true, '使平方和最小'],
    ], 25),
  ]),
  group('bayesian-inference', '贝叶斯推断与共轭先验', [
    quiz('beta-update', '贝塔先验的更新', '输入后验的两个参数。', 'tuple', (d) => {
      const [a, b, s, f] = [d.int(1, 6), d.int(1, 6), d.int(0, 12), d.int(0, 12)];
      return { q: `成功概率的先验为贝塔分布 $(${a},${b})$，观测到 ${s} 次成功、${f} 次失败，求后验的参数`, a: tuple(a + s, b + f), note: '$(\\alpha+\\text{成功},\\;\\beta+\\text{失败})$' };
    }, 20),
    quiz('posterior-mean', '后验平均值', NUMBER, 'number', (d) => {
      const [a, b, s, f, kind] = [d.int(1, 5), d.int(1, 5), d.int(0, 9), d.int(0, 9), d.int(0, 1)];
      if (kind) return { q: `成功概率的先验为 $(0,1)$ 上的均匀分布，观测到 ${s} 次成功、${f} 次失败，求下一次成功的概率`, a: fr(s + 1, s + f + 2), note: '拉普拉斯公式：$\\frac{s+1}{n+2}$' };
      return { q: `先验为贝塔分布 $(${a},${b})$，观测到 ${s} 次成功、${f} 次失败，求后验平均值`, a: fr(a + s, a + b + s + f), note: '$\\frac{\\alpha+s}{\\alpha+\\beta+n}$' };
    }, 30),
    quiz('normal-update', '正态先验的更新', '输入后验平均值与后验方差。', 'tuple', (d) => {
      const [m, v, x, w] = [d.int(-5, 5), d.int(1, 6), d.int(-9, 9), d.int(1, 6)];
      return { q: `$\\theta$ 的先验为 $N(${m},${v})$，给定 $\\theta$ 时 $X\\sim N(\\theta,${w})$，观测到 $X=${x}$，求后验的平均值与方差`, a: tuple(fr(m * w + x * v, v + w), fr(v * w, v + w)), note: '按方差的倒数加权平均；方差的倒数相加' };
    }, 60),
    claims('bayes-facts', '贝叶斯推断的意义', [
      ['后验与“先验乘以似然”成正比', true, '贝叶斯公式'],
      ['共轭先验使后验属于同一类分布', true, '计算只要更新参数'],
      ['数据很多时，先验的影响变小', true, '似然占主导'],
      ['贝叶斯推断中，参数是随机变量', true, '它的分布表示我们的知识'],
      ['均匀先验时，后验的最大值点与最大似然估计相同', true, '后验与似然成正比'],
      ['后验的方差总是大于先验的方差', false, '平均来说它更小'],
      ['伽马分布是泊松参数的共轭先验', true, '指数与幂的形式相同'],
    ], 25),
  ]),
  group('sampling-distributions', '卡方分布与相关的分布', [
    quiz('freedom-degrees', '自由度', '输入自由度。', 'number', (d) => {
      const [n, m, kind] = [d.int(5, 30), d.int(5, 30), d.int(0, 3)];
      if (kind === 0) return { q: `${n} 个正态观测，$\\frac{\\bar{X}-\\mu}{s/\\sqrt{n}}$ 服从自由度为多少的 $t$ 分布？`, a: n - 1, note: '$n-1$' };
      if (kind === 1) return { q: `${n} 个独立的标准正态变量的平方和服从自由度为多少的卡方分布？`, a: n, note: '每个平方一个自由度' };
      if (kind === 2) return { q: `${n} 个正态观测，$\\frac{(n-1)s^2}{\\sigma^2}$ 服从自由度为多少的卡方分布？`, a: n - 1, note: '估计平均值用去一个自由度' };
      return { q: `两组各有 ${n} 与 ${m} 个观测，方差相等，合并的 $t$ 检验的自由度是多少？`, a: n + m - 2, note: '$n_1+n_2-2$' };
    }, 20),
    quiz('chi-moments', '平均值与方差', NUMBER, 'number', (d) => {
      const [k, isMean] = [d.int(1, 30), d.is()];
      return { q: `求自由度为 ${k} 的卡方分布的${isMean ? '平均值' : '方差'}`, a: isMean ? k : 2 * k, note: '平均值 $k$，方差 $2k$' };
    }, 15),
    claims('chi-t-f-facts', '三种分布的关系', [
      ['自由度增加时，$t$ 分布趋于标准正态分布', true, '$s\\to\\sigma$'],
      ['$t$ 分布的尾部比标准正态分布轻', false, '更重'],
      ['$t^2$ 服从 $F$ 分布 $(1,k)$', true, '分子的自由度为 1'],
      ['卡方分布关于 0 对称', false, '它只取正值，向右偏斜'],
      ['两个独立的卡方变量之和仍为卡方分布', true, '自由度相加'],
      ['正态总体中，$\\bar{X}$ 与 $s^2$ 独立', true, '正态分布的特殊性质'],
      ['$F$ 分布是两个方差之比的分布', true, '各除以自由度'],
    ], 25),
  ]),
  group('confidence-intervals', '置信区间', [
    quiz('mean-interval', '平均值的置信区间', '输入区间的两端。', 'tuple', (d) => {
      const [m, s, r] = [d.int(10, 99), d.int(1, 10), d.pick([5, 10, 20])];
      const gap = decimal((1.96 * s) / r);
      return { q: `$\\sigma=${s}$，${r * r} 个观测的平均值为 ${m}，用 ${Z95} 求 $\\mu$ 的 95% 置信区间`, a: tuple(decimal(m - gap), decimal(m + gap)), note: '$\\bar{x}\\pm1.96\\frac{\\sigma}{\\sqrt{n}}$' };
    }, 50),
    quiz('interval-width', '区间的长度与样本量', NUMBER, 'number', (d) => {
      const [k, w, n] = [d.int(2, 5), d.int(1, 12), d.int(2, 20)];
      return d.is() ? { q: `要使置信区间的长度变为 $\\frac{1}{${k}}$，样本容量要变为几倍？`, a: k * k, note: '长度与 $\\frac{1}{\\sqrt{n}}$ 成正比' } : { q: `${n} 个观测给出长度为 ${w * k} 的置信区间，要使长度为 ${w}，需要多少个观测？`, a: n * k * k, note: '长度与 $\\frac{1}{\\sqrt{n}}$ 成正比' };
    }, 25),
    quiz('poll-margin', '民意调查的误差', DECIMAL, 'quantity', (d) => {
      const r = d.int(2, 10) * 5;
      return { q: `调查 ${r * r} 人，支持率约为 50%，用 ${Z95} 求 95% 置信区间的误差范围（小数）`, a: `\\frac{0.98}{${r}}`, note: '$1.96\\sqrt{\\frac{0.5\\cdot0.5}{n}}$' };
    }, 40),
    claims('interval-facts', '置信区间的意义', [
      ['重复抽样很多次，约 95% 的 95% 置信区间含真值', true, '这就是置信水平'],
      ['算出的区间 $[2,5]$ 含 $\\mu$ 的概率为 95%', false, '区间已定，$\\mu$ 是固定的数'],
      ['99% 的置信区间比 95% 的长', true, '要更有把握'],
      ['样本容量增加时，区间变短', true, '$\\frac{1}{\\sqrt{n}}$'],
      ['95% 的观测值落在平均值的 95% 置信区间内', false, '区间说的是平均值，不是观测值'],
      ['不知道 $\\sigma$ 时，用 $s$ 与 $t$ 分布', true, '小样本时尤其重要'],
      ['95% 置信区间不含 0，等于在 5% 水平上拒绝 $\\mu=0$', true, '区间与双侧检验对应'],
    ], 30),
  ]),
  group('hypothesis-tests', '显著性检验', [
    quiz('test-statistic', '检验统计量', NUMBER, 'number', (d) => {
      const [m, k, s, r] = [d.int(10, 90), d.other(-6, 6), d.int(1, 10), d.int(2, 10)];
      return { q: `$H_0:\\mu=${m}$，${r * r} 个观测的平均值为 ${m + k}，标准差为 ${s}，求检验统计量`, a: fr(k * r, s), note: '$\\frac{\\bar{x}-\\mu_0}{s/\\sqrt{n}}$' };
    }, 30),
    quiz('reject-or-not', '是否拒绝', '输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
      const [z, isTwo] = [d.other(-32, 32), d.is()];
      const isOut = isTwo ? Math.abs(z / 10) > 1.96 : z / 10 > 1.645;
      return { q: `$z=${z / 10}$，显著性水平为 5%，${isTwo ? '双侧检验，临界值为 1.96' : '右侧检验，临界值为 1.645'}，拒绝 $H_0$ 吗？`, a: isOut ? ['是', '拒绝', 'yes', 'y'] : ['否', '不拒绝', 'no', 'n'], note: '统计量落在拒绝域内时拒绝' };
    }, 20),
    claims('p-value-facts', '假设检验的意义', [
      ['$p$ 值是 $H_0$ 为真的概率', false, '它是 $H_0$ 为真时，得到同样或更极端结果的概率'],
      ['$p<0.05$ 时，在 5% 水平上拒绝 $H_0$', true, '这就是规则'],
      ['$p=0.3$ 证明了 $H_0$ 为真', false, '只是没有足够的证据反对它'],
      ['$p$ 值越小，反对 $H_0$ 的证据越强', true, '结果越极端'],
      ['显著的结果一定很重要', false, '样本很大时，很小的差别也会显著'],
      ['双侧检验的 $p$ 值是单侧的两倍（对称时）', true, '两边都算'],
      ['$H_0$ 为真时，$p$ 值在 $(0,1)$ 上均匀分布', true, '连续的统计量'],
      ['做 20 次 5% 的检验，$H_0$ 都为真时，平均有 1 次拒绝', true, '$20\\times0.05=1$'],
    ], 30),
  ]),
  group('bootstrap', '自助法', [
    quiz('bootstrap-count', '重抽样的概率', DECIMAL, 'quantity', (d) => {
      const n = d.int(2, 9);
      return d.is() ? { q: `从 ${n} 个不同的数据中有放回地抽 ${n} 个，求第一个数据没有被抽到的概率`, a: `\\left(${fr(n - 1, n)}\\right)^{${n}}`, note: '$\\left(1-\\frac{1}{n}\\right)^n$，$n$ 很大时约为 $e^{-1}$' } : { q: `从 ${n} 个不同的数据中有放回地抽 ${n} 个，求每个都恰好抽到一次的概率`, a: fr(factorial(n), n ** n), note: '$\\frac{n!}{n^n}$' };
    }, 45),
    claims('bootstrap-facts', '自助法的使用', [
      ['自助样本是从原样本中有放回地抽取的', true, '容量与原样本相同'],
      ['自助样本是从总体中重新抽取的', false, '只用原来的数据'],
      ['自助法可以估计中位数的标准误差', true, '没有简单公式时也能用'],
      ['重抽样的次数越多，估计的偏差就消失', false, '它不能超出原样本的信息'],
      ['百分位区间用自助统计量的 2.5% 与 97.5% 分位数', true, '95% 的区间'],
      ['自助法要求总体是正态分布', false, '这正是它的优点'],
      ['无放回地抽取 $n$ 个，每次的平均值都相同', true, '得到的总是原样本'],
      ['约 37% 的数据不在一个自助样本中', true, '$e^{-1}\\approx0.37$'],
    ], 25),
  ]),
  group('test-power', '两类错误与功效', [
    quiz('error-kind', '错误的类型', '输入 1 第一类错误、2 第二类错误、3 正确。', 'word', (d) => {
      const [isNull, rejects] = [d.is(), d.is()];
      const [text, name] = d.pick([['新药无效', '新药有效'], ['被告无罪', '被告有罪'], ['没有火灾', '有火灾'], ['产品合格', '产品不合格']]);
      const kind = isNull && rejects ? 1 : !isNull && !rejects ? 2 : 3;
      return { q: `$H_0$ 为“${text}”。实际上${isNull ? text : name}，检验的结论是${rejects ? '拒绝' : '不拒绝'} $H_0$，这是哪一种？`, a: [`${kind}`, ['第一类错误', '第二类错误', '正确'][kind - 1]], note: '拒绝真的 $H_0$ 为第一类，不拒绝假的 $H_0$ 为第二类' };
    }, 30),
    quiz('power-value', '功效', NUMBER, 'number', (d) => {
      const [b, n, k] = [d.int(1, 60), d.int(2, 6), d.int(1, 5)];
      return d.is() ? { q: `第二类错误的概率为 ${b / 100}，求功效`, a: decimal(1 - b / 100), note: '$1-\\beta$' } : { q: `掷 ${n} 次硬币，全是正面时拒绝“硬币均匀”。若正面的概率为 $${fr(k, k + 1)}$，求功效`, a: fr(k ** n, (k + 1) ** n), note: '在备择假设下拒绝的概率' };
    }, 30),
    claims('test-power-facts', '功效与样本量', [
      ['显著性水平是第一类错误的概率', true, '$\\alpha$'],
      ['其他不变，减小 $\\alpha$ 会使功效变大', false, '更难拒绝，功效变小'],
      ['样本容量增加时，功效增加', true, '更容易看出差别'],
      ['真实的差别越大，功效越大', true, '更容易拒绝'],
      ['两类错误的概率之和总是 1', false, '它们在不同的假设下计算'],
      ['似然比检验在给定水平下功效最大（简单假设）', true, '奈曼-皮尔逊引理'],
      ['总体方差越大，功效越大', false, '噪声使差别更难看出'],
    ], 25),
  ]),
  group('chi-squared-tests', '卡方检验', [
    quiz('goodness-of-fit', '拟合优度的统计量', '输入卡方统计量。', 'number', (d) => {
      const [expected, a, b] = [d.int(2, 10) * 5, d.int(-5, 5), d.int(-5, 5)];
      const gaps = [a, b, -a - b];
      return { q: `三类的期望频数都是 ${expected}，观测频数为 ${gaps.map((gap) => expected + gap).join('、')}，求卡方统计量`, a: fr(total(gaps.map((gap) => gap * gap)), expected), note: '$\\sum\\frac{(O-E)^2}{E}$' };
    }, 45),
    quiz('chi-freedom', '卡方检验的自由度', '输入自由度。', 'number', (d) => {
      const [r, c, isTable] = [d.int(2, 6), d.int(2, 6), d.is()];
      return isTable ? { q: `${r} 行 ${c} 列的列联表的独立性检验，自由度是多少？`, a: (r - 1) * (c - 1), note: '$(r-1)(c-1)$' } : { q: `${r + c} 个类别的拟合优度检验，没有估计参数，自由度是多少？`, a: r + c - 1, note: '类别数减 1' };
    }, 20),
    quiz('expected-count', '独立时的期望频数', NUMBER, 'number', (d) => {
      const [a, b, c, e] = [d.int(5, 30), d.int(5, 30), d.int(5, 30), d.int(5, 30)];
      return { q: `列联表的第一行为 ${a}、${b}，第二行为 ${c}、${e}，若行与列独立，求左上角的期望频数`, a: fr((a + b) * (a + c), a + b + c + e), note: '行和乘以列和，再除以总数' };
    }, 35),
  ]),
  group('analysis-of-variance', '方差分析', [
    quiz('anova-freedom', '自由度', '输入组间与组内的自由度。', 'tuple', (d) => {
      const [k, n] = [d.int(3, 7), d.int(4, 12)];
      return { q: `${k} 组，每组 ${n} 个观测，求单因素方差分析的组间与组内自由度`, a: tuple(k - 1, k * (n - 1)), note: '$k-1$ 与 $N-k$' };
    }, 25),
    quiz('anova-ratio', '组间与组内之比', NUMBER, 'number', (d) => {
      const [k, n, between, within] = [d.int(3, 5), d.int(4, 8), d.int(2, 30), d.int(10, 60)];
      const freedom = k * (n - 1);
      return { q: `${k} 组，每组 ${n} 个观测，组间平方和为 ${between}，组内平方和为 ${within}，求 $F$`, a: fr(between * freedom, (k - 1) * within), note: '各平方和先除以自由度，再相除' };
    }, 45),
    quiz('between-squares', '组间平方和', NUMBER, 'number', (d) => {
      const [m, a, b, n] = [d.int(5, 20), d.int(-4, 4), d.int(-4, 4), d.int(3, 10)];
      const gaps = [a, b, -a - b];
      return { q: `三组各有 ${n} 个观测，平均值为 ${gaps.map((gap) => m + gap).join('、')}，求组间平方和`, a: n * total(gaps.map((gap) => gap * gap)), note: '$n\\sum(\\bar{x}_i-\\bar{x})^2$' };
    }, 45),
    claims('anova-facts', '方差分析的意义', [
      ['$H_0$ 是各组的总体平均值都相等', true, '$F$ 约为 1'],
      ['拒绝 $H_0$ 说明每两组都不同', false, '只说明不全相等'],
      ['总平方和等于组间平方和加组内平方和', true, '平方和的分解'],
      ['$F$ 很大时拒绝 $H_0$', true, '组间的差别大于组内的'],
      ['两组时，$F=t^2$', true, '与合并的 $t$ 检验等价'],
      ['它假设各组的方差相等', true, '还有独立与正态'],
      ['做许多次两两 $t$ 检验，总的第一类错误率不变', false, '它会增大'],
    ], 25),
  ]),
  group('regression-model', '回归模型的推断', [
    quiz('r-squared', '决定系数', NUMBER, 'number', (d) => {
      const [explained, rest] = [d.int(1, 40), d.int(1, 40)];
      return { q: `总平方和为 ${explained + rest}，残差平方和为 ${rest}，求 $R^2$`, a: fr(explained, explained + rest), note: '$1-\\frac{\\text{残差平方和}}{\\text{总平方和}}$' };
    }, 20),
    quiz('slope-test', '斜率的检验', NUMBER, 'number', (d) => {
      const [b, s, n, p, kind] = [d.other(-12, 12), d.int(1, 6), d.int(10, 40), d.int(1, 5), d.int(0, 1)];
      return kind ? { q: `回归系数的估计为 ${b / 2}，标准误差为 ${s / 4}，求 $H_0:\\beta=0$ 的 $t$ 统计量`, a: fr(2 * b, s), note: '估计除以标准误差' } : { q: `${n} 个观测，${p} 个自变量（另有常数项），求残差的自由度`, a: n - p - 1, note: '$n-p-1$' };
    }, 30),
    quiz('residual-variance', '误差方差的估计', NUMBER, 'number', (d) => {
      const [n, rest] = [d.int(5, 30), d.int(5, 90)];
      return { q: `简单线性回归，${n} 个观测，残差平方和为 ${rest}，求误差方差的无偏估计`, a: fr(rest, n - 2), note: '除以 $n-2$' };
    }, 25),
    claims('regression-facts', '模型的假设', [
      ['误差的平均值为 0，方差相同，且互相独立', true, '标准的假设'],
      ['加入更多自变量时，$R^2$ 不会减小', true, '所以比较模型时要用调整后的 $R^2$'],
      ['残差图呈弯曲的形状，说明线性模型合适', false, '说明遗漏了非线性的部分'],
      ['自变量之间高度相关时，系数的标准误差变大', true, '多重共线性'],
      ['$\\hat{\\beta}$ 是 $\\beta$ 的无偏估计', true, '误差的平均值为 0'],
      ['对单个新观测的预测区间比平均值的置信区间短', false, '它还包含误差，所以更长'],
      ['$x$ 的取值越分散，斜率的估计越准确', true, '$D(b)=\\frac{\\sigma^2}{\\sum(x-\\bar{x})^2}$'],
      ['系数不显著说明两个变量没有关系', false, '可能样本太小，或关系不是线性的'],
    ], 30),
  ]),
]);
