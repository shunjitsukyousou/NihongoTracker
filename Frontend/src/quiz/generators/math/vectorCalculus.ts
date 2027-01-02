import { group, NUMBER, quiz, VALUE } from '../quiz';
import { fr, piTimes, sum, surd, term, TRIPLES, type Dice } from '../tools';
import { claims, cross, dot, power, some, tuple, vector, VECTOR } from './write';

const PI = '输入精确值，可以含 pi。';
const field = (...parts: string[]) => `\\vec{F}=\\left(${parts.join(',\\;')}\\right)`;
const WORK = '\\int_C\\vec{F}\\cdot\\mathrm{d}\\vec{r}';
/** A closed curve with its area. */
function loop(d: Dice): [text: string, area: (k: number) => string] {
  const [r, a, b] = [d.int(1, 4), d.int(1, 5), d.int(1, 5)];
  return d.pick<[string, (k: number) => string]>([
    [`圆 $x^2+y^2=${r * r}$`, (k) => piTimes(k * r * r)],
    [`矩形 $0\\le x\\le${a}$，$0\\le y\\le${b}$ 的边界`, (k) => `${k * a * b}`],
    [`以 $(0,0)$、$(${a},0)$、$(0,${b})$ 为顶点的三角形的边界`, (k) => `${fr(k * a * b, 2)}`],
  ]);
}

