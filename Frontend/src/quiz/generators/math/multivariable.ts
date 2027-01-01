import { group, NUMBER, POINT, quiz, VALUE } from '../quiz';
import { fr, INF, piTimes, root, sum, surd, term, TRIPLES, type Dice } from '../tools';
import { claims, det2, dot, entries, exp, factorial, IN_T, overPi, power, ROWS, some, tuple, vector, VECTOR } from './write';

const PI = '输入精确值，可以含 pi。';
const partial = (top: string, below: string) => `\\frac{\\partial ${top}}{\\partial ${below}}`;
/** A rule ax²+bxy+cy²+dx+ey with its value and its derivatives. */
function quadric(d: Dice) {
  const [a, b, c, e, f] = [d.other(-3, 3), d.int(-3, 3), d.other(-3, 3), d.int(-4, 4), d.int(-4, 4)];
  return {
    a, b, c, e, f, text: sum([a, 'x^2'], [b, 'xy'], [c, 'y^2'], [e, 'x'], [f, 'y']),
    at: (x: number, y: number) => a * x * x + b * x * y + c * y * y + e * x + f * y,
    fx: (x: number, y: number) => 2 * a * x + b * y + e,
    fy: (x: number, y: number) => b * x + 2 * c * y + f,
  };
}
const SURFACES: [string, number, string][] = [
  ['x^2+y^2+4z^2=4', 1, '三个平方都为正，右边为正'], ['\\frac{x^2}{4}+\\frac{y^2}{9}+z^2=1', 1, '三个平方都为正，右边为正'],
  ['x^2+y^2-z^2=1', 2, '一个负号，右边为正'], ['x^2-y^2+z^2=4', 2, '一个负号，右边为正'],
  ['x^2-y^2-z^2=1', 3, '两个负号，右边为正'], ['z^2-x^2-y^2=4', 3, '两个负号，右边为正'],
  ['x^2+y^2-z^2=0', 4, '右边为 0，是锥面'], ['z^2=x^2+4y^2', 4, '移项后右边为 0'],
  ['z=x^2+y^2', 5, '一个一次项，两个平方同号'], ['y=x^2+4z^2', 5, '一个一次项，两个平方同号'],
  ['z=x^2-y^2', 6, '一个一次项，两个平方异号'], ['x=z^2-y^2', 6, '一个一次项，两个平方异号'],
];
const SURFACE_NAMES = ['椭球面', '单叶双曲面', '双叶双曲面', '锥面', '椭圆抛物面', '双曲抛物面'];
const HAS_LIMIT: [string, boolean, string][] = [
  ['\\frac{xy}{x^2+y^2}', false, '沿 $y=mx$ 的极限为 $\\frac{m}{1+m^2}$，与 $m$ 有关'], ['\\frac{x^2y}{x^2+y^2}', true, '绝对值不大于 $|y|$'],
  ['\\frac{x^2-y^2}{x^2+y^2}', false, '沿两条坐标轴的极限为 1 与 $-1$'], ['\\frac{x^2y}{x^4+y^2}', false, '沿 $y=x^2$ 的极限为 $\\frac{1}{2}$，沿直线为 0'],
  ['\\frac{x^3+y^3}{x^2+y^2}', true, '用极坐标，绝对值不大于 $2\\rho$'], ['\\frac{\\sin(x^2+y^2)}{x^2+y^2}', true, '设 $t=x^2+y^2$，极限为 1'],
  ['\\frac{x}{\\sqrt{x^2+y^2}}', false, '它等于 $\\cos\\theta$，与方向有关'], ['\\frac{x^2y^2}{x^2+y^2}', true, '用极坐标，不大于 $\\rho^2$'],
  ['\\frac{xy}{\\sqrt{x^2+y^2}}', true, '绝对值不大于 $|y|$'], ['\\frac{x+y}{x-y}', false, '沿 $y=0$ 为 1，沿 $x=0$ 为 $-1$'],
];

export const partials = group('several-variables', '多元函数与偏导数', [
  group('multivariable-functions', '多元函数与等高线', [
    quiz('level-curves', '等高线的形状', '输入 1 圆、2 椭圆、3 双曲线、4 抛物线、5 直线。', 'word', (d) => {
      const [[rule, kind, note], k] = [d.pick<[string, number, string]>([
        ['x^2+y^2', 1, '$x^2+y^2=c$'], ['\\sqrt{9-x^2-y^2}', 1, '$x^2+y^2=9-c^2$'], ['x^2+4y^2', 2, '$x^2+4y^2=c$'], ['3x^2+y^2', 2, '$3x^2+y^2=c$'],
        ['xy', 3, '$y=\\frac{c}{x}$'], ['x^2-y^2', 3, '$x^2-y^2=c$'], ['y-x^2', 4, '$y=x^2+c$'], ['x+y^2', 4, '$x=c-y^2$'], ['2x+3y', 5, '平行的直线'], ['e^{x-y}', 5, '$x-y=\\ln c$'],
      ]), d.int(1, 2)];
      return { q: `$f(x,y)=${rule}$ 的等高线 $f=${k}$ 是什么曲线？`, a: [`${kind}`, ['圆', '椭圆', '双曲线', '抛物线', '直线'][kind - 1]], note };
    }, 30),
    quiz('function-of-two', '求函数值', NUMBER, 'number', (d) => {
      const [f, x, y] = [quadric(d), d.other(-3, 3), d.other(-3, 3)];
      return { q: `$f(x,y)=${f.text}$，求 $f(${x},${y})$`, a: f.at(x, y), note: '分别代入 $x$ 与 $y$' };
    }, 35),
    claims('domain-of-two', '定义域与图象', [
      ['$\\sqrt{1-x^2-y^2}$ 的定义域是单位圆及其内部', true, '$x^2+y^2\\le1$'],
      ['$\\ln(xy)$ 的定义域是第一象限与第三象限', true, '$xy>0$'],
      ['$\\frac{1}{x-y}$ 的定义域是整个平面', false, '要去掉直线 $y=x$'],
      ['$z=\\sqrt{x^2+y^2}$ 的图象是圆锥', true, '$z$ 等于到 $z$ 轴的距离'],
      ['不同高度的等高线可以相交', false, '一点只有一个函数值'],
      ['等高线越密，坡度越大', true, '同样的高度差对应较短的距离'],
      ['$f(x,y)=x^2$ 的图象是抛物柱面', true, '它与 $y$ 无关'],
      ['$z=x^2+y^2$ 的图象是半球面', false, '它是旋转抛物面'],
    ], 25),
  ]),
  quiz('quadric-surfaces', '二次曲面', '输入 1 椭球面、2 单叶双曲面、3 双叶双曲面、4 锥面、5 椭圆抛物面、6 双曲抛物面。', 'word', (d) => {
    const [equation, kind, note] = d.pick(SURFACES);
    return { q: `$${equation}$ 是哪一种曲面？`, a: [`${kind}`, SURFACE_NAMES[kind - 1]], note };
  }, 40),
  group('vector-functions', '空间曲线、速度与加速度', [
    quiz('velocity-vector', '速度与加速度', VECTOR, 'tuple', (d) => {
      const [a, b, c, t, isSecond] = [d.other(-4, 4), d.other(-4, 4), d.other(-3, 3), d.int(-2, 3), d.is()];
      return { q: `$\\vec{r}(t)=(${term(a, 't')},${term(b, 't^2')},${term(c, 't^3')})$，求 $t=${t}$ 时的${isSecond ? '加速度' : '速度'}`, a: isSecond ? tuple(0, 2 * b, 6 * c * t) : tuple(a, 2 * b * t, 3 * c * t * t), note: '各分量分别求导' };
    }, 35),
    quiz('helix-speed', '螺旋线的速率与长度', VALUE, 'value', (d) => {
      const [a, b, turns, asksLength] = [d.int(1, 9), d.int(1, 9), d.int(1, 3), d.is()];
      const size = surd(1, a * a + b * b);
      return { q: `$\\vec{r}(t)=(${term(a, '\\cos t')},${term(a, '\\sin t')},${term(b, 't')})$，求${asksLength ? `$0\\le t\\le${piTimes(2 * turns)}$ 的长度` : '速率'}`, a: asksLength ? `${2 * turns}${/^\d+$/.test(size) ? `\\cdot${size}` : size}\\pi` : size, note: '$|\\vec{r}\\,\'(t)|=\\sqrt{a^2+b^2}$' };
    }, 40),
    quiz('motion-from-acceleration', '由加速度求位置', VECTOR, 'tuple', (d) => {
      const [a, v, t] = [some(d, 2, -3, 3).map((value) => 2 * value), some(d, 2, -5, 5), d.int(1, 4)];
      return { q: `加速度为 $(${a})$，$\\vec{v}(0)=(${v})$，$\\vec{r}(0)=(0,0)$，求 $\\vec{r}(${t})$`, a: tuple(...a.map((value, place) => (value * t * t) / 2 + v[place] * t)), note: '$\\vec{r}=\\vec{r}_0+\\vec{v}_0t+\\frac{1}{2}\\vec{a}t^2$' };
    }, 45),
  ]),
  group('curvature', '曲率', [
    quiz('curvature-value', '平面曲线的曲率', VALUE, 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 2)];
      if (kind === 0) return { q: `求抛物线 $y=${term(a, 'x^2')}$ 在顶点处的曲率`, a: 2 * a, note: '$\\kappa=\\frac{|y\'\'|}{(1+y\'^2)^{3/2}}$' };
      if (kind === 1) return { q: `求半径为 ${a} 的圆的曲率`, a: fr(1, a), note: '$\\kappa=\\frac{1}{R}$' };
      const [m, [k, size]] = [d.int(1, 9), d.pick([[1, 2], [2, 5], [3, 10]])];
      return { q: `曲线在一点处 $y'=${k}$，$y''=${m}$，求曲率`, a: surd(fr(m, size * size), size), note: '$\\kappa=\\frac{|y\'\'|}{(1+y\'^2)^{3/2}}$' };
    }, 45),
    quiz('helix-curvature', '螺旋线的曲率', NUMBER, 'number', (d) => {
      const [a, b, isTorsion] = [d.int(1, 6), d.int(1, 6), d.is(0.4)];
      return { q: `求螺旋线 $(${term(a, '\\cos t')},${term(a, '\\sin t')},${term(b, 't')})$ 的${isTorsion ? '挠率' : '曲率'}`, a: fr(isTorsion ? b : a, a * a + b * b), note: '$\\kappa=\\frac{a}{a^2+b^2}$，$\\tau=\\frac{b}{a^2+b^2}$' };
    }, 50),
    quiz('normal-acceleration', '法向加速度', NUMBER, 'number', (d) => {
      const [v, R] = [d.int(1, 12), d.int(1, 12)];
      return { q: `质点以速率 ${v} 运动，此处的曲率半径为 ${R}，求法向加速度`, a: fr(v * v, R), note: '$a_n=\\kappa v^2=\\frac{v^2}{R}$' };
    }, 20),
    claims('frame-facts', '活动标架', [
      ['单位切向量 $\\vec{T}$ 与主法向量 $\\vec{N}$ 垂直', true, '$|\\vec{T}|=1$，所以 $\\vec{T}\\cdot\\vec{T}\\,\'=0$'],
      ['直线的曲率为 0', true, '方向不变'],
      ['曲率与参数的选择有关', false, '它对弧长求导，与参数无关'],
      ['$\\vec{B}=\\vec{T}\\times\\vec{N}$', true, '副法向量的定义'],
      ['平面曲线的挠率为 0', true, '$\\vec{B}$ 不变'],
      ['匀速率运动的加速度为 0', false, '还有法向加速度'],
      ['匀速率运动时，加速度与速度垂直', true, '切向加速度是速率的导数'],
      ['圆越大，曲率越大', false, '$\\kappa=\\frac{1}{R}$'],
    ], 25),
  ]),
  group('multivariable-limits', '多元函数的极限与连续', [
    quiz('limit-exists', '极限是否存在', '输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
      const [rule, isTrue, note] = d.pick(HAS_LIMIT);
      return { q: `$\\lim_{(x,y)\\to(0,0)}${rule}$ 存在吗？`, a: isTrue ? ['是', '存在', 'yes', 'y'] : ['否', '不存在', 'no', 'n'], note };
    }, 50),
    quiz('limit-along-line', '沿直线的极限', NUMBER, 'number', (d) => {
      const [a, b, c, m] = [d.other(-5, 5), d.int(-5, 5), d.int(-5, 5), d.int(-4, 4)];
      return { q: `求 $\\frac{${sum([a, 'x^2'], [b, 'xy'], [c, 'y^2'])}}{x^2+y^2}$ 沿直线 $y=${m ? term(m, 'x') : '0'}$ 趋于 $(0,0)$ 的极限`, a: fr(a + b * m + c * m * m, 1 + m * m), note: '代入 $y=mx$，约去 $x^2$' };
    }, 40),
  ]),
  group('partial-derivatives', '偏导数', [
    quiz('partial-value', '一阶偏导数', NUMBER, 'number', (d) => {
      const [m, n, a, b, x, y, isX] = [d.int(1, 3), d.int(1, 3), d.other(-4, 4), d.other(-5, 5), d.other(-2, 2), d.other(-2, 2), d.is()];
      const value = isX ? a * m * x ** (m - 1) * y ** n + b : a * n * x ** m * y ** (n - 1);
      return { q: `$f(x,y)=${sum([a, power('x', m) + power('y', n)], [b, 'x'])}$，求 $f_${isX ? 'x' : 'y'}(${x},${y})$`, a: value, note: '把另一个变量看作常数' };
    }, 40),
    quiz('partial-formula', '偏导数的式子', '输入 x、y 的表达式。', 'value', (d) => {
      const [a, b, kind, isX] = [d.int(1, 5), d.int(1, 5), d.int(0, 2), d.is()];
      const inside = `${term(a, 'x')}+${term(b, 'y')}`;
      const k = isX ? a : b;
      const ask = `求 $${partial('f', isX ? 'x' : 'y')}$`;
      if (kind === 0) return { q: `$f=\\sin(${inside})$，${ask}`, a: term(k, `\\cos(${inside})`), note: '链式法则，另一个变量看作常数' };
      if (kind === 1) return { q: `$f=e^{${term(a, 'xy')}}$，${ask}`, a: `${term(a, isX ? 'y' : 'x')}e^{${term(a, 'xy')}}`, note: '$(e^u)_x=e^uu_x$' };
      return { q: `$f=\\ln(${term(a, 'x^2')}+${term(b, 'y^2')})$，${ask}`, a: `\\frac{${term(2 * k, isX ? 'x' : 'y')}}{${term(a, 'x^2')}+${term(b, 'y^2')}}`, note: '$(\\ln u)_x=\\frac{u_x}{u}$' };
    }, 40),
    quiz('second-partial', '二阶偏导数', NUMBER, 'number', (d) => {
      const [m, n, a, x, y, kind] = [d.int(2, 4), d.int(2, 4), d.int(1, 4), d.other(-2, 2), d.other(-2, 2), d.int(0, 2)];
      const values = [a * m * (m - 1) * x ** (m - 2) * y ** n, a * m * n * x ** (m - 1) * y ** (n - 1), a * n * (n - 1) * x ** m * y ** (n - 2)];
      return { q: `$f(x,y)=${term(a, power('x', m) + power('y', n))}$，求 $f_{${['xx', 'xy', 'yy'][kind]}}(${x},${y})$`, a: values[kind], note: '依次求导；$f_{xy}=f_{yx}$' };
    }, 50),
  ]),
  group('tangent-planes', '切平面与全微分', [
    quiz('tangent-plane', '切平面的方程', '输入平面的方程。', 'value', (d) => {
      const [f, x, y] = [quadric(d), d.int(-2, 2), d.int(-2, 2)];
      const [p, q] = [f.fx(x, y), f.fy(x, y)];
      return { q: `求 $z=${f.text}$ 在 $(x,y)=(${x},${y})$ 处的切平面`, a: `z=${sum([p, 'x'], [q, 'y'], [f.at(x, y) - p * x - q * y, ''])}`, note: '$z=f(a,b)+f_x(x-a)+f_y(y-b)$' };
    }, 90),
    quiz('linear-estimate-two', '用全微分估计', NUMBER, 'number', (d) => {
      const [f, p, q, h, k] = [d.int(-9, 9), d.other(-6, 6), d.other(-6, 6), d.other(-3, 3), d.other(-3, 3)];
      return { q: `$f(1,2)=${f}$，$f_x(1,2)=${p}$，$f_y(1,2)=${q}$，估计 $f(${(10 + h) / 10},${(20 + k) / 10})$`, a: Number((f + (p * h + q * k) / 10).toFixed(1)), note: '$\\mathrm{d}f=f_x\\,\\mathrm{d}x+f_y\\,\\mathrm{d}y$' };
    }, 40),
    quiz('surface-normal', '曲面的法向量', '输入法向量，即 F 的梯度。', 'tuple', (d) => {
      const [a, b, c, p] = [d.int(1, 4), d.int(1, 4), d.other(-4, 4), [d.other(-2, 2), d.other(-2, 2), d.other(-2, 2)]];
      return { q: `$F=${sum([a, 'x^2'], [b, 'y^2'], [c, 'z^2'])}$，求曲面 $F=${a * p[0] ** 2 + b * p[1] ** 2 + c * p[2] ** 2}$ 在 $(${p})$ 处的法向量 $\\nabla F$`, a: tuple(2 * a * p[0], 2 * b * p[1], 2 * c * p[2]), note: '梯度垂直于等值面' };
    }, 35),
  ]),
  claims('differentiability', '可微性', [
    ['偏导数存在，则函数可微', false, '$\\frac{xy}{x^2+y^2}$（在原点为 0）是反例'],
    ['偏导数在一点附近连续，则函数在该点可微', true, '充分条件'],
    ['可微的函数一定连续', true, '改变量趋于 0'],
    ['可微的函数在每个方向上都有方向导数', true, '它等于 $\\nabla f\\cdot\\vec{u}$'],
    ['每个方向的方向导数都存在，则函数可微', false, '$\\frac{x^2y}{x^4+y^2}$（在原点为 0）甚至不连续'],
    ['偏导数存在，则函数连续', false, '偏导数只看两个方向'],
    ['$\\sqrt{x^2+y^2}$ 在原点可微', false, '锥的顶点没有切平面'],
    ['可微说明有好的线性近似，误差比距离更快趋于 0', true, '这就是定义'],
    ['可微的函数的偏导数一定连续', false, '反过来不成立'],
    ['$f_{xy}$ 与 $f_{yx}$ 连续时，两者相等', true, '克莱罗定理'],
  ], 30),
  group('multivariable-chain-rule', '多元链式法则', [
    quiz('chain-along-path', '沿曲线的导数', NUMBER, 'number', (d) => {
      const [p, q, m, n] = [d.other(-6, 6), d.other(-6, 6), d.other(-5, 5), d.other(-5, 5)];
      return { q: `$z=f(x,y)$，在一点处 $f_x=${p}$，$f_y=${q}$，$\\frac{\\mathrm{d}x}{\\mathrm{d}t}=${m}$，$\\frac{\\mathrm{d}y}{\\mathrm{d}t}=${n}$，求 $\\frac{\\mathrm{d}z}{\\mathrm{d}t}$`, a: p * m + q * n, note: '$\\frac{\\mathrm{d}z}{\\mathrm{d}t}=f_xx\'+f_yy\'$' };
    }, 25),
    quiz('chain-explicit', '代入具体的函数', IN_T, 'value', (d) => {
      const [m, n, a, b] = [d.int(1, 3), d.int(1, 3), d.int(1, 3), d.int(1, 3)];
      const k = a * m + b * n;
      return { q: `$z=${power('x', m)}${power('y', n)}$，$x=${power('t', a)}$，$y=${power('t', b)}$，求 $\\frac{\\mathrm{d}z}{\\mathrm{d}t}$`, a: `${k}${k === 2 ? 't' : power('t', k - 1)}`, note: '用链式法则，或先代入再求导' };
    }, 40),
    quiz('polar-chain', '对极坐标求导', NUMBER, 'number', (d) => {
      const [p, q, [x, y, r], isRadius] = [d.other(-5, 5), d.other(-5, 5), d.pick(TRIPLES), d.is()];
      return { q: `在点 $(${x},${y})$ 处 $f_x=${p}$，$f_y=${q}$，求 $${isRadius ? partial('f', '\\rho') : partial('f', '\\theta')}$`, a: isRadius ? fr(p * x + q * y, r) : q * x - p * y, note: '$f_{\\rho}=f_x\\cos\\theta+f_y\\sin\\theta$，$f_{\\theta}=-yf_x+xf_y$' };
    }, 50),
  ]),
  group('gradient', '梯度与方向导数', [
    quiz('gradient-vector', '求梯度', VECTOR, 'tuple', (d) => {
      const [f, x, y] = [quadric(d), d.int(-3, 3), d.int(-3, 3)];
      return { q: `$f=${f.text}$，求 $\\nabla f(${x},${y})$`, a: tuple(f.fx(x, y), f.fy(x, y)), note: '$\\nabla f=(f_x,f_y)$' };
    }, 45),
    quiz('directional-derivative', '方向导数', NUMBER, 'number', (d) => {
      const [g, [a, b, c]] = [vector(d, 2, -6, 6), d.pick(TRIPLES)];
      const [u, v] = [d.sign() * a, d.sign() * b];
      return { q: `$\\nabla f=(${g})$，求 $f$ 沿方向 $(${u},${v})$ 的方向导数`, a: fr(g[0] * u + g[1] * v, c), note: '先化为单位向量：$D_{\\vec{u}}f=\\nabla f\\cdot\\frac{\\vec{u}}{|\\vec{u}|}$' };
    }, 35),
    quiz('steepest-rate', '最大的变化率', VALUE, 'value', (d) => {
      const [f, x, y] = [quadric(d), d.int(-2, 2), d.int(-2, 2)];
      const [p, q] = [f.fx(x, y), f.fy(x, y)];
      return { q: `求 $f=${f.text}$ 在 $(${x},${y})$ 处的最大方向导数`, a: root(p * p + q * q), note: '$|\\nabla f|$，沿梯度的方向' };
    }, 50),
    claims('gradient-facts', '梯度的意义', [
      ['梯度指向函数增加最快的方向', true, '$\\cos\\theta=1$ 时最大'],
      ['梯度与等高线相切', false, '梯度垂直于等高线'],
      ['沿等高线的方向导数为 0', true, '函数值不变'],
      ['$-\\nabla f$ 指向函数减少最快的方向', true, '$\\cos\\theta=-1$'],
      ['梯度为零的点一定是极值点', false, '也可以是鞍点'],
      ['$\\nabla(fg)=f\\nabla g+g\\nabla f$', true, '乘积法则'],
      ['方向导数可以大于 $|\\nabla f|$', false, '$|\\nabla f|$ 是最大值'],
    ], 20),
  ]),
  group('constrained-partials', '变量不独立时的偏导数', [
    quiz('held-variable', '固定哪个变量', NUMBER, 'number', (d) => {
      const [a, b, c, p, q, isY] = [d.other(-5, 5), d.other(-5, 5), d.other(-4, 4), d.other(-4, 4), d.other(-4, 4), d.is()];
      const note = '先用约束消去既不固定也不求导的变量';
      // w = ax+by+cz and z = px+qy.
      if (isY) return { q: `$w=${sum([a, 'x'], [b, 'y'], [c, 'z'])}$，$z=${sum([p, 'x'], [q, 'y'])}$，求 $\\left(${partial('w', 'x')}\\right)_y$（$y$ 固定）`, a: a + c * p, note };
      return { q: `$w=${sum([a, 'x'], [b, 'y'], [c, 'z'])}$，$z=${sum([p, 'x'], [q, 'y'])}$，求 $\\left(${partial('w', 'x')}\\right)_z$（$z$ 固定）`, a: fr(a).minus(fr(b * p, q)), note };
    }, 60),
    quiz('constraint-slope', '约束下的导数', NUMBER, 'number', (d) => {
      const [f, g] = [[d.other(-6, 6), d.other(-6, 6)], [d.other(-6, 6), d.other(-6, 6)]];
      return { q: `在约束 $g(x,y)=0$ 下，$f_x=${f[0]}$，$f_y=${f[1]}$，$g_x=${g[0]}$，$g_y=${g[1]}$，求 $\\frac{\\mathrm{d}f}{\\mathrm{d}x}$`, a: fr(f[0]).minus(fr(f[1] * g[0], g[1])), note: '$\\frac{\\mathrm{d}y}{\\mathrm{d}x}=-\\frac{g_x}{g_y}$，再用链式法则' };
    }, 45),
    claims('held-facts', '固定变量的意义', [
      ['$\\left(\\frac{\\partial w}{\\partial x}\\right)_y$ 与 $\\left(\\frac{\\partial w}{\\partial x}\\right)_z$ 总相等', false, '固定的变量不同，结果可以不同'],
      ['三个变量有一个约束时，只有两个自由变量', true, '每个独立的约束减少一个'],
      ['$\\left(\\frac{\\partial x}{\\partial y}\\right)_z\\left(\\frac{\\partial y}{\\partial x}\\right)_z=1$', true, '$z$ 固定时，是普通的反函数'],
      ['$\\left(\\frac{\\partial x}{\\partial y}\\right)_z\\left(\\frac{\\partial y}{\\partial z}\\right)_x\\left(\\frac{\\partial z}{\\partial x}\\right)_y=1$', false, '乘积为 $-1$'],
      ['下标表示固定的变量', true, '其余的变量随求导的变量改变'],
      ['$pV=T$ 时，$\\left(\\frac{\\partial p}{\\partial V}\\right)_T=-\\frac{p}{V}$', true, '$p=\\frac{T}{V}$'],
      ['$pV=T$ 时，$\\left(\\frac{\\partial p}{\\partial T}\\right)_V=V$', false, '它等于 $\\frac{1}{V}$'],
    ], 35),
  ]),
  group('jacobian', '雅可比矩阵', [
    quiz('jacobian-entries', '雅可比矩阵', ROWS, 'tuple', (d) => {
      const [a, b, c, e, x, y] = [d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3)];
      return { q: `$u=${sum([a, 'x^2'], [b, 'y'])}$，$v=${sum([c, 'xy'], [e, 'x'])}$，求 $(${x},${y})$ 处的雅可比矩阵`, a: entries([[2 * a * x, b], [c * y + e, c * x]]), note: '第一行是 $u$ 的偏导数，第二行是 $v$ 的' };
    }, 50),
    quiz('jacobian-determinant', '雅可比行列式', NUMBER, 'number', (d) => {
      const [x, y, kind] = [d.other(-4, 4), d.other(-4, 4), d.int(0, 2)];
      const [u, v, value] = ([['x^2-y^2', '2xy', 4 * (x * x + y * y)], ['xy', 'x+y', y - x], ['x^2+y', 'x-y^2', -4 * x * y - 1]] as const)[kind];
      return { q: `$u=${u}$，$v=${v}$，求 $(${x},${y})$ 处的 $\\frac{\\partial(u,v)}{\\partial(x,y)}$`, a: value, note: '$u_xv_y-u_yv_x$' };
    }, 50),
    quiz('jacobian-chain', '复合映射的雅可比矩阵', NUMBER, 'number', (d) => {
      const [p, q, isBack] = [d.other(-6, 6), d.other(-6, 6), d.is()];
      return isBack ? { q: `在一点处 $\\frac{\\partial(u,v)}{\\partial(x,y)}=${p}$，求 $\\frac{\\partial(x,y)}{\\partial(u,v)}$`, a: fr(1, p), note: '逆映射的行列式是倒数' } : { q: `$\\frac{\\partial(s,t)}{\\partial(u,v)}=${p}$，$\\frac{\\partial(u,v)}{\\partial(x,y)}=${q}$，求 $\\frac{\\partial(s,t)}{\\partial(x,y)}$`, a: p * q, note: '行列式相乘' };
    }, 20),
  ]),
  group('implicit-function', '隐函数与反函数定理', [
    quiz('implicit-partial', '隐函数的偏导数', NUMBER, 'number', (d) => {
      for (;;) {
        const [a, b, c, k, p, isX] = [d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), [d.other(-2, 2), d.other(-2, 2), d.other(-2, 2)], d.is()];
        const [x, y, z] = p;
        const below = 2 * c * z + k * x * y;
        if (!below) continue;
        return { q: `$${sum([a, 'x^2'], [b, 'y^2'], [c, 'z^2'], [k, 'xyz'])}=${a * x * x + b * y * y + c * z * z + k * x * y * z}$ 确定 $z$ 为 $x$、$y$ 的函数，求 $(${p})$ 处的 $${partial('z', isX ? 'x' : 'y')}$`, a: fr(-(isX ? 2 * a * x + k * y * z : 2 * b * y + k * x * z), below), note: '$\\frac{\\partial z}{\\partial x}=-\\frac{F_x}{F_z}$' };
      }
    }, 75),
    claims('implicit-facts', '定理的条件', [
      ['$F_y\\ne0$ 时，$F(x,y)=0$ 在该点附近确定 $y$ 为 $x$ 的函数', true, '隐函数定理'],
      ['$x^2+y^2=1$ 在 $(1,0)$ 附近确定 $y$ 为 $x$ 的函数', false, '$F_y=2y=0$，切线竖直'],
      ['$x^2+y^2=1$ 在 $(1,0)$ 附近确定 $x$ 为 $y$ 的函数', true, '$F_x=2\\ne0$'],
      ['雅可比行列式不为 0 时，映射在该点附近有逆映射', true, '反函数定理'],
      ['雅可比行列式处处不为 0，则映射在整个平面上是一一对应的', false, '$(e^x\\cos y,e^x\\sin y)$ 是反例'],
      ['逆映射的雅可比矩阵是原来的逆矩阵', true, '链式法则'],
      ['$F_y=0$ 时，$y$ 一定不能表示为 $x$ 的函数', false, '$y^3=x$ 在原点处 $F_y=0$，但 $y=\\sqrt[3]{x}$'],
    ], 35),
  ]),
  group('multivariable-taylor', '二阶近似与黑塞矩阵', [
    quiz('hessian', '黑塞矩阵', ROWS, 'tuple', (d) => {
      const [a, b, c, e, x, y] = [d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-2, 2), d.other(-2, 2)];
      return { q: `$f=${sum([a, 'x^3'], [b, 'x^2y'], [c, 'xy'], [e, 'y^2'])}$，求 $(${x},${y})$ 处的黑塞矩阵`, a: entries([[6 * a * x + 2 * b * y, 2 * b * x + c], [2 * b * x + c, 2 * e]]), note: '$\\begin{pmatrix}f_{xx}&f_{xy}\\\\f_{xy}&f_{yy}\\end{pmatrix}$' };
    }, 75),
    quiz('second-order-two', '二阶泰勒多项式', '输入 x、y 的表达式。', 'value', (d) => {
      const [a, b, kind] = [d.int(1, 4), d.int(1, 4), d.int(0, 2)];
      const inside = `${term(a, 'x')}+${term(b, 'y')}`;
      if (kind === 0) return { q: `求 $e^{${inside}}$ 在 $(0,0)$ 处的二阶泰勒多项式`, a: `1+${inside}+\\frac{(${inside})^2}{2}`, note: '$e^u\\approx1+u+\\frac{u^2}{2}$' };
      if (kind === 1) return { q: `求 $\\cos(${inside})$ 在 $(0,0)$ 处的二阶泰勒多项式`, a: `1-\\frac{(${inside})^2}{2}`, note: '$\\cos u\\approx1-\\frac{u^2}{2}$' };
      return { q: `求 $\\ln(1+${inside})$ 在 $(0,0)$ 处的二阶泰勒多项式`, a: `${inside}-\\frac{(${inside})^2}{2}`, note: '$\\ln(1+u)\\approx u-\\frac{u^2}{2}$' };
    }, 60),
  ]),
  group('multivariable-extrema', '极值与二阶导数判别法', [
    quiz('critical-point', '求驻点', POINT, 'tuple', (d) => {
      for (;;) {
        const [a, b, c, x, y] = [d.other(-3, 3), d.int(-3, 3), d.other(-3, 3), d.int(-4, 4), d.int(-4, 4)];
        if (4 * a * c - b * b) return { q: `求 $f=${sum([a, 'x^2'], [b, 'xy'], [c, 'y^2'], [-2 * a * x - b * y, 'x'], [-b * x - 2 * c * y, 'y'])}$ 的驻点`, a: tuple(x, y), note: '$f_x=0$，$f_y=0$' };
      }
    }, 60),
    quiz('classify-point', '驻点的类型', '输入 1 极大、2 极小、3 鞍点、4 不能判断。', 'word', (d) => {
      const isFlat = d.is(0.15);
      const [A, B, C] = isFlat ? [1, 2, 4] : [d.other(-6, 6), d.int(-6, 6), d.other(-6, 6)];
      const gap = A * C - B * B;
      const kind = gap < 0 ? 3 : gap === 0 ? 4 : A < 0 ? 1 : 2;
      return { q: `在驻点处 $f_{xx}=${A}$，$f_{xy}=${B}$，$f_{yy}=${C}$，它是哪一类？`, a: [`${kind}`, ['极大', '极小', '鞍点', '不能判断'][kind - 1]], note: '$D=f_{xx}f_{yy}-f_{xy}^2$：$D<0$ 为鞍点；$D>0$ 时看 $f_{xx}$ 的符号；$D=0$ 不能判断' };
    }, 30),
  ]),
  group('lagrange-multipliers', '拉格朗日乘数法', [
    quiz('linear-on-circle', '圆上的一次函数', '输入最大值。', 'value', (d) => {
      const [a, b, r] = [d.other(-6, 6), d.other(-6, 6), d.int(1, 6)];
      return { q: `在 $x^2+y^2=${r * r}$ 上，求 $${sum([a, 'x'], [b, 'y'])}$ 的最大值`, a: surd(r, a * a + b * b), note: '$(a,b)=\\lambda(2x,2y)$，最大值为 $r\\sqrt{a^2+b^2}$' };
    }, 50),
    quiz('product-on-line', '和一定时的积', '输入最大值。', 'number', (d) => {
      const [a, b, c, isThree] = [d.int(1, 5), d.int(1, 5), d.int(1, 9), d.is(0.3)];
      if (isThree) return { q: `$x,y,z>0$，$x+y+z=${3 * a}$，求 $xyz$ 的最大值`, a: a ** 3, note: '$yz=xz=xy=\\lambda$，所以 $x=y=z$' };
      return { q: `$x,y>0$，$${sum([a, 'x'], [b, 'y'])}=${2 * c}$，求 $xy$ 的最大值`, a: fr(c * c, a * b), note: '$y=\\lambda a$，$x=\\lambda b$，所以 $ax=by$' };
    }, 50),
    quiz('closest-on-plane', '平面上最近的点', POINT, 'tuple', (d) => {
      const [n, k] = [d.pick([[1, 1, 1], [1, 2, 2], [2, 1, 2], [1, 1, 2], [2, 3, 1], [1, -1, 1], [1, 2, -1]]), d.other(-3, 3)];
      return { q: `求平面 $${sum([n[0], 'x'], [n[1], 'y'], [n[2], 'z'])}=${k * dot(n, n)}$ 上离原点最近的点`, a: tuple(...n.map((value) => value * k)), note: '$(2x,2y,2z)=\\lambda\\vec{n}$，点在法线上' };
    }, 60),
    claims('lagrange-facts', '乘数法的意义', [
      ['在约束极值点处，$\\nabla f$ 与 $\\nabla g$ 平行', true, '$\\nabla f=\\lambda\\nabla g$'],
      ['约束极值点处一定有 $\\nabla f=0$', false, '只有沿约束的方向导数为 0'],
      ['在极值点处，$f$ 的等高线与约束曲线相切', true, '它们的法向量平行'],
      ['$\\lambda$ 表示约束的常数增加时最优值的变化率', true, '$\\frac{\\mathrm{d}f^*}{\\mathrm{d}c}=\\lambda$'],
      ['解出的点都是极大值点', false, '要比较各点的函数值'],
      ['有两个约束时，要用两个乘数', true, '$\\nabla f=\\lambda\\nabla g+\\mu\\nabla h$'],
      ['$\\lambda$ 不能为 0', false, '$\\lambda=0$ 说明约束不起作用'],
    ], 30),
  ]),
]);