export const vectorCalculus = group('vector-calculus', '向量微积分', [
  group('vector-fields', '向量场', [
    quiz('field-value', '向量场在一点的值', VECTOR, 'tuple', (d) => {
      const [a, b, c, x, y] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4), d.other(-3, 3), d.other(-3, 3)];
      return { q: `$${field(sum([a, 'x'], [b, 'y']), term(c, 'xy'))}$，求它在 $(${x},${y})$ 处的值`, a: tuple(a * x + b * y, c * x * y), note: '分别代入各分量' };
    }, 30),
    claims('vector-field-pictures', '向量场的图', [
      ['$(x,y)$ 的箭头都从原点指向外', true, '它平行于位置向量'],
      ['$(-y,x)$ 的箭头绕原点逆时针旋转', true, '它垂直于位置向量'],
      ['$(y,-x)$ 的箭头绕原点逆时针旋转', false, '它顺时针旋转'],
      ['$(-x,-y)$ 的箭头都指向原点', true, '与位置向量相反'],
      ['$(1,0)$ 的箭头长度处处相同', true, '它是常向量场'],
      ['$(x,0)$ 的箭头处处向右', false, '$x<0$ 时向左'],
      ['梯度场的箭头垂直于等值线', true, '指向增加最快的方向'],
      ['$\\frac{(x,y)}{x^2+y^2}$ 的长度随到原点的距离增大', false, '长度为 $\\frac{1}{r}$'],
    ], 25),
  ]),
  group('scalar-line-integrals', '第一型曲线积分', [
    quiz('line-integral-segment', '线段上的积分', NUMBER, 'number', (d) => {
      const [[x, y, r], p, q] = [d.pick(TRIPLES), d.other(-4, 4), d.int(-4, 4)];
      return { q: `$C$ 为从 $(0,0)$ 到 $(${x},${y})$ 的线段，求 $\\int_C(${sum([p, 'x'], [q, 'y'])})\\,\\mathrm{d}s$`, a: fr(r * (p * x + q * y), 2), note: '$\\mathrm{d}s=|\\vec{r}\\,\'(t)|\\,\\mathrm{d}t$，这里 $|\\vec{r}\\,\'|$ 为线段的长度' };
    }, 60),
    quiz('line-integral-circle', '圆上的积分', PI, 'value', (d) => {
      const [R, k, kind] = [d.int(1, 4), d.int(1, 5), d.int(0, 2)];
      const rule = [`${k}`, term(k, 'x^2'), sum([1, 'x'], [k, ''])][kind];
      return { q: `$C$ 为圆 $x^2+y^2=${R * R}$，求 $\\int_C${kind === 2 ? `(${rule})` : rule}\\,\\mathrm{d}s$`, a: piTimes(kind === 1 ? k * R ** 3 : 2 * k * R), note: '$\\mathrm{d}s=R\\,\\mathrm{d}\\theta$，并用对称性' };
    }, 50),
  ]),
  group('work-integrals', '功与第二型曲线积分', [
    quiz('work-on-segment', '沿线段的功', NUMBER, 'number', (d) => {
      const [a, b, c, e, x, y] = [d.int(-4, 4), d.other(-4, 4), d.other(-4, 4), d.int(-4, 4), d.other(-4, 4), d.other(-4, 4)];
      return { q: `$${field(sum([a, 'x'], [b, 'y']), sum([c, 'x'], [e, 'y']))}$，$C$ 为从 $(0,0)$ 到 $(${x},${y})$ 的线段，求 $${WORK}$`, a: fr(a * x * x + (b + c) * x * y + e * y * y, 2), note: '设 $\\vec{r}=(x_1t,y_1t)$，$0\\le t\\le1$' };
    }, 60),
    quiz('work-on-parabola', '沿抛物线的功', NUMBER, 'number', (d) => {
      const [b, c, n] = [d.other(-5, 5), d.other(-5, 5), d.int(2, 4)];
      return { q: `$${field(term(b, 'y'), term(c, 'x'))}$，$C$ 为 $y=${power('x', n)}$ 从 $(0,0)$ 到 $(1,1)$ 的一段，求 $${WORK}$`, a: fr(b, n + 1).plus(fr(c * n, n + 1)), note: '$\\int P\\,\\mathrm{d}x+Q\\,\\mathrm{d}y$，代入 $y=x^n$' };
    }, 60),
    quiz('work-on-circle', '沿圆的功', PI, 'value', (d) => {
      const [b, c, R] = [d.other(-5, 5), d.other(-5, 5), d.int(1, 4)];
      return { q: `$${field(term(b, 'y'), term(c, 'x'))}$，$C$ 为圆 $x^2+y^2=${R * R}$，逆时针方向，求 $${WORK}$`, a: piTimes((c - b) * R * R), note: '设 $x=R\\cos t$，$y=R\\sin t$' };
    }, 60),
  ]),
  group('conservative-fields', '势函数与路径无关', [
    quiz('conservative-value', '保守场的条件', '输入 k。', 'number', (d) => {
      const [a, b, n] = [d.other(-6, 6), d.other(-6, 6), d.int(1, 3)];
      const isSimple = d.is();
      return isSimple ? { q: `$${field(sum([a, 'x'], [b, 'y']), sum([1, 'kx'], [a, 'y^2']))}$ 是保守场，求 $k$`, a: b, note: '$P_y=Q_x$' } : { q: `$${field(term(b, `x${power('y', n + 1)}`), `kx^2${power('y', n)}`)}$ 是保守场，求 $k$`, a: fr(b * (n + 1), 2), note: '$P_y=Q_x$' };
    }, 40),
    quiz('potential-function', '求势函数', '输入势函数，不含常数。', 'value', (d) => {
      const [a, b, c] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4)];
      const f = sum([a, 'x^2y'], [b, 'x'], [c, 'y^2']);
      return { q: `$\\nabla f=\\left(${sum([2 * a, 'xy'], [b, ''])},\\;${sum([a, 'x^2'], [2 * c, 'y'])}\\right)$，$f(0,0)=0$，求 $f$`, a: f, note: '先对 $x$ 积分，再由 $f_y$ 定出只含 $y$ 的部分' };
    }, 60),
    quiz('work-by-potential', '用势函数求功', NUMBER, 'number', (d) => {
      const [a, b, p, q] = [d.other(-3, 3), d.other(-4, 4), some(d, 2, -3, 3), some(d, 2, -3, 3)];
      const f = ([x, y]: number[]) => a * x * x * y + b * y;
      return { q: `$\\vec{F}=\\nabla f$，$f=${sum([a, 'x^2y'], [b, 'y'])}$，$C$ 从 $(${p})$ 到 $(${q})$，求 $${WORK}$`, a: f(q) - f(p), note: '$f(\\text{终点})-f(\\text{起点})$' };
    }, 40),
    claims('conservative-facts', '保守场的性质', [
      ['保守场沿闭曲线的积分为 0', true, '起点与终点相同'],
      ['保守场的积分与路径无关', true, '只与端点有关'],
      ['每个向量场都有势函数', false, '$(-y,x)$ 没有'],
      ['在整个平面上 $P_y=Q_x$，则 $\\vec{F}$ 是保守场', true, '平面是单连通的'],
      ['$\\left(\\frac{-y}{x^2+y^2},\\frac{x}{x^2+y^2}\\right)$ 满足 $P_y=Q_x$，所以绕原点一圈的积分为 0', false, '积分为 $2\\pi$，原点不在定义域中'],
      ['$\\vec{F}=(x,y)$ 的一个势函数为 $\\frac{x^2+y^2}{2}$', true, '求梯度验证'],
      ['势函数是唯一的', false, '可以差一个常数'],
      ['$(y,x)$ 是保守场', true, '势函数为 $xy$'],
    ], 30),
  ]),
  group('divergence-curl', '散度与旋度', [
    quiz('divergence', '散度', NUMBER, 'number', (d) => {
      const [a, b, c, p] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4), some(d, 3, -3, 3)];
      const [x, y] = p;
      return { q: `$${field(term(a, 'x^2'), term(b, 'xy'), term(c, 'yz'))}$，求 $(${p})$ 处的 $\\nabla\\cdot\\vec{F}$`, a: 2 * a * x + b * x + c * y, note: '$P_x+Q_y+R_z$' };
    }, 40),
    quiz('curl', '旋度', VECTOR, 'tuple', (d) => {
      const [a, b, c, p] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4), some(d, 3, -3, 3)];
      const [x, y, z] = p;
      // P = a yz, Q = b xz, R = c xy.
      return { q: `$${field(term(a, 'yz'), term(b, 'xz'), term(c, 'xy'))}$，求 $(${p})$ 处的 $\\nabla\\times\\vec{F}$`, a: tuple((c - b) * x || 0, (a - c) * y || 0, (b - a) * z || 0), note: '$(R_y-Q_z,\\;P_z-R_x,\\;Q_x-P_y)$' };
    }, 60),
    claims('div-curl-facts', '散度与旋度的意义', [
      ['$\\nabla\\times(\\nabla f)=\\vec{0}$', true, '混合偏导数相等'],
      ['$\\nabla\\cdot(\\nabla\\times\\vec{F})=0$', true, '混合偏导数相消'],
      ['$\\nabla\\cdot(\\nabla f)=0$ 总成立', false, '它是拉普拉斯算子 $\\nabla^2f$'],
      ['散度是一个向量', false, '散度是数量，旋度是向量'],
      ['散度为正的点像一个源', true, '流出多于流入'],
      ['$(-y,x,0)$ 的旋度为 $(0,0,2)$', true, '$Q_x-P_y=2$'],
      ['$(x,y,z)$ 的散度为 1', false, '散度为 3'],
      ['$(x,y,z)$ 的旋度为零', true, '它是 $\\frac{r^2}{2}$ 的梯度'],
    ], 25),
  ]),
  group('greens-theorem', '格林公式', [
    quiz('green-constant', '用格林公式', PI, 'value', (d) => {
      const [a, b, c, e, [curve, area]] = [d.int(-4, 4), d.other(-5, 5), d.other(-5, 5), d.int(-4, 4), loop(d)];
      if (b === c) return { q: `$C$ 为${curve}，逆时针方向，求 $\\oint_C-y\\,\\mathrm{d}x+x\\,\\mathrm{d}y$`, a: area(2), note: '$Q_x-P_y=2$，所以是面积的 2 倍' };
      return { q: `$C$ 为${curve}，逆时针方向，求 $\\oint_C(${sum([a, 'x'], [b, 'y'])})\\,\\mathrm{d}x+(${sum([c, 'x'], [e, 'y'])})\\,\\mathrm{d}y$`, a: area(c - b), note: '$\\oint P\\,\\mathrm{d}x+Q\\,\\mathrm{d}y=\\iint(Q_x-P_y)\\,\\mathrm{d}A$' };
    }, 60),
    quiz('green-variable', '被积函数不是常数', NUMBER, 'number', (d) => {
      const [a, b, p, q] = [d.int(1, 3), d.int(1, 3), d.other(-4, 4), d.other(-4, 4)];
      return { q: `$C$ 为矩形 $0\\le x\\le${a}$，$0\\le y\\le${b}$ 的边界，逆时针方向，求 $\\oint_C${term(p, 'y^2')}\\,\\mathrm{d}x${q < 0 ? '' : '+'}${term(q, 'x^2')}\\,\\mathrm{d}y$`, a: q * a * a * b - p * b * b * a, note: '$\\iint(2qx-2py)\\,\\mathrm{d}A$' };
    }, 75),
  ]),
  group('plane-flux', '平面上的通量', [
    quiz('flux-closed', '流出闭曲线的通量', PI, 'value', (d) => {
      const [a, e, [curve, area]] = [d.int(1, 5), d.other(-4, 5), loop(d)];
      const k = a + e || a;
      const second = a + e ? e : 0;
      return { q: `$${field(sum([a, 'x'], [d.other(-5, 5), 'y']), sum([d.other(-5, 5), 'x'], [second, 'y']))}$，求它流出 ${curve} 的通量`, a: area(k), note: '$\\oint\\vec{F}\\cdot\\vec{n}\\,\\mathrm{d}s=\\iint(P_x+Q_y)\\,\\mathrm{d}A$' };
    }, 50),
    quiz('flux-segment', '穿过线段的通量', NUMBER, 'number', (d) => {
      const [p, q, x, y] = [d.other(-5, 5), d.other(-5, 5), d.int(1, 6), d.int(1, 6)];
      return { q: `常向量场 $\\vec{F}=(${p},${q})$ 穿过从 $(0,0)$ 到 $(${x},${y})$ 的线段，法向量在前进方向的右侧，求通量`, a: p * y - q * x, note: '$\\vec{n}\\,\\mathrm{d}s=(\\mathrm{d}y,-\\mathrm{d}x)$' };
    }, 40),
  ]),
  group('parametric-surfaces', '参数曲面与面积', [
    quiz('surface-patch-normal', '参数曲面的法向量', VECTOR, 'tuple', (d) => {
      const [u, v] = [vector(d, 3), vector(d, 3)];
      return { q: `在一点处 $\\vec{r}_u=(${u})$，$\\vec{r}_v=(${v})$，求 $\\vec{r}_u\\times\\vec{r}_v$`, a: tuple(...cross(u, v)), note: '它的长度是面积的倍数' };
    }, 50),
    quiz('plane-piece-area', '平面上一块的面积', VALUE, 'value', (d) => {
      const [a, b, x, y] = [d.other(-3, 3), d.int(-3, 3), d.int(1, 5), d.int(1, 5)];
      return { q: `求平面 $z=${sum([a, 'x'], [b, 'y'])}$ 在 $0\\le x\\le${x}$，$0\\le y\\le${y}$ 上方的部分的面积`, a: surd(x * y, 1 + a * a + b * b), note: '$\\mathrm{d}S=\\sqrt{1+z_x^2+z_y^2}\\,\\mathrm{d}A$' };
    }, 50),
    quiz('round-surface-area', '曲面的面积', PI, 'value', (d) => {
      const [R, h, kind] = [d.int(1, 6), d.int(1, 6), d.int(0, 2)];
      if (kind === 0) return { q: `求球面 $x^2+y^2+z^2=${R * R}$ 上 $z\\ge0$ 的部分的面积`, a: piTimes(2 * R * R), note: '$\\mathrm{d}S=R^2\\sin\\varphi\\,\\mathrm{d}\\varphi\\,\\mathrm{d}\\theta$' };
      if (kind === 1) return { q: `求柱面 $x^2+y^2=${R * R}$ 在 $0\\le z\\le${h}$ 之间的面积`, a: piTimes(2 * R * h), note: '$\\mathrm{d}S=R\\,\\mathrm{d}\\theta\\,\\mathrm{d}z$' };
      return { q: `求锥面 $z=\\sqrt{x^2+y^2}$ 在 $0\\le z\\le${h}$ 之间的面积`, a: `${surd(h * h, 2)}\\pi`, note: '$\\mathrm{d}S=\\sqrt{2}\\,\\mathrm{d}A$' };
    }, 45),
  ]),
  group('surface-integrals', '曲面积分与通量', [
    quiz('flux-through-sphere', '穿过球面与柱面的通量', PI, 'value', (d) => {
      const [R, k, h, kind] = [d.int(1, 4), d.int(1, 4), d.int(1, 5), d.int(0, 1)];
      const factor = k === 1 ? '' : k;
      if (kind) return { q: `求 $\\vec{F}=${factor}(x,y,z)$ 向外穿过球面 $x^2+y^2+z^2=${R * R}$ 的通量`, a: piTimes(4 * k * R ** 3), note: '$\\vec{F}\\cdot\\vec{n}=kR$，再乘以面积 $4\\pi R^2$' };
      return { q: `求 $\\vec{F}=${factor}(x,y,0)$ 向外穿过柱面 $x^2+y^2=${R * R}$（$0\\le z\\le${h}$）侧面的通量`, a: piTimes(2 * k * R * R * h), note: '$\\vec{F}\\cdot\\vec{n}=kR$，再乘以面积 $2\\pi Rh$' };
    }, 50),
    quiz('flux-through-graph', '穿过图象的通量', NUMBER, 'number', (d) => {
      const [f, a, b] = [vector(d, 3, -5, 5), d.int(-3, 3), d.other(-3, 3)];
      return { q: `求常向量场 $(${f})$ 向上穿过平面 $z=${sum([a, 'x'], [b, 'y'])}$ 在 $0\\le x\\le1$，$0\\le y\\le1$ 上方的部分的通量`, a: dot(f, [-a, -b, 1]), note: '$\\vec{n}\\,\\mathrm{d}S=(-z_x,-z_y,1)\\,\\mathrm{d}A$' };
    }, 50),
    quiz('surface-average', '球面上的积分', PI, 'value', (d) => {
      const [R, k] = [d.int(1, 3), d.int(1, 5)];
      return d.is() ? { q: `$S$ 为球面 $x^2+y^2+z^2=${R * R}$，求 $\\iint_S${term(k, 'z^2')}\\,\\mathrm{d}S$`, a: piTimes(4 * k * R ** 4, 3), note: '由对称性，$\\iint z^2=\\frac{1}{3}\\iint R^2$' } : { q: `$S$ 为球面 $x^2+y^2+z^2=${R * R}$，求 $\\iint_S(z+${k})\\,\\mathrm{d}S$`, a: piTimes(4 * k * R * R), note: '由对称性，$\\iint z\\,\\mathrm{d}S=0$' };
    }, 50),
  ]),
  group('divergence-theorem', '散度定理', [
    quiz('flux-by-divergence', '用散度定理求通量', PI, 'value', (d) => {
      const [a, b, c, R, h] = [d.int(1, 4), d.other(-3, 5), d.int(1, 4), d.int(1, 3), d.int(1, 5)];
      const k = a + b + c;
      const flow = `$${field(sum([a, 'x'], [d.other(-5, 5), 'yz']), sum([b, 'y'], [d.other(-5, 5), 'z']), sum([c, 'z'], [d.other(-5, 5), 'x']))}$，求它流出`;
      const note = '$\\iint\\vec{F}\\cdot\\vec{n}\\,\\mathrm{d}S=\\iiint\\nabla\\cdot\\vec{F}\\,\\mathrm{d}V$';
      const kind = d.int(0, 2);
      if (kind === 0) return { q: `${flow}球面 $x^2+y^2+z^2=${R * R}$ 的通量`, a: piTimes(4 * k * R ** 3, 3), note };
      if (kind === 1) return { q: `${flow}棱长为 ${R} 的正方体表面的通量`, a: k * R ** 3, note };
      return { q: `${flow}圆柱 $x^2+y^2\\le${R * R}$，$0\\le z\\le${h}$ 的表面的通量`, a: piTimes(k * R * R * h), note };
    }, 60),
    quiz('flux-variable-divergence', '散度不是常数', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4)];
      return { q: `$${field(term(a, 'x^2'), term(b, 'y^2'), term(c, 'z^2'))}$，求它流出正方体 $0\\le x,y,z\\le1$ 表面的通量`, a: a + b + c, note: '$\\iiint(2ax+2by+2cz)\\,\\mathrm{d}V$，每项的平均值为系数的一半' };
    }, 50),
    claims('divergence-facts', '散度定理的意义', [
      ['散度处处为 0 的场，流出闭曲面的通量为 0', true, '闭曲面内部都在定义域中'],
      ['旋度场 $\\nabla\\times\\vec{F}$ 流出闭曲面的通量为 0', true, '$\\nabla\\cdot(\\nabla\\times\\vec{F})=0$'],
      ['$\\iint(x,y,z)\\cdot\\vec{n}\\,\\mathrm{d}S$ 等于体积的 3 倍', true, '散度为 3'],
      ['$\\frac{(x,y,z)}{r^3}$ 流出以原点为中心的球面的通量为 0', false, '通量为 $4\\pi$，原点不在定义域中'],
      ['散度定理可以直接用于不封闭的曲面', false, '要先补成闭曲面'],
      ['常向量场流出闭曲面的通量为 0', true, '散度为 0'],
      ['散度定理中的法向量向外', true, '向内时变号'],
    ], 30),
  ]),
  group('stokes-theorem', '斯托克斯公式', [
    quiz('stokes-disk', '沿圆的环流量', PI, 'value', (d) => {
      const [a, b, R, h] = [d.other(-5, 5), d.other(-5, 5), d.int(1, 4), d.int(0, 5)];
      const c = d.other(-5, 5);
      return { q: `$${field(term(a, 'y'), term(b, 'x'), term(c, 'xy'))}$，$C$ 为平面 $z=${h}$ 上的圆 $x^2+y^2=${R * R}$，从上面看为逆时针方向，求 $\\oint_C\\vec{F}\\cdot\\mathrm{d}\\vec{r}$`, a: piTimes((b - a) * R * R), note: '$\\iint(\\nabla\\times\\vec{F})\\cdot\\vec{n}\\,\\mathrm{d}S$，$\\vec{n}=(0,0,1)$，只用旋度的第三个分量' };
    }, 60),
    quiz('stokes-constant-curl', '常旋度', VALUE, 'value', (d) => {
      const [w, n, S] = [vector(d, 3, -4, 4), d.pick([[1, 2, 2], [2, 1, 2], [2, 2, 1], [2, 3, 6], [6, 2, 3]]), d.int(1, 9)];
      return { q: `$\\nabla\\times\\vec{F}=(${w})$，$C$ 在一个平面上，围成的面积为 ${S}，法向量与 $(${n})$ 同向，求 $\\oint_C\\vec{F}\\cdot\\mathrm{d}\\vec{r}$`, a: fr(S * dot(w, n), Math.sqrt(dot(n, n))), note: '旋度点乘单位法向量，再乘以面积' };
    }, 50),
    claims('stokes-facts', '斯托克斯公式的意义', [
      ['有相同边界的两个曲面，旋度的通量相同（方向一致时）', true, '都等于边界上的环流量'],
      ['格林公式是斯托克斯公式在平面上的情形', true, '$\\vec{n}=(0,0,1)$'],
      ['旋度为零的场沿球面上的每条闭曲线的环流量为 0', true, '右边的积分为 0'],
      ['边界的方向与法向量由右手法则联系', true, '拇指指向法向量'],
      ['闭曲面没有边界，所以旋度的通量为 0', true, '左边没有曲线'],
      ['斯托克斯公式把曲面积分化为三重积分', false, '那是散度定理'],
      ['改变法向量的方向，环流量不变号', false, '边界的方向也要改变'],
    ], 30),
  ]),
  group('vector-identities', '向量恒等式与拉普拉斯算子', [
    quiz('laplacian', '拉普拉斯算子', NUMBER, 'number', (d) => {
      const [a, b, c, n, p] = [d.other(-4, 4), d.other(-4, 4), d.other(-4, 4), d.int(2, 3), some(d, 3, -2, 2)];
      return { q: `$f=${sum([a, power('x', n)], [b, 'y^2'], [c, 'z^2'])}$，求 $(${p})$ 处的 $\\nabla^2f$`, a: (n === 2 ? 2 * a : 6 * a * p[0]) + 2 * b + 2 * c, note: '$f_{xx}+f_{yy}+f_{zz}$' };
    }, 35),
    quiz('harmonic-value', '调和函数', '输入 k。', 'number', (d) => {
      const [a, b] = [d.other(-5, 5), d.other(-5, 5)];
      return d.is() ? { q: `$${sum([a, 'x^2'], [b, 'y^2'], [1, 'kz^2'])}$ 是调和函数，求 $k$`, a: -a - b, note: '$\\nabla^2f=0$' } : { q: `$${sum([a, 'x^3'], [1, 'kxy^2'])}$ 是平面上的调和函数，求 $k$`, a: -3 * a, note: '$6ax+2kx=0$' };
    }, 35),
    claims('vector-identity-facts', '恒等式', [
      ['$\\nabla\\cdot(f\\vec{F})=f\\,\\nabla\\cdot\\vec{F}+\\nabla f\\cdot\\vec{F}$', true, '乘积法则'],
      ['$\\nabla\\times(f\\vec{F})=f\\,\\nabla\\times\\vec{F}+\\nabla f\\times\\vec{F}$', true, '乘积法则'],
      ['$\\nabla\\times(\\nabla\\times\\vec{F})=\\nabla(\\nabla\\cdot\\vec{F})-\\nabla^2\\vec{F}$', true, '与 $\\vec{a}\\times(\\vec{b}\\times\\vec{c})$ 的公式对应'],
      ['$\\vec{a}\\times(\\vec{b}\\times\\vec{c})=\\vec{b}(\\vec{a}\\cdot\\vec{c})-\\vec{c}(\\vec{a}\\cdot\\vec{b})$', true, '二重向量积'],
      ['$\\nabla\\cdot(\\vec{F}\\times\\vec{G})=\\vec{F}\\cdot(\\nabla\\times\\vec{G})+\\vec{G}\\cdot(\\nabla\\times\\vec{F})$', false, '第一项是负号'],
      ['$\\frac{1}{r}$ 在原点以外是空间中的调和函数', true, '$\\nabla^2\\frac{1}{r}=0$'],
      ['$\\ln r$ 在原点以外是空间中的调和函数', false, '它在平面上是调和函数'],
      ['$\\nabla r=\\frac{\\vec{r}}{r}$', true, '指向外的单位向量'],
    ], 40),
  ]),
  group('index-notation', '指标记号', [
    quiz('index-value', '指标的求和', NUMBER, 'number', (d) => {
      const [a, b] = [some(d, 3, -4, 4), some(d, 3, -4, 4)];
      const [text, value, note] = d.pick<[string, number, string]>([
        ['a_ib_i', dot(a, b), '重复的指标求和，即数量积'], ['\\delta_{ij}a_ib_j', dot(a, b), '$\\delta_{ij}$ 把 $j$ 换成 $i$'], ['\\varepsilon_{1jk}a_jb_k', cross(a, b)[0], '向量积的第一个分量'],
        ['\\varepsilon_{3jk}a_jb_k', cross(a, b)[2], '向量积的第三个分量'], ['a_ia_i', dot(a, a), '长度的平方'],
      ]);
      return { q: `$a=(${a})$，$b=(${b})$，重复的指标从 1 到 3 求和，求 $${text}$`, a: value, note };
    }, 40),
    quiz('index-constant', '克罗内克与列维-奇维塔记号', NUMBER, 'number', (d) => {
      const places = d.shuffled([1, 2, 3]);
      if (d.is()) places[d.int(0, 2)] = d.int(1, 3);
      const [i, j, k] = places;
      const sign = ((i - j) * (j - k) * (k - i)) / 2;
      const [text, a, note] = d.is(0.7) ? [`\\varepsilon_{${places.join('')}}`, sign, '偶排列为 1，奇排列为 $-1$，有重复时为 0'] as const
        : d.pick([['\\delta_{ii}', 3, '$1+1+1$'], ['\\varepsilon_{ijk}\\varepsilon_{ijk}', 6, '6 个排列，每个的平方为 1'], ['\\delta_{ij}\\delta_{ij}', 3, '只有 $i=j$ 的三项'], ['\\varepsilon_{ijk}\\delta_{ij}', 0, '$i=j$ 时 $\\varepsilon$ 为 0']] as const);
      return { q: `重复的指标从 1 到 3 求和，求 $${text}$`, a: a || 0, note };
    }, 25),
    claims('index-facts', '指标记号的规则', [
      ['$\\varepsilon_{ijk}=\\varepsilon_{jki}$', true, '轮换不改变符号'],
      ['$\\varepsilon_{ijk}=\\varepsilon_{jik}$', false, '交换两个指标时变号'],
      ['$\\varepsilon_{ijk}\\varepsilon_{ilm}=\\delta_{jl}\\delta_{km}-\\delta_{jm}\\delta_{kl}$', true, '最常用的恒等式'],
      ['$(\\nabla\\times\\vec{F})_i=\\varepsilon_{ijk}\\partial_jF_k$', true, '与向量积相同'],
      ['$\\partial_iF_i$ 是旋度', false, '它是散度'],
      ['$a_ib_ic_i$ 是合法的写法', false, '一个指标最多出现两次'],
      ['$(AB)_{ij}=A_{ik}B_{kj}$', true, '对 $k$ 求和'],
      ['$\\partial_i\\partial_if=\\nabla^2f$', true, '二阶偏导数之和'],
    ], 25),
  ]),
  group('curvilinear-operators', '其他坐标中的梯度、散度与旋度', [
    quiz('radial-laplacian', '只与 r 有关的函数', '输入 r 的表达式。', 'value', (d) => {
      const [n, isPlane] = [d.int(1, 5), d.is()];
      const k = isPlane ? n * n : n * (n + 1);
      const rest = n - 2;
      const answer = rest < 0 ? `\\frac{${k}}{r}` : rest === 0 ? `${k}` : `${k === 1 ? '' : k}${power('r', rest)}`;
      return { q: `在${isPlane ? '平面上，$r=\\sqrt{x^2+y^2}$' : '空间中，$r=\\sqrt{x^2+y^2+z^2}$'}，求 $\\nabla^2(${power('r', n)})$`, a: answer, note: isPlane ? '$\\frac{1}{r}(rf\')\'$' : '$\\frac{1}{r^2}(r^2f\')\'$' };
    }, 50),
    quiz('radial-divergence', '径向场的散度', '输入 r 的表达式。', 'value', (d) => {
      const [n, isPlane] = [d.int(0, 4), d.is()];
      const k = n + (isPlane ? 1 : 2);
      return { q: `求${isPlane ? '平面' : '空间'}中径向场 $\\vec{F}=${n ? power('r', n) : '3'}\\,\\hat{r}$ 的散度`, a: n ? `${k}${n === 1 ? '' : power('r', n - 1)}` : `\\frac{${3 * k}}{r}`, note: isPlane ? '$\\frac{1}{r}(rF_r)\'$' : '$\\frac{1}{r^2}(r^2F_r)\'$' };
    }, 45),
    claims('curvilinear-facts', '标度因子', [
      ['极坐标中 $\\nabla f=f_r\\hat{r}+\\frac{1}{r}f_{\\theta}\\hat{\\theta}$', true, '沿 $\\theta$ 方向走的距离为 $r\\,\\mathrm{d}\\theta$'],
      ['极坐标中 $\\nabla f=f_r\\hat{r}+f_{\\theta}\\hat{\\theta}$', false, '第二项缺少 $\\frac{1}{r}$'],
      ['空间中 $\\frac{\\hat{r}}{r^2}$ 在原点以外散度为 0', true, '$r^2F_r$ 为常数'],
      ['平面上 $\\frac{\\hat{r}}{r}$ 在原点以外散度为 0', true, '$rF_r$ 为常数'],
      ['$\\hat{r}$ 是常向量', false, '它的方向随点改变'],
      ['径向场 $f(r)\\hat{r}$ 的旋度为零', true, '它是保守场'],
      ['柱坐标的体积元为 $\\mathrm{d}r\\,\\mathrm{d}\\theta\\,\\mathrm{d}z$', false, '要乘以 $r$'],
    ], 30),
  ]),
  claims('conservation-laws', '连续性方程与麦克斯韦方程组', [
    ['$\\rho_t+\\nabla\\cdot(\\rho\\vec{v})=0$ 表示质量守恒', true, '流出的质量等于减少的质量'],
    ['不可压缩流体满足 $\\nabla\\cdot\\vec{v}=0$', true, '密度不变'],
    ['$\\nabla\\cdot\\vec{B}=0$ 说明没有磁单极', true, '穿过闭曲面的磁通量为 0'],
    ['$\\nabla\\cdot\\vec{E}=0$ 在有电荷的地方也成立', false, '$\\nabla\\cdot\\vec{E}=\\frac{\\rho}{\\varepsilon_0}$'],
    ['$\\nabla\\times\\vec{E}=-\\frac{\\partial\\vec{B}}{\\partial t}$ 是法拉第定律', true, '变化的磁场产生电场'],
    ['静电场是保守场', true, '$\\nabla\\times\\vec{E}=\\vec{0}$'],
    ['高斯定律由微分形式到积分形式用斯托克斯公式', false, '用散度定理'],
    ['安培定律由微分形式到积分形式用斯托克斯公式', true, '它含旋度'],
    ['真空中，$\\vec{E}$ 的每个分量满足波动方程', true, '对旋度方程再求旋度'],
    ['热流的方向与温度梯度相同', false, '$\\vec{q}=-k\\nabla T$，从热到冷'],
  ], 35),
]);