export const multipleIntegrals = group('multiple-integrals', '重积分', [
  group('double-integrals', '矩形上的二重积分', [
    quiz('rectangle-integral', '逐次积分', NUMBER, 'number', (d) => {
      const [m, n, a, b, k] = [d.int(0, 3), d.int(1, 3), d.int(1, 3), d.int(1, 3), d.int(1, 6)];
      return { q: `求 $\\int_0^{${a}}\\int_0^{${b}}${term(k, `${m ? power('x', m) : ''}${power('y', n)}`)}\\,\\mathrm{d}y\\,\\mathrm{d}x$`, a: fr(k * a ** (m + 1) * b ** (n + 1), (m + 1) * (n + 1)), note: '先对 $y$，再对 $x$；矩形上可以写成两个积分之积' };
    }, 50),
    quiz('sum-over-rectangle', '和的二重积分', NUMBER, 'number', (d) => {
      const [p, q, r, a, b] = [d.int(-4, 4), d.other(-4, 4), d.int(-5, 5), d.int(1, 4), d.int(1, 4)];
      return { q: `$R$ 为 $0\\le x\\le${a}$，$0\\le y\\le${b}$，求 $\\iint_R(${sum([p, 'x'], [q, 'y'], [r, ''])})\\,\\mathrm{d}A$`, a: fr(a * b * (p * a + q * b + 2 * r), 2), note: '一次函数的积分等于中心处的值乘以面积' };
    }, 50),
  ]),
  group('integration-regions', '一般区域与积分次序', [
    quiz('triangle-region', '三角形区域', NUMBER, 'number', (d) => {
      const [a, m, n] = [d.int(1, 3), d.int(0, 2), d.int(0, 2)];
      // The integral of x^m y^n over 0<y<x<a.
      return { q: `$D$ 为 $0\\le y\\le x\\le${a}$，求 $\\iint_D${`${m ? power('x', m) : ''}${n ? power('y', n) : ''}` || '2'}\\,\\mathrm{d}A$`, a: m || n ? fr(a ** (m + n + 2), (n + 1) * (m + n + 2)) : a * a, note: '$\\int_0^a\\int_0^xf\\,\\mathrm{d}y\\,\\mathrm{d}x$' };
    }, 60),
    quiz('swap-order', '交换积分次序', '输入 y 的下限与上限、x 的下限与上限。', 'tuple', (d) => {
      const [a, n, isPower] = [d.int(1, 4), d.int(2, 3), d.is()];
      if (isPower) return { q: `$\\int_0^1\\int_{${power('x', n)}}^1f\\,\\mathrm{d}y\\,\\mathrm{d}x=\\int_a^b\\int_c^ef\\,\\mathrm{d}x\\,\\mathrm{d}y$，求 $a,b,c,e$`, a: tuple(0, 1, 0, n === 2 ? '\\sqrt{y}' : '\\sqrt[3]{y}'), note: '先画出区域，再从左到右看 $x$ 的范围' };
      return { q: `$\\int_0^{${a}}\\int_x^{${a}}f\\,\\mathrm{d}y\\,\\mathrm{d}x=\\int_a^b\\int_c^ef\\,\\mathrm{d}x\\,\\mathrm{d}y$，求 $a,b,c,e$`, a: tuple(0, a, 0, 'y'), note: '区域为 $0\\le x\\le y\\le a$' };
    }, 50),
    quiz('integral-after-swap', '交换次序后再积分', '输入精确值，例如 (e-1)/2。', 'value', (d) => {
      const [k, kind] = [d.int(1, 6), d.int(0, 1)];
      const factor = k === 1 ? '' : k;
      if (kind) return { q: `求 $\\int_0^1\\int_x^1${factor}e^{y^2}\\,\\mathrm{d}y\\,\\mathrm{d}x$`, a: `${k === 2 ? '' : fr(k, 2)}(e-1)`, note: '交换次序：$\\int_0^1\\int_0^ye^{y^2}\\,\\mathrm{d}x\\,\\mathrm{d}y=\\int_0^1ye^{y^2}\\,\\mathrm{d}y$' };
      return { q: `求 $\\int_0^{\\pi}\\int_x^{\\pi}\\frac{${k}\\sin y}{y}\\,\\mathrm{d}y\\,\\mathrm{d}x$`, a: 2 * k, note: '交换次序：$\\int_0^{\\pi}\\int_0^y\\frac{\\sin y}{y}\\,\\mathrm{d}x\\,\\mathrm{d}y=\\int_0^{\\pi}\\sin y\\,\\mathrm{d}y$' };
    }, 75),
  ]),
  group('polar-integrals', '极坐标的二重积分', [
    quiz('disk-integral', '圆盘上的积分', PI, 'value', (d) => {
      const [R, k, kind] = [d.int(1, 3), d.int(1, 3), d.int(0, 2)];
      const disk = `$D$ 为圆盘 $x^2+y^2\\le${R * R}$，求 `;
      if (kind === 0) return { q: `${disk}$\\iint_D(x^2+y^2)${k === 1 ? '' : `^{${k}}`}\\,\\mathrm{d}A$`, a: piTimes(2 * R ** (2 * k + 2), 2 * k + 2), note: '$\\mathrm{d}A=\\rho\\,\\mathrm{d}\\rho\\,\\mathrm{d}\\theta$' };
      if (kind === 1) return { q: `${disk}$\\iint_D\\sqrt{x^2+y^2}\\,\\mathrm{d}A$`, a: piTimes(2 * R ** 3, 3), note: '$\\int_0^{2\\pi}\\int_0^R\\rho^2\\,\\mathrm{d}\\rho\\,\\mathrm{d}\\theta$' };
      return { q: `${disk}$\\iint_Dx^2\\,\\mathrm{d}A$`, a: piTimes(R ** 4, 4), note: '由对称性，它是 $\\iint(x^2+y^2)$ 的一半' };
    }, 60),
    quiz('paraboloid-volume', '抛物面下的体积', PI, 'value', (d) => {
      const [R, isQuarter] = [d.int(1, 4), d.is(0.3)];
      return { q: `求 $z=${R * R}-x^2-y^2$ 与 $xy$ 平面围成的${isQuarter ? '立体在第一卦限（$x,y,z\\ge0$）的' : ''}体积`, a: piTimes(R ** 4, isQuarter ? 8 : 2), note: '$\\int_0^{2\\pi}\\int_0^R(R^2-\\rho^2)\\rho\\,\\mathrm{d}\\rho\\,\\mathrm{d}\\theta$' };
    }, 60),
  ]),
  group('gaussian-integral', '高斯积分', [
    quiz('gaussian-value', '高斯积分的值', VALUE, 'value', (d) => {
      const [a, kind] = [d.int(1, 9), d.int(0, 2)];
      const inner = exp(-a, 'x^2');
      const base = a === 1 ? '\\sqrt{\\pi}' : `\\sqrt{\\frac{\\pi}{${a}}}`;
      if (kind === 0) return { q: `求 $\\int_{-\\infty}^{${INF}}${inner}\\,\\mathrm{d}x$`, a: base, note: '$\\int_{-\\infty}^{+\\infty}e^{-ax^2}\\,\\mathrm{d}x=\\sqrt{\\frac{\\pi}{a}}$' };
      if (kind === 1) return { q: `求 $\\int_0^{${INF}}${inner}\\,\\mathrm{d}x$`, a: `\\frac{${base}}{2}`, note: '偶函数，取一半' };
      return { q: `求 $\\int_{-\\infty}^{${INF}}x^2${inner}\\,\\mathrm{d}x$`, a: `\\frac{${base}}{${2 * a}}`, note: '对 $a$ 求导，或分部积分：$\\frac{1}{2a}\\sqrt{\\frac{\\pi}{a}}$' };
    }, 50),
    quiz('gaussian-in-plane', '平面上的高斯积分', PI, 'value', (d) => {
      const [a, b] = [d.int(1, 9), d.int(1, 9)];
      const isRound = d.is();
      return isRound ? { q: `求 $${exp(-a, '(x^2+y^2)')}$ 在整个平面上的积分`, a: piTimes(1, a), note: '用极坐标：$2\\pi\\int_0^{+\\infty}e^{-a\\rho^2}\\rho\\,\\mathrm{d}\\rho$' } : { q: `求 $e^{-${term(a * a, 'x^2')}-${term(b * b, 'y^2')}}$ 在整个平面上的积分`, a: piTimes(1, a * b), note: '两个高斯积分之积' };
    }, 45),
  ]),
  group('triple-integrals', '三重积分', [
    quiz('box-integral', '长方体上的积分', NUMBER, 'number', (d) => {
      const [a, b, c, l, m, n] = [d.int(1, 3), d.int(1, 3), d.int(1, 3), d.int(0, 2), d.int(1, 2), d.int(1, 2)];
      return { q: `求 $\\int_0^{${a}}\\int_0^{${b}}\\int_0^{${c}}${l ? power('x', l) : ''}${power('y', m)}${power('z', n)}\\,\\mathrm{d}z\\,\\mathrm{d}y\\,\\mathrm{d}x$`, a: fr(a ** (l + 1) * b ** (m + 1) * c ** (n + 1), (l + 1) * (m + 1) * (n + 1)), note: '三个积分之积' };
    }, 60),
    quiz('tetrahedron-integral', '四面体', NUMBER, 'number', (d) => {
      const [a, b, c, isMoment] = [d.int(1, 6), d.int(1, 6), d.int(1, 6), d.is()];
      const part = (letter: string, size: number) => (size === 1 ? letter : `\\frac{${letter}}{${size}}`);
      const region = `$T$ 为 $x,y,z\\ge0$，$${part('x', a)}+${part('y', b)}+${part('z', c)}\\le1$`;
      return isMoment ? { q: `${region}，求 $\\iiint_Tz\\,\\mathrm{d}V$`, a: fr(a * b * c * c, 24), note: '体积 $\\frac{abc}{6}$ 乘以形心的高 $\\frac{c}{4}$' } : { q: `${region}，求 $\\iiint_T\\mathrm{d}V$`, a: fr(a * b * c, 6), note: '四面体的体积 $\\frac{abc}{6}$' };
    }, 60),
  ]),
  group('cylindrical-spherical', '柱坐标与球坐标', [
    quiz('ball-integral', '球上的积分', PI, 'value', (d) => {
      const [R, n] = [d.int(1, 3), d.int(1, 3)];
      const inner = n === 2 ? 'x^2+y^2+z^2' : n === 1 ? '\\sqrt{x^2+y^2+z^2}' : '(x^2+y^2+z^2)^{\\frac{3}{2}}';
      return { q: `$B$ 为球体 $x^2+y^2+z^2\\le${R * R}$，求 $\\iiint_B${n === 2 ? `(${inner})` : inner}\\,\\mathrm{d}V$`, a: piTimes(4 * R ** (n + 3), n + 3), note: '$\\mathrm{d}V=r^2\\sin\\varphi\\,\\mathrm{d}r\\,\\mathrm{d}\\varphi\\,\\mathrm{d}\\theta$，角度部分为 $4\\pi$' };
    }, 60),
    quiz('spherical-to-point', '球坐标化直角坐标', POINT, 'tuple', (d) => {
      const r = d.int(1, 6) * 2;
      const [[phi, sine, cosine], [theta, c, s]] = [d.pick<[string, [number, number], [number, number]]>([['\\frac{\\pi}{2}', [2, 1], [0, 1]], ['\\frac{\\pi}{6}', [1, 1], [1, 3]], ['\\frac{\\pi}{3}', [1, 3], [1, 1]], ['\\frac{2\\pi}{3}', [1, 3], [-1, 1]]]), d.pick<[string, number, number]>([['0', 1, 0], ['\\frac{\\pi}{2}', 0, 1], ['\\pi', -1, 0], ['\\frac{3\\pi}{2}', 0, -1]])];
      const flat = (sign: number) => surd(fr(r * sine[0] * sign, 2), sine[1]);
      return { q: `球坐标 $r=${r}$，$\\varphi=${phi}$（与 $z$ 轴的夹角），$\\theta=${theta}$，求直角坐标`, a: tuple(flat(c), flat(s), surd(fr(r * cosine[0], 2), cosine[1])), note: '$x=r\\sin\\varphi\\cos\\theta$，$y=r\\sin\\varphi\\sin\\theta$，$z=r\\cos\\varphi$' };
    }, 50),
    quiz('cylinder-integral', '柱坐标的积分', PI, 'value', (d) => {
      const [R, h, kind] = [d.int(1, 4), d.int(1, 5), d.int(0, 1)];
      return kind ? { q: `$E$ 为 $x^2+y^2\\le${R * R}$，$0\\le z\\le${h}$，求 $\\iiint_E(x^2+y^2)\\,\\mathrm{d}V$`, a: piTimes(R ** 4 * h, 2), note: '$\\mathrm{d}V=\\rho\\,\\mathrm{d}\\rho\\,\\mathrm{d}\\theta\\,\\mathrm{d}z$' } : { q: `$E$ 为 $x^2+y^2\\le${R * R}$，$0\\le z\\le${h}$，求 $\\iiint_Ez\\,\\mathrm{d}V$`, a: piTimes(R * R * h * h, 2), note: '$\\mathrm{d}V=\\rho\\,\\mathrm{d}\\rho\\,\\mathrm{d}\\theta\\,\\mathrm{d}z$' };
    }, 60),
  ]),
  group('change-of-variables', '重积分的换元', [
    quiz('linear-map-area', '线性变换后的面积', NUMBER, 'number', (d) => {
      const [rows, area] = [[vector(d, 2), vector(d, 2)], d.int(1, 9)];
      return { q: `$x=${sum([rows[0][0], 'u'], [rows[0][1], 'v'])}$，$y=${sum([rows[1][0], 'u'], [rows[1][1], 'v'])}$，$uv$ 平面上面积为 ${area} 的区域，在 $xy$ 平面上的面积是多少？`, a: area * Math.abs(det2(rows)), note: '乘以 $\\left|\\frac{\\partial(x,y)}{\\partial(u,v)}\\right|$' };
    }, 40),
    quiz('ellipse-integral', '椭圆上的积分', PI, 'value', (d) => {
      const [a, b, isPlain] = [d.int(1, 6), d.int(1, 6), d.is(0.4)];
      const region = `$D$ 为 $\\frac{x^2}{${a * a}}+\\frac{y^2}{${b * b}}\\le1$，求 `;
      return isPlain ? { q: `${region}$\\iint_D\\mathrm{d}A$`, a: piTimes(a * b), note: '设 $x=au$，$y=bv$，$\\mathrm{d}A=ab\\,\\mathrm{d}u\\,\\mathrm{d}v$' } : { q: `${region}$\\iint_Dx^2\\,\\mathrm{d}A$`, a: piTimes(a ** 3 * b, 4), note: '$a^3b\\iint u^2\\,\\mathrm{d}u\\,\\mathrm{d}v=\\frac{\\pi a^3b}{4}$' };
    }, 60),
    quiz('parallelogram-integral', '平行四边形上的积分', NUMBER, 'number', (d) => {
      const [a, b, m, n] = [d.int(1, 4), d.int(1, 4), d.int(1, 3), d.int(0, 2)];
      const second = n ? `(x+y)${n === 1 ? '' : `^{${n}}`}` : '';
      return { q: `$D$ 为 $0\\le x-y\\le${a}$，$0\\le x+y\\le${b}$，求 $\\iint_D(x-y)${m === 1 ? '' : `^{${m}}`}${second}\\,\\mathrm{d}A$`, a: fr(a ** (m + 1) * b ** (n + 1), 2 * (m + 1) * (n + 1)), note: '设 $u=x-y$，$v=x+y$，$\\mathrm{d}A=\\frac{1}{2}\\,\\mathrm{d}u\\,\\mathrm{d}v$' };
    }, 75),
  ]),
  group('mass-applications', '质量、质心与转动惯量', [
    quiz('plate-mass', '薄板的质量', NUMBER, 'number', (d) => {
      const [a, b, p, q] = [d.int(1, 4), d.int(1, 4), d.int(1, 5), d.int(0, 5)];
      return { q: `薄板占据 $0\\le x\\le${a}$，$0\\le y\\le${b}$，面密度为 $${sum([p, 'x'], [q, 'y'])}$，求质量`, a: fr(a * b * (p * a + q * b), 2), note: '$m=\\iint\\rho\\,\\mathrm{d}A$' };
    }, 50),
    quiz('half-disk-centroid', '半圆与半球的形心', '输入形心到直径（或底面）的距离，可以含 pi。', 'value', (d) => {
      const [R, isBall] = [d.int(1, 12), d.is()];
      return { q: `求半径为 ${R} 的均匀${isBall ? '半球体' : '半圆板'}的形心到${isBall ? '底面' : '直径'}的距离`, a: isBall ? fr(3 * R, 8) : overPi(4 * R, 3), note: '半圆板 $\\frac{4R}{3\\pi}$，半球体 $\\frac{3R}{8}$' };
    }, 50),
    quiz('moment-of-inertia', '转动惯量', NUMBER, 'number', (d) => {
      const [M, R] = [d.int(1, 9), d.int(1, 6)];
      const [name, factor, note] = d.pick<[string, [number, number], string]>([['圆盘绕中心轴', [1, 2], '$\\frac{1}{2}MR^2$'], ['圆环绕中心轴', [1, 1], '$MR^2$'], ['实心球绕直径', [2, 5], '$\\frac{2}{5}MR^2$'], ['圆盘绕直径', [1, 4], '$\\frac{1}{4}MR^2$']]);
      return { q: `均匀的${name}转动，质量为 ${M}，半径为 ${R}，求转动惯量`, a: fr(factor[0] * M * R * R, factor[1]), note: `$I=\\iint r^2\\rho\\,\\mathrm{d}A$，结果为 ${note}` };
    }, 40),
  ]),
  group('parameter-integrals', '含参变量的积分', [
    quiz('differentiate-parameter', '积分号下求导', IN_T, 'value', (d) => {
      const [n, a] = [d.int(1, 5), d.int(1, 4)];
      if (d.is()) return { q: `$t>0$，由 $\\int_0^{${INF}}e^{-tx}\\,\\mathrm{d}x=\\frac{1}{t}$，求 $\\int_0^{${INF}}${power('x', n)}e^{-tx}\\,\\mathrm{d}x$`, a: `\\frac{${factorial(n)}}{${power('t', n + 1)}}`, note: '对 $t$ 求导 $n$ 次，每次多一个 $-x$' };
      return { q: `$F(t)=\\int_0^1\\frac{x^t-x^{${a}}}{\\ln x}\\,\\mathrm{d}x$（$t>-1$），求 $F'(t)$`, a: '\\frac{1}{t+1}', note: '$\\frac{\\partial}{\\partial t}x^t=x^t\\ln x$，所以 $F\'(t)=\\int_0^1x^t\\,\\mathrm{d}x$' };
    }, 50),
    quiz('leibniz-rule', '上限也含参变量', IN_T, 'value', (d) => {
      const [a, n] = [d.int(1, 5), d.int(1, 3)];
      // F(t) is the integral of (ax + t)^... chosen so that the answer is a polynomial.
      return { q: `$F(t)=\\int_0^t(${sum([a, 'x'], [1, n === 1 ? 't' : `t^{${n}}`])})\\,\\mathrm{d}x$，求 $F'(t)$`, a: sum([a, 't'], [n + 1, power('t', n)]), note: '$F\'(t)=f(t,t)+\\int_0^tf_t\\,\\mathrm{d}x$' };
    }, 50),
  ]),
]);
