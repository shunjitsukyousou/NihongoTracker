import { group, NUMBER, POINT, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, gcd, open, piTimes, root, rootOf, signed, squareParts, sum, surd, TRIPLES } from '../tools';
import { claims, cross, det3, dot, EQUATION, from, tuple, VECTOR, vector, some } from './write';

const DEGREES = '输入角度（度）。';
const PI = '输入精确值，可以含 pi。';

export const planeGeometry = group('plane-geometry', '平面与立体几何', [
  group('angles-lines', '角与平行线', [
    quiz('complement-supplement', '余角与补角', DEGREES, 'number', (d) => {
      const [angle, isRight] = [d.int(5, 85), d.is()];
      return { q: `求 $${angle}^\\circ$ 的${isRight ? '余角' : '补角'}`, a: (isRight ? 90 : 180) - angle, note: '互余的两角之和为 $90^\\circ$，互补的两角之和为 $180^\\circ$' };
    }, 15),
    quiz('parallel-angles', '平行线与角', '输入 x。', 'number', (d) => {
      const [x, a, b] = [d.int(5, 30), d.int(2, 4), d.int(1, 3)];
      const [kind, areEqual] = d.pick<[string, boolean]>([['同位角', true], ['内错角', true], ['同旁内角', false]]);
      const first = a * x + 10;
      const rest = (areEqual ? first : 180 - first) - b * x;
      return { q: `两条平行线被第三条直线所截，一对${kind}为 $(${sum([a, 'x'], [10, ''])})^\\circ$ 与 $(${sum([b, 'x'], [rest, ''])})^\\circ$，求 $x$`, a: x, note: '同位角相等，内错角相等，同旁内角互补' };
    }, 45),
    quiz('clock-angle', '钟面角', DEGREES, 'number', (d) => {
      const [hour, minute] = [d.int(1, 12), d.int(0, 5) * 10];
      const apart = Math.abs(30 * (hour % 12) - 5.5 * minute);
      return { q: `${hour} 点 ${minute} 分，时针与分针的夹角是多少度（不大于 $180^\\circ$）？`, a: Math.min(apart, 360 - apart), note: '分针每分钟转 $6^\\circ$，时针每分钟转 $0.5^\\circ$' };
    }, 45),
  ]),
  group('triangles', '三角形', [
    quiz('triangle-third-angle', '内角和', DEGREES, 'number', (d) => {
      const [a, b] = [d.int(20, 85), d.int(20, 85)];
      return { q: `三角形的两个内角为 $${a}^\\circ$ 与 $${b}^\\circ$，求第三个内角`, a: 180 - a - b, note: '内角和为 $180^\\circ$' };
    }, 15),
    quiz('exterior-angle', '外角', DEGREES, 'number', (d) => {
      const [a, b] = [d.int(20, 85), d.int(20, 85)];
      return { q: `$\\triangle ABC$ 中，$A=${a}^\\circ$，顶点 $C$ 处的外角为 $${a + b}^\\circ$，求 $B$`, a: b, note: '外角等于不相邻的两个内角之和' };
    }, 20),
    quiz('isosceles-angles', '等腰三角形的角', DEGREES, 'number', (d) => {
      const [angle, isTop] = [d.int(10, 85) * 2, d.is()];
      if (isTop) return { q: `等腰三角形的顶角为 $${angle}^\\circ$，求底角`, a: (180 - angle) / 2, note: '两个底角相等' };
      return { q: `等腰三角形的底角为 $${angle / 2}^\\circ$，求顶角`, a: 180 - angle, note: '两个底角相等' };
    }, 20),
    quiz('incenter-angle', '内心与角', DEGREES, 'number', (d) => {
      const A = d.int(10, 80) * 2;
      return { q: `$I$ 是 $\\triangle ABC$ 的内心，$A=${A}^\\circ$，求 $\\angle BIC$`, a: 90 + A / 2, note: '$\\angle BIC=180^\\circ-\\frac{B+C}{2}=90^\\circ+\\frac{A}{2}$' };
    }, 40),
    quiz('centroid-ratio', '重心分中线', NUMBER, 'number', (d) => {
      const [m, isLong] = [d.int(2, 20) * 3, d.is()];
      return { q: `$AD$ 是 $\\triangle ABC$ 的中线，$G$ 是重心，$AD=${m}$，求 $${isLong ? 'AG' : 'GD'}$`, a: isLong ? (2 * m) / 3 : m / 3, note: '$AG:GD=2:1$' };
    }, 20),
    quiz('third-side-range', '第三边的范围', '输入 c 的取值范围。', 'set', (d) => {
      const [a, b] = [d.int(2, 15), d.int(2, 15)];
      return { q: `三角形的两边长为 ${a} 与 ${b}，求第三边 $c$ 的取值范围`, a: open(Math.abs(a - b), a + b), note: '$|a-b|<c<a+b$' };
    }, 25),
  ]),
  claims('congruence', '全等三角形', [
    ['三边分别相等的两个三角形全等', true, '边边边'],
    ['两边及其夹角分别相等的两个三角形全等', true, '边角边'],
    ['两边及其中一边的对角分别相等的两个三角形一定全等', false, '可能有两个不同的三角形'],
    ['三个角分别相等的两个三角形一定全等', false, '它们只是相似'],
    ['两角及其夹边分别相等的两个三角形全等', true, '角边角'],
    ['两角及其中一角的对边分别相等的两个三角形全等', true, '角角边。第三个角也相等'],
    ['斜边与一条直角边分别相等的两个直角三角形全等', true, '由勾股定理，第三边也相等'],
    ['面积相等的两个三角形一定全等', false, '底与高可以不同'],
    ['全等三角形的对应中线相等', true, '对应的部分都相等'],
    ['周长相等的两个等边三角形全等', true, '边长都是周长的三分之一'],
  ]),
  group('similarity', '相似三角形', [
    quiz('similar-side', '对应边成比例', NUMBER, 'number', (d) => {
      const [a, b, k] = [d.int(2, 12), d.int(2, 12), d.int(2, 12)];
      return { q: `$\\triangle ABC\\sim\\triangle DEF$，$AB=${a}$，$BC=${b}$，$DE=${k}$，求 $EF$`, a: fr(b * k, a), note: '$\\frac{AB}{DE}=\\frac{BC}{EF}$' };
    }),
    quiz('similar-area', '相似与面积', NUMBER, 'number', (d) => {
      const [a, b, k] = [d.int(1, 6), d.other(1, 7), d.int(1, 5)];
      return { q: `两个相似三角形的对应边之比为 $${a}:${b}$，较前的三角形面积为 ${a * a * k}，求另一个的面积`, a: b * b * k, note: '面积之比是边长之比的平方' };
    }),
    quiz('parallel-cut', '平行线截三角形', NUMBER, 'number', (d) => {
      const [AD, DB, BC] = [d.int(1, 9), d.int(1, 9), d.int(2, 20)];
      return { q: `$D$、$E$ 分别在 $AB$、$AC$ 上，$DE\\parallel BC$，$AD=${AD}$，$DB=${DB}$，$BC=${BC}$，求 $DE$`, a: fr(AD * BC, AD + DB), note: '$\\frac{DE}{BC}=\\frac{AD}{AB}$，其中 $AB=AD+DB$' };
    }, 40),
    quiz('altitude-on-hypotenuse', '斜边上的高', VALUE, 'value', (d) => {
      const [p, q, isHeight] = [d.int(1, 12), d.int(1, 12), d.is()];
      return { q: `直角三角形斜边上的高把斜边分成 ${p} 与 ${q} 两段，求${isHeight ? '这条高' : `与长为 ${p} 的一段相邻的直角边`}`, a: isHeight ? root(p * q) : root(p * (p + q)), note: '$h^2=pq$，$a^2=p(p+q)$' };
    }, 40),
  ]),
  group('pythagoras', '勾股定理', [
    quiz('find-hypotenuse', '求斜边', VALUE, 'value', (d) => {
      const [a, b] = [d.int(1, 12), d.int(1, 12)];
      return { q: `直角三角形的两条直角边为 ${a} 与 ${b}，求斜边`, a: root(a * a + b * b), note: '$c^2=a^2+b^2$' };
    }),
    quiz('find-leg', '求直角边', VALUE, 'value', (d) => {
      const [a, c] = d.several(2, 1, 15);
      return { q: `直角三角形的斜边为 ${c}，一条直角边为 ${a}，求另一条直角边`, a: root(c * c - a * a), note: '$b^2=c^2-a^2$' };
    }),
    quiz('right-angle-check', '判断直角三角形', YES_NO, 'word', (d) => {
      const [[a, b, c], k, off] = [d.pick(TRIPLES), d.int(1, 3), d.is() ? 0 : d.pick([-1, 1])];
      return { q: `边长为 ${a * k}、${b * k}、${c * k + off} 的三角形是直角三角形吗？`, a: yes(!off), note: '检验最长边的平方是否等于另两边的平方和' };
    }, 30),
    quiz('equilateral-height', '等边三角形的高', VALUE, 'value', (d) => {
      const a = d.int(1, 20);
      return { q: `求边长为 ${a} 的等边三角形的高`, a: surd(fr(a, 2), 3), note: '$h=\\frac{\\sqrt{3}}{2}a$' };
    }, 20),
  ]),
  group('quadrilaterals', '四边形与多边形', [
    quiz('polygon-angle-sum', '多边形的内角和', DEGREES, 'number', (d) => {
      const n = d.int(4, 15);
      return { q: `求 ${n} 边形的内角和`, a: (n - 2) * 180, note: '$(n-2)\\cdot180^\\circ$' };
    }, 20),
    quiz('regular-polygon-angle', '正多边形', NUMBER, 'number', (d) => {
      const [n, asksAngle] = [d.pick([3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20]), d.is()];
      const angle = 180 - 360 / n;
      return asksAngle ? { q: `正 ${n} 边形的每个内角是多少度？`, a: angle, note: '外角和为 $360^\\circ$，内角等于 $180^\\circ-\\frac{360^\\circ}{n}$' }
        : { q: `正多边形的每个内角为 $${angle}^\\circ$，它有几条边？`, a: n, note: '每个外角为 $\\frac{360^\\circ}{n}$' };
    }),
    quiz('polygon-diagonals', '对角线的条数', NUMBER, 'number', (d) => {
      const n = d.int(4, 15);
      return { q: `${n} 边形有几条对角线？`, a: (n * (n - 3)) / 2, note: '$\\frac{n(n-3)}{2}$' };
    }, 20),
    quiz('rhombus-side', '菱形的边长', VALUE, 'value', (d) => {
      const [p, q] = [d.int(1, 9), d.int(1, 9)];
      return { q: `菱形的对角线长为 ${2 * p} 与 ${2 * q}，求边长`, a: root(p * p + q * q), note: '对角线互相垂直平分' };
    }),
    claims('quadrilateral-facts', '特殊的四边形', [
      ['对角线互相平分的四边形是平行四边形', true, '两组三角形全等'],
      ['对角线相等的四边形一定是矩形', false, '等腰梯形的对角线也相等'],
      ['对角线相等的平行四边形是矩形', true, '由此得到直角'],
      ['对角线互相垂直的四边形一定是菱形', false, '对角线还要互相平分'],
      ['正方形是菱形', true, '四条边相等'],
      ['一组对边平行、另一组对边相等的四边形一定是平行四边形', false, '等腰梯形是反例'],
      ['平行四边形的对角相等', true, '邻角互补'],
      ['四条边相等的四边形一定是正方形', false, '它是菱形，角不一定是直角'],
    ], 30),
  ]),
  group('circle-geometry', '圆的性质', [
    quiz('inscribed-angle', '圆周角与圆心角', DEGREES, 'number', (d) => {
      const [angle, isCenter] = [d.int(10, 85), d.is()];
      return { q: `同弧所对的${isCenter ? '圆心角' : '圆周角'}为 $${isCenter ? 2 * angle : angle}^\\circ$，求${isCenter ? '圆周角' : '圆心角'}`, a: isCenter ? angle : 2 * angle, note: '圆周角是同弧所对圆心角的一半' };
    }, 20),
    quiz('cyclic-quadrilateral', '圆内接四边形', DEGREES, 'number', (d) => {
      const A = d.int(40, 140);
      return { q: `四边形 $ABCD$ 内接于圆，$A=${A}^\\circ$，求 $C$`, a: 180 - A, note: '对角互补' };
    }, 15),
    quiz('chord-from-distance', '弦长', VALUE, 'value', (d) => {
      const [h, r] = d.several(2, 1, 13);
      return { q: `圆的半径为 ${r}，圆心到弦的距离为 ${h}，求弦长`, a: surd(2, r * r - h * h), note: '$2\\sqrt{r^2-d^2}$' };
    }, 40),
    quiz('tangent-length', '切线长', VALUE, 'value', (d) => {
      const [r, far] = d.several(2, 1, 15);
      return { q: `圆的半径为 ${r}，点 $P$ 到圆心的距离为 ${far}，求从 $P$ 到圆的切线长`, a: root(far * far - r * r), note: '切线垂直于过切点的半径' };
    }, 40),
    quiz('crossing-chords', '相交弦', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.int(1, 12), d.int(1, 12), d.int(1, 12)];
      return { q: `圆内两弦 $AB$、$CD$ 交于 $P$，$PA=${a}$，$PB=${b}$，$PC=${c}$，求 $PD$`, a: fr(a * b, c), note: '$PA\\cdot PB=PC\\cdot PD$' };
    }, 30),
  ]),
  group('area', '周长与面积', [
    quiz('trapezoid-area', '梯形的面积', NUMBER, 'number', (d) => {
      const [a, b, h] = [d.int(2, 15), d.int(2, 15), d.int(1, 12)];
      return { q: `梯形的两底为 ${a} 与 ${b}，高为 ${h}，求面积`, a: fr((a + b) * h, 2), note: '$S=\\frac{(a+b)h}{2}$' };
    }, 20),
    quiz('triangle-base-height', '三角形的面积', NUMBER, 'number', (d) => {
      const [b, h, isBack] = [d.int(2, 20), d.int(2, 12), d.is()];
      return isBack ? { q: `三角形的面积为 $${fr(b * h, 2)}$，底为 ${b}，求高`, a: h, note: '$S=\\frac{1}{2}bh$' } : { q: `三角形的底为 ${b}，高为 ${h}，求面积`, a: fr(b * h, 2), note: '$S=\\frac{1}{2}bh$' };
    }, 20),
    quiz('disk-ring-area', '圆与圆环的面积', PI, 'value', (d) => {
      const [r, R] = d.several(2, 1, 12);
      return d.is(0.3) ? { q: `圆的周长为 $${piTimes(2 * R)}$，求面积`, a: piTimes(R * R), note: '先由 $2\\pi r$ 求半径，$S=\\pi r^2$' } : { q: `两个同心圆的半径为 ${r} 与 ${R}，求圆环的面积`, a: piTimes(R * R - r * r), note: '$\\pi(R^2-r^2)$' };
    }),
    quiz('equilateral-area', '等边三角形的面积', VALUE, 'value', (d) => {
      const a = d.int(1, 20);
      return { q: `求边长为 ${a} 的等边三角形的面积`, a: surd(fr(a * a, 4), 3), note: '$\\frac{\\sqrt{3}}{4}a^2$' };
    }, 20),
  ]),
  group('solids', '立体的表面积与体积', [
    quiz('cylinder-cone-volume', '圆柱与圆锥的体积', PI, 'value', (d) => {
      const [r, h, isCone] = [d.int(1, 9), d.int(1, 12), d.is()];
      return { q: `${isCone ? '圆锥' : '圆柱'}的底面半径为 ${r}，高为 ${h}，求体积`, a: piTimes(r * r * h, isCone ? 3 : 1), note: '圆柱 $\\pi r^2h$，圆锥 $\\frac{1}{3}\\pi r^2h$' };
    }, 25),
    quiz('cone-surface', '圆锥的表面积', PI, 'value', (d) => {
      const [[a, b, c], isSide] = [d.pick(TRIPLES), d.is()];
      const [r, h] = d.is() ? [a, b] : [b, a];
      return { q: `圆锥的底面半径为 ${r}，高为 ${h}，求${isSide ? '侧' : '表'}面积`, a: piTimes(r * c + (isSide ? 0 : r * r)), note: '母线 $l=\\sqrt{r^2+h^2}$，侧面积 $\\pi rl$，表面积再加上底面' };
    }, 50),
    quiz('sphere', '球', PI, 'value', (d) => {
      const [r, isVolume] = [d.int(1, 9), d.is()];
      return { q: `球的半径为 ${r}，求${isVolume ? '体积' : '表面积'}`, a: isVolume ? piTimes(4 * r ** 3, 3) : piTimes(4 * r * r), note: '$V=\\frac{4}{3}\\pi r^3$，$S=4\\pi r^2$' };
    }, 20),
    quiz('pyramid-volume', '棱锥的体积', NUMBER, 'number', (d) => {
      const [a, b, h] = [d.int(1, 9), d.int(1, 9), d.int(1, 12)];
      return { q: `棱锥的底面是 ${a} 乘 ${b} 的矩形，高为 ${h}，求体积`, a: fr(a * b * h, 3), note: '$V=\\frac{1}{3}Sh$' };
    }, 20),
    quiz('solid-scale', '放大后的体积', NUMBER, 'number', (d) => {
      const [k, v, isArea] = [d.int(2, 5), d.int(1, 12), d.is()];
      return { q: `把一个立体的各边放大到 ${k} 倍，原来的${isArea ? '表面积' : '体积'}为 ${v}，求放大后的${isArea ? '表面积' : '体积'}`, a: v * k ** (isArea ? 2 : 3), note: '面积乘以 $k^2$，体积乘以 $k^3$' };
    }, 20),
  ]),
  group('space-geometry', '空间中的直线与平面', [
    quiz('box-diagonal', '长方体的对角线', VALUE, 'value', (d) => {
      const [a, b, c] = [d.int(1, 9), d.int(1, 9), d.int(1, 9)];
      return { q: `长方体的三条棱长为 ${a}、${b}、${c}，求体对角线的长`, a: root(a * a + b * b + c * c), note: '$\\sqrt{a^2+b^2+c^2}$' };
    }),
    quiz('pyramid-height', '正四棱锥的高', VALUE, 'value', (d) => {
      const a = d.int(1, 5) * 2;
      const edge = d.int(a, a + 6);
      return { q: `正四棱锥的底面边长为 ${a}，侧棱长为 ${edge}，求高`, a: root(edge * edge - (a * a) / 2), note: '顶点在底面上的射影是底面的中心，它到顶点的距离为 $\\frac{\\sqrt{2}}{2}a$' };
    }, 60),
    claims('lines-planes-facts', '位置关系', [
      ['垂直于同一条直线的两条直线一定平行', false, '在空间中，它们可以相交或异面'],
      ['垂直于同一个平面的两条直线平行', true, '线面垂直的性质'],
      ['平行于同一个平面的两条直线一定平行', false, '它们可以相交或异面'],
      ['平行于同一条直线的两条直线平行', true, '平行的传递性'],
      ['垂直于同一条直线的两个平面平行', true, '这条直线是它们公共的法线'],
      ['垂直于同一个平面的两个平面一定平行', false, '墙角的两面墙相交'],
      ['若直线垂直于平面内的两条相交直线，则它垂直于这个平面', true, '线面垂直的判定'],
      ['若直线垂直于平面内的两条平行直线，则它垂直于这个平面', false, '两条直线必须相交'],
      ['不相交的两条直线一定平行', false, '它们可以异面'],
      ['过直线外一点，有且只有一条直线与它平行', true, '平行公理'],
    ]),
  ]),
]);

export const moreConics = group('lines-and-curves', '直线、圆锥曲线与参数方程', [
  group('line-conic', '直线与圆锥曲线', [
    quiz('conic-line-count', '公共点的个数', '输入 0、1 或 2。', 'number', (d) => {
      const [a, b, k] = [d.pick([1, 2, 3, 4, 5, 6, 8]), d.pick([1, 2, 3, 4]), d.other(-3, 3)];
      const limit = a * k * k + b;
      const m = squareParts(limit)[1] === 1 && d.is() ? Math.sqrt(limit) : d.int(0, 5);
      const gap = limit - m * m;
      const over = (letter: string, below: number) => (below === 1 ? `${letter}^2` : `\\frac{${letter}^2}{${below}}`);
      return { q: `直线 $y=${sum([k, 'x'], [m, ''])}$ 与椭圆 $${over('x', a)}+${over('y', b)}=1$ 有几个公共点？`, a: gap > 0 ? 2 : gap === 0 ? 1 : 0, note: '代入后看 $\\Delta$，它与 $a^2k^2+b^2-m^2$ 同号' };
    }, 75),
    quiz('focal-chord', '抛物线的焦点弦', '输入弦长。', 'number', (d) => {
      const [p, k] = [d.int(1, 6), d.pick([1, -1, 2, -2, 3])];
      return { q: `过抛物线 $y^2=${2 * p}x$ 的焦点作斜率为 ${k} 的直线，求它被抛物线截得的弦长`, a: fr(2 * p * (k * k + 1), k * k), note: '$|AB|=x_1+x_2+p=2p\\left(1+\\frac{1}{k^2}\\right)$' };
    }, 75),
    quiz('chord-midpoint-slope', '弦的中点与斜率', '输入直线的斜率。', 'number', (d) => {
      const [a, b] = d.pick([[16, 4], [9, 4], [4, 2], [8, 4], [36, 9], [16, 9]]);
      const [x, y] = [1, d.pick([1, -1])];
      return { q: `椭圆 $\\frac{x^2}{${a}}+\\frac{y^2}{${b}}=1$ 的一条弦以 $(${x},${y})$ 为中点，求弦所在直线的斜率`, a: fr(-b * x, a * y), note: '点差法：$k=-\\frac{b^2x_0}{a^2y_0}$' };
    }, 75),
    quiz('chord-root-sum', '两交点的横坐标之和', '输入 x1+x2。', 'number', (d) => {
      const [p, k, m] = [d.int(1, 5), d.pick([1, 2, -1, -2]), d.int(1, 3)];
      // The constant has the sign of k at the other side, so that the line always meets the curve twice.
      const c = -Math.sign(k) * m;
      return { q: `直线 $y=${sum([k, 'x'], [c, ''])}$ 与抛物线 $y^2=${2 * p}x$ 交于两点，求 $x_1+x_2$`, a: fr(2 * p - 2 * k * c, k * k), note: '代入得 $k^2x^2+(2km-2p)x+m^2=0$，再用根与系数的关系' };
    }, 75),
  ]),
  group('parametric-equations', '参数方程', [
    quiz('eliminate-line', '消去参数（直线）', EQUATION, 'value', (d) => {
      const [a, b, c, e] = [d.int(-6, 6), d.other(-4, 4), d.int(-6, 6), d.other(-4, 4)];
      return { q: `$x=${sum([a, ''], [b, 't'])}$，$y=${sum([c, ''], [e, 't'])}$，消去 $t$，写出 $x$、$y$ 的方程`, a: `${sum([e, 'x'], [-b, 'y'])}=${e * a - b * c}`, note: '$\\frac{x-x_0}{a}=\\frac{y-y_0}{b}$' };
    }, 60),
    quiz('eliminate-angle', '消去参数（圆与椭圆）', EQUATION, 'value', (d) => {
      const [h, k, a, b] = [d.int(-5, 5), d.int(-5, 5), d.int(2, 6), d.int(2, 6)];
      const part = (letter: string, at: number, size: number) => `\\frac{${from(at, letter)}^2}{${size * size}}`;
      return { q: `$x=${sum([h, ''], [a, '\\cos t'])}$，$y=${sum([k, ''], [b, '\\sin t'])}$，消去 $t$，写出 $x$、$y$ 的方程`, a: `${part('x', h, a)}+${part('y', k, b)}=1`, note: '$\\cos^2t+\\sin^2t=1$' };
    }, 60),
    quiz('eliminate-parabola', '消去参数（抛物线）', EQUATION, 'value', (d) => {
      const [a, b, c] = [d.int(-4, 4), d.other(-3, 3), d.int(-6, 6)];
      return { q: `$x=${sum([1, 't'], [a, ''])}$，$y=${sum([b, 't^2'], [c, ''])}$，消去 $t$，写出 $x$、$y$ 的方程`, a: `y=${sum([b, `${from(a)}^2`], [c, ''])}`, note: '由第一式得 $t$，代入第二式' };
    }, 45),
    quiz('parameter-point', '参数对应的点', POINT, 'tuple', (d) => {
      const [[a, b, r], h, k] = [d.pick([[1, 2, 1], [2, 1, 2], [3, -1, 1]]), d.int(-5, 5), d.int(-5, 5)];
      const t = d.int(-3, 3);
      return { q: `$x=${sum([a, 't'], [h, ''])}$，$y=${sum([r, 't^2'], [b, 't'], [k, ''])}$，求 $t=${t}$ 对应的点`, a: tuple(a * t + h, r * t * t + b * t + k), note: '把 $t$ 分别代入' };
    }, 30),
  ]),
]);

/** Terms of a plane without its constant. */
const normalText = (n: number[]) => sum([n[0], 'x'], [n[1], 'y'], [n[2], 'z']);
/** A vector with the same direction and without a common factor. */
const reduced = (values: number[]) => {
  const common = values.reduce((all, value) => gcd(all, value), 0) || 1;
  return values.map((value) => value / common || 0);
};
const NORMALS = [[1, 2, 2], [2, 1, 2], [2, 2, 1], [2, 3, 6], [3, 2, 6], [6, 2, 3], [1, 4, 8], [4, 4, 7], [1, 1, 1], [1, 1, 0], [1, 2, 1], [0, 3, 4]];

export const spaceVectors = group('vectors-in-space', '空间向量', [
  group('space-vectors', '空间向量的运算', [
    quiz('space-length', '空间向量的模', VALUE, 'value', (d) => {
      const a = vector(d, 3, -6, 6);
      return { q: `求 $|(${a})|$`, a: root(dot(a, a)), note: '$\\sqrt{x^2+y^2+z^2}$' };
    }, 25),
    quiz('space-dot', '空间向量的数量积', NUMBER, 'number', (d) => {
      const [a, b] = [vector(d, 3, -5, 5), vector(d, 3, -5, 5)];
      return { q: `求 $(${a})\\cdot(${b})$`, a: dot(a, b), note: '$x_1x_2+y_1y_2+z_1z_2$' };
    }, 25),
    quiz('space-angle', '空间向量的夹角', '输入夹角的余弦值。', 'value', (d) => {
      const [a, b] = [vector(d, 3, -2, 2), vector(d, 3, -2, 2)];
      const size = dot(a, a) * dot(b, b);
      return { q: `$\\vec{a}=(${a})$，$\\vec{b}=(${b})$，求夹角的余弦值`, a: surd(fr(dot(a, b), size), size), note: '$\\cos\\theta=\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{a}||\\vec{b}|}$' };
    }, 50),
    quiz('space-parallel', '空间向量平行', '输入 m, n。', 'tuple', (d) => {
      const [a, k] = [[d.other(-4, 4), d.other(-4, 4), d.other(-4, 4)], d.other(-3, 3, 1)];
      return { q: `$(${a})$ 与 $(${a[0] * k},m,n)$ 平行，求 $m$、$n$`, a: tuple(a[1] * k, a[2] * k), note: '对应分量成比例' };
    }, 30),
  ]),
  group('cross-product', '向量积', [
    quiz('cross-vector', '计算向量积', VECTOR, 'tuple', (d) => {
      const [a, b] = [vector(d, 3), vector(d, 3)];
      return { q: `求 $(${a})\\times(${b})$`, a: tuple(...cross(a, b)), note: '$(a_2b_3-a_3b_2,\\;a_3b_1-a_1b_3,\\;a_1b_2-a_2b_1)$' };
    }, 60),
    quiz('cross-area', '平行四边形与三角形的面积', VALUE, 'value', (d) => {
      const [a, b, isTriangle] = [vector(d, 3, -2, 3), vector(d, 3, -2, 3), d.is()];
      const c = cross(a, b);
      return { q: `以 $\\vec{a}=(${a})$、$\\vec{b}=(${b})$ 为邻边的${isTriangle ? '三角形' : '平行四边形'}的面积是多少？`, a: surd(fr(1, isTriangle ? 2 : 1), dot(c, c)), note: '平行四边形的面积是 $|\\vec{a}\\times\\vec{b}|$，三角形是它的一半' };
    }, 75),
    quiz('cross-size', '向量积的模', VALUE, 'value', (d) => {
      const [a, b, [angle, square]] = [d.int(1, 9), d.int(1, 9), d.pick([[30, 1], [45, 2], [60, 3], [90, 4], [120, 3], [135, 2], [150, 1]])];
      return { q: `$|\\vec{a}|=${a}$，$|\\vec{b}|=${b}$，夹角为 $${angle}^\\circ$，求 $|\\vec{a}\\times\\vec{b}|$`, a: surd(fr(a * b, 2), square), note: '$|\\vec{a}||\\vec{b}|\\sin\\theta$' };
    }, 25),
    claims('cross-facts', '向量积的性质', [
      ['$\\vec{a}\\times\\vec{b}=\\vec{b}\\times\\vec{a}$', false, '$\\vec{b}\\times\\vec{a}=-\\vec{a}\\times\\vec{b}$'],
      ['$\\vec{a}\\times\\vec{a}=\\vec{0}$', true, '夹角为 0'],
      ['$\\vec{a}\\times\\vec{b}$ 与 $\\vec{a}$ 垂直', true, '它与两个向量都垂直'],
      ['$(\\vec{a}\\times\\vec{b})\\times\\vec{c}=\\vec{a}\\times(\\vec{b}\\times\\vec{c})$ 总成立', false, '向量积没有结合律'],
      ['$\\vec{i}\\times\\vec{j}=\\vec{k}$', true, '右手法则'],
      ['$\\vec{i}\\times\\vec{k}=\\vec{j}$', false, '$\\vec{k}\\times\\vec{i}=\\vec{j}$'],
      ['$\\vec{a}\\times\\vec{b}=\\vec{0}$ 时，两个向量平行，或者有一个为零', true, '$\\sin\\theta=0$ 或模为 0'],
      ['$|\\vec{a}\\times\\vec{b}|^2+(\\vec{a}\\cdot\\vec{b})^2=|\\vec{a}|^2|\\vec{b}|^2$', true, '$\\sin^2\\theta+\\cos^2\\theta=1$'],
    ], 25),
  ]),
  group('triple-product', '混合积', [
    quiz('mixed-product', '计算混合积', NUMBER, 'number', (d) => {
      const [a, b, c] = [vector(d, 3), vector(d, 3), vector(d, 3)];
      return { q: `$\\vec{a}=(${a})$，$\\vec{b}=(${b})$，$\\vec{c}=(${c})$，求 $\\vec{a}\\cdot(\\vec{b}\\times\\vec{c})$`, a: det3([a, b, c]), note: '它等于以三个向量为行的行列式' };
    }, 75),
    quiz('tetrahedron-volume', '四面体的体积', NUMBER, 'number', (d) => {
      const [a, b] = [vector(d, 3), vector(d, 3)];
      let c = vector(d, 3);
      // Three edges in one plane make no solid.
      for (let place = 0; !det3([a, b, c]) && place < 3; place += 1) c = [0, 1, 2].map((at) => Number(at === place));
      if (!det3([a, b, c])) return { q: '从一个顶点出发的三条棱为 $(1,0,0)$、$(0,2,0)$、$(0,0,3)$，求四面体的体积', a: 1, note: '$\\frac{1}{6}|\\vec{a}\\cdot(\\vec{b}\\times\\vec{c})|$' };
      return { q: `从一个顶点出发的三条棱为 $(${a})$、$(${b})$、$(${c})$，求四面体的体积`, a: fr(Math.abs(det3([a, b, c])), 6), note: '$\\frac{1}{6}|\\vec{a}\\cdot(\\vec{b}\\times\\vec{c})|$' };
    }, 90),
    quiz('coplanar-value', '三个向量共面', '输入 k。', 'number', (d) => {
      for (;;) {
        const [a, b, c] = [vector(d, 3), vector(d, 3), some(d, 2)];
        const normal = cross(a, b);
        if (normal[2]) return { q: `$(${a})$、$(${b})$、$(${c},k)$ 共面，求 $k$`, a: fr(-(normal[0] * c[0] + normal[1] * c[1]), normal[2]), note: '混合积为 0' };
      }
    }, 90),
  ]),
  group('plane-equations', '平面与直线的方程', [
    quiz('plane-point-normal', '点法式', '输入平面的方程。', 'value', (d) => {
      const [n, p] = [vector(d, 3, -5, 5), some(d, 3, -5, 5)];
      return { q: `求过点 $(${p})$、法向量为 $(${n})$ 的平面的方程`, a: `${normalText(n)}=${dot(n, p)}`, note: '$a(x-x_0)+b(y-y_0)+c(z-z_0)=0$' };
    }, 40),
    quiz('plane-three-points', '过三点的平面', '输入平面的方程。', 'value', (d) => {
      for (;;) {
        const [p, u, v] = [some(d, 3), vector(d, 3, -2, 2), vector(d, 3, -2, 2)];
        const n = cross(u, v);
        if (!n.some(Boolean)) continue;
        const r = reduced(n);
        const add = (by: number[]) => p.map((value, place) => value + by[place]);
        return { q: `求过 $A(${p})$、$B(${add(u)})$、$C(${add(v)})$ 的平面的方程`, a: `${normalText(r)}=${dot(r, p)}`, note: '法向量为 $\\overrightarrow{AB}\\times\\overrightarrow{AC}$' };
      }
    }, 120),
    quiz('line-meets-plane', '直线与平面的交点', POINT, 'tuple', (d) => {
      for (;;) {
        const [p, v, n, t] = [some(d, 3), vector(d, 3), vector(d, 3), d.int(-3, 3)];
        if (!dot(n, v)) continue;
        const hit = p.map((value, place) => value + t * v[place]);
        return { q: `求直线 $(x,y,z)=(${p})+t(${v})$ 与平面 $${normalText(n)}=${dot(n, hit)}$ 的交点`, a: tuple(...hit), note: '把直线代入平面的方程，先求 $t$' };
      }
    }, 75),
    quiz('planes-line-direction', '两平面的交线', '输入交线的一个方向向量，第一个不为 0 的分量取 1。', 'tuple', (d) => {
      for (;;) {
        const [m, n] = [vector(d, 3, -2, 2), vector(d, 3, -2, 2)];
        const v = cross(m, n);
        const first = v.find(Boolean);
        if (first) return { q: `求平面 $${normalText(m)}=${d.int(-5, 5)}$ 与 $${normalText(n)}=${d.int(-5, 5)}$ 的交线的方向向量`, a: tuple(...v.map((value) => fr(value, first))), note: '方向为 $\\vec{n}_1\\times\\vec{n}_2$' };
      }
    }, 75),
  ]),
  group('space-distances', '空间中的距离', [
    quiz('point-plane-distance', '点到平面的距离', VALUE, 'value', (d) => {
      const [n, p, c] = [d.pick(NORMALS), some(d, 3, -4, 4), d.int(-9, 9)];
      return { q: `求点 $(${p})$ 到平面 $${normalText(n)}=${c}$ 的距离`, a: surd(fr(Math.abs(dot(n, p) - c), dot(n, n)), dot(n, n)), note: '$\\frac{|ax_0+by_0+cz_0-d|}{\\sqrt{a^2+b^2+c^2}}$' };
    }, 50),
    quiz('plane-plane-distance', '平行平面的距离', VALUE, 'value', (d) => {
      const [n, [c, e]] = [d.pick(NORMALS), d.several(2, -9, 9)];
      return { q: `求平面 $${normalText(n)}=${c}$ 与 $${normalText(n)}=${e}$ 的距离`, a: surd(fr(e - c, dot(n, n)), dot(n, n)), note: '$\\frac{|d_1-d_2|}{|\\vec{n}|}$' };
    }, 35),
    quiz('point-line-in-space', '点到直线的距离', VALUE, 'value', (d) => {
      const [p, v, w] = [some(d, 3), vector(d, 3, -2, 2), vector(d, 3, -3, 3)];
      const c = cross(w, v);
      return { q: `求点 $(${p.map((value, place) => value + w[place])})$ 到直线 $(x,y,z)=(${p})+t(${v})$ 的距离`, a: rootOf(fr(dot(c, c), dot(v, v))), note: '$\\frac{|\\overrightarrow{AP}\\times\\vec{v}|}{|\\vec{v}|}$' };
    }, 100),
    quiz('skew-lines-distance', '异面直线的距离', VALUE, 'value', (d) => {
      for (;;) {
        const [p, q, u, v] = [some(d, 3, -2, 2), some(d, 3, -2, 2), vector(d, 3, -1, 2), vector(d, 3, -1, 2)];
        const n = cross(u, v);
        const gap = Math.abs(dot(n, q.map((value, place) => value - p[place])));
        if (gap) return { q: `求直线 $(${p})+t(${u})$ 与 $(${q})+s(${v})$ 的距离`, a: surd(fr(gap, dot(n, n)), dot(n, n)), note: '$\\frac{|\\overrightarrow{PQ}\\cdot(\\vec{u}\\times\\vec{v})|}{|\\vec{u}\\times\\vec{v}|}$' };
      }
    }, 120),
  ]),
]);

/** a+bi in any case. */
export const complexText = (a: Parameters<typeof sum>[0][0], b: Parameters<typeof sum>[0][0]) => sum([a, ''], [b, 'i']);
const COMPLEX = '输入 a+bi 的形式。';
/** The cosine and the sine of some angles, as factors of a root: cos 30° is [1/2, 3]. */
export const ANGLES: [number, number, [number, number], [number, number]][] = [
  [0, 1, [2, 1], [0, 1]], [1, 6, [1, 3], [1, 1]], [1, 4, [1, 2], [1, 2]], [1, 3, [1, 1], [1, 3]], [1, 2, [0, 1], [2, 1]],
  [2, 3, [-1, 1], [1, 3]], [3, 4, [-1, 2], [1, 2]], [5, 6, [-1, 3], [1, 1]], [1, 1, [-2, 1], [0, 1]],
  [-1, 2, [0, 1], [-2, 1]], [-1, 3, [1, 1], [-1, 3]], [-1, 4, [1, 2], [-1, 2]], [-1, 6, [1, 3], [-1, 1]], [-2, 3, [-1, 1], [-1, 3]],
];
/** r times the cosine and the sine, as a+bi. */
export const cartesian = (r: number, [, , [c, cs], [s, ss]]: (typeof ANGLES)[number]) => {
  const [re, im] = [surd(fr(r * c, 2), cs), surd(fr(r * s, 2), ss)];
  const imaginary = im === '0' ? '' : im === '1' ? 'i' : im === '-1' ? '-i' : `${im}i`;
  if (!imaginary) return re;
  return re === '0' ? imaginary : `${re}${imaginary.startsWith('-') ? '' : '+'}${imaginary}`;
};
/** The argument from -pi (without it) to pi. */
const principal = (n: number, m: number): [number, number] => {
  const turned = ((((n % (2 * m)) + 2 * m) % (2 * m)) + 2 * m) % (2 * m);
  return turned > m ? [turned - 2 * m, m] : [turned, m];
};
const GAUSS = [[1, 1, 2, 1, 4], [-1, 1, 2, 3, 4], [-1, -1, 2, -3, 4], [1, -1, 2, -1, 4]];
/** Powers of a+bi with whole numbers. */
export const complexPower = (a: number, b: number, n: number) => Array.from({ length: n }).reduce<[number, number]>(([x, y]) => [x * a - y * b, x * b + y * a], [1, 0]);

export const moreComplex = group('more-complex', '复数（进阶）', [
  group('complex-polar', '复数的三角形式', [
    quiz('from-polar-form', '三角形式化代数形式', COMPLEX, 'value', (d) => {
      const [r, angle] = [d.int(1, 8), d.pick(ANGLES)];
      const t = piTimes(angle[0], angle[1]);
      return { q: `把 $${r === 1 ? '' : r}\\left(\\cos${t.startsWith('-') ? `\\left(${t}\\right)` : t}+i\\sin${t.startsWith('-') ? `\\left(${t}\\right)` : t}\\right)$ 写成 $a+bi$`, a: cartesian(r, angle), note: '$a=r\\cos\\theta$，$b=r\\sin\\theta$' };
    }, 30),
    quiz('polar-multiply', '相乘与相除', '输入模与辐角 r, theta，其中 -pi<theta≤pi。', 'tuple', (d) => {
      const [r, s, [a, m], [b, n], isQuotient] = [d.int(1, 9), d.int(1, 9), d.pick(ANGLES), d.pick(ANGLES), d.is()];
      const sign = isQuotient ? -1 : 1;
      const angle = fr(a, m).plus(fr(b * sign, n));
      const [top, below] = principal(angle.n, angle.d);
      return { q: `$z_1$ 的模为 ${r}，辐角为 $${piTimes(a, m)}$；$z_2$ 的模为 ${s}，辐角为 $${piTimes(b, n)}$。求 $${isQuotient ? '\\frac{z_1}{z_2}' : 'z_1z_2'}$ 的模与辐角`, a: tuple(isQuotient ? fr(r, s) : r * s, piTimes(top, below)), note: '模相乘（除），辐角相加（减）' };
    }, 50),
    quiz('rotate-point', '乘法与旋转', COMPLEX, 'value', (d) => {
      const [a, b, [name, turn]] = [d.other(-6, 6), d.other(-6, 6), d.pick<[string, number]>([['逆时针旋转 $90^\\circ$', 1], ['旋转 $180^\\circ$', 2], ['顺时针旋转 $90^\\circ$', 3]])];
      const [x, y] = [[a, b], [-b, a], [-a, -b], [b, -a]][turn];
      return { q: `把 $${complexText(a, b)}$ 对应的点绕原点${name}，求所得的复数`, a: complexText(x, y), note: '乘以 $i$ 就是逆时针旋转 $90^\\circ$' };
    }, 30),
  ]),
  group('complex-exponential', '欧拉公式', [
    quiz('euler-value', '欧拉公式', COMPLEX, 'value', (d) => {
      const [r, angle] = [d.int(1, 8), d.pick(ANGLES.slice(1))];
      const t = piTimes(angle[0], angle[1]);
      return { q: `把 $${r === 1 ? '' : r}e^{${t.startsWith('-') ? '-' : ''}i${t.replace('-', '')}}$ 写成 $a+bi$`, a: cartesian(r, angle), note: '$e^{i\\theta}=\\cos\\theta+i\\sin\\theta$' };
    }, 30),
    quiz('to-exponential', '化指数形式', '输入模与辐角 r, theta，其中 -pi<theta≤pi。', 'tuple', (d) => {
      const [r, angle] = [d.int(1, 6) * 2, d.pick(ANGLES.filter(([, below]) => below !== 4))];
      return { q: `把 $${cartesian(r, angle)}$ 写成 $re^{i\\theta}$，求 $r$、$\\theta$`, a: tuple(r, piTimes(angle[0], angle[1])), note: '$r=\\sqrt{a^2+b^2}$，由象限定 $\\theta$' };
    }, 45),
    claims('euler-facts', '复指数的性质', [
      ['$e^{i\\pi}+1=0$', true, '$e^{i\\pi}=-1$'],
      ['$|e^{i\\theta}|=1$，其中 $\\theta$ 为实数', true, '$\\cos^2\\theta+\\sin^2\\theta=1$'],
      ['$\\cos\\theta=\\frac{e^{i\\theta}+e^{-i\\theta}}{2}$', true, '两个虚部相消'],
      ['$\\sin\\theta=\\frac{e^{i\\theta}-e^{-i\\theta}}{2}$', false, '分母是 $2i$'],
      ['$e^z$ 的周期为 $2\\pi$', false, '周期是 $2\\pi i$'],
      ['$|e^{x+iy}|=e^x$，其中 $x$、$y$ 为实数', true, '$|e^{iy}|=1$'],
      ['存在复数 $z$ 使 $e^z=0$', false, '$|e^z|=e^x>0$'],
      ['$\\overline{e^{i\\theta}}=e^{-i\\theta}$，其中 $\\theta$ 为实数', true, '共轭使虚部变号'],
    ], 25),
  ]),
  group('de-moivre', '棣莫弗定理', [
    quiz('gauss-power', '乘方', COMPLEX, 'value', (d) => {
      const [[a, b], n] = [d.pick(GAUSS), d.int(3, 12)];
      return { q: `求 $(${complexText(a, b)})^{${n}}$`, a: complexText(...complexPower(a, b, n)), note: '$\\left(re^{i\\theta}\\right)^n=r^ne^{in\\theta}$，其中 $r=\\sqrt{2}$' };
    }, 60),
    quiz('unit-power', '单位复数的乘方', COMPLEX, 'value', (d) => {
      const [[a, m, [c, cs], [s, ss]], n] = [d.pick(ANGLES.filter(([, below]) => below === 3 || below === 6)), d.int(3, 30)];
      const [top, below] = principal(a * n, m);
      const reducedAngle = fr(top, below);
      const end = ANGLES.find(([x, y]) => x === reducedAngle.n && y === reducedAngle.d) ?? [-5, 6, [-1, 3], [-1, 1]] as (typeof ANGLES)[number];
      return { q: `求 $\\left(${cartesian(1, [a, m, [c, cs], [s, ss]])}\\right)^{${n}}$`, a: cartesian(1, end), note: '$(\\cos\\theta+i\\sin\\theta)^n=\\cos n\\theta+i\\sin n\\theta$' };
    }, 60),
    quiz('multiple-angle-factor', '倍角公式的系数', '输入 k。', 'number', (d) => {
      const [text, k, note] = d.pick<[string, number, string]>([
        ['\\cos3\\theta=4\\cos^3\\theta+k\\cos\\theta', -3, '取 $(c+is)^3$ 的实部：$c^3-3cs^2$'],
        ['\\cos3\\theta=k\\cos^3\\theta-3\\cos\\theta', 4, '$c^3-3c(1-c^2)$'],
        ['\\sin3\\theta=k\\sin\\theta-4\\sin^3\\theta', 3, '取 $(c+is)^3$ 的虚部：$3c^2s-s^3$'],
        ['\\cos4\\theta=8\\cos^4\\theta+k\\cos^2\\theta+1', -8, '取 $(c+is)^4$ 的实部：$c^4-6c^2s^2+s^4$'],
        ['\\cos4\\theta=k\\cos^4\\theta-8\\cos^2\\theta+1', 8, '取 $(c+is)^4$ 的实部'],
        ['\\sin5\\theta=16\\sin^5\\theta+k\\sin^3\\theta+5\\sin\\theta', -20, '取 $(c+is)^5$ 的虚部：$5c^4s-10c^2s^3+s^5$'],
        ['\\cos5\\theta=16\\cos^5\\theta+k\\cos^3\\theta+5\\cos\\theta', -20, '取 $(c+is)^5$ 的实部：$c^5-10c^3s^2+5cs^4$'],
        ['\\cos2\\theta=k\\cos^2\\theta-1', 2, '取 $(c+is)^2$ 的实部：$c^2-s^2$'],
      ]);
      return { q: `$${text}$，求 $k$`, a: k, note };
    }, 75),
  ]),
  group('complex-trig', '复变量的三角函数与双曲函数', [
    quiz('trig-of-imaginary', '虚数的正弦与余弦', '输入 a 或 bi 的形式。', 'value', (d) => {
      const [a, isSine] = [d.int(2, 9), d.is()];
      return { q: `求 $\\${isSine ? 'sin' : 'cos'}(i\\ln ${a})$`, a: isSine ? complexText(0, fr(a * a - 1, 2 * a)) : fr(a * a + 1, 2 * a), note: '$\\cos(iy)=\\cosh y$，$\\sin(iy)=i\\sinh y$' };
    }, 50),
    quiz('hyperbolic-of-imaginary', '虚数的双曲函数', '输入 a 或 bi 的形式。', 'value', (d) => {
      const [[a, m, [c, cs], [s, ss]], isSinh] = [d.pick(ANGLES.slice(1)), d.is()];
      const t = piTimes(a, m).replace(/^-/, '');
      return { q: `求 $\\${isSinh ? 'sinh' : 'cosh'}\\left(${a < 0 ? '-' : ''}i${t}\\right)$`, a: isSinh ? cartesian(1, [a, m, [0, 1], [s, ss]]) : surd(fr(c, 2), cs), note: '$\\cosh(iy)=\\cos y$，$\\sinh(iy)=i\\sin y$' };
    }, 40),
    claims('complex-trig-facts', '复变量的三角函数', [
      ['对每个复数 $z$，$|\\sin z|\\le1$', false, '$\\sin(iy)=i\\sinh y$ 可以任意大'],
      ['$\\cos^2z+\\sin^2z=1$ 对每个复数 $z$ 成立', true, '由指数的定义验证'],
      ['$\\sin z=0$ 只有实数解', true, '$e^{2iz}=1$ 给出 $z=k\\pi$'],
      ['$\\cosh z=0$ 没有复数解', false, '$z=\\frac{i\\pi}{2}$ 是一个解'],
      ['$\\cos z=2$ 有复数解', true, '$\\cos(iy)=\\cosh y=2$'],
      ['$\\sin(x+iy)=\\sin x\\cosh y+i\\cos x\\sinh y$', true, '用和角公式'],
      ['$\\cos(x+iy)=\\cos x\\cosh y+i\\sin x\\sinh y$', false, '中间是负号'],
      ['$\\sinh z$ 的周期为 $2\\pi i$', true, '$e^z$ 的周期为 $2\\pi i$'],
    ]),
  ]),
  group('complex-logarithm', '复对数与复幂', [
    quiz('principal-log', '对数的主值', '输入 a+bi 的形式，例如 ln(2)+pi*i。', 'value', (d) => {
      const [r, [c, s, a, m]] = [d.int(1, 9), d.pick([[-1, 0, 1, 1], [0, 1, 1, 2], [0, -1, -1, 2]])];
      const real = r === 1 ? '' : `\\ln ${r}`;
      const imaginary = `${piTimes(a, m)} i`;
      return { q: `求 $${complexText(c * r, s * r)}$ 的对数的主值 $\\ln z$（辐角在 $(-\\pi,\\pi]$ 内）`, a: real ? `${real}${imaginary.startsWith('-') ? '' : '+'}${imaginary}` : imaginary, note: '$\\ln z=\\ln|z|+i\\arg z$' };
    }, 40),
    quiz('log-of-gauss', '对数的主值（二）', '输入 a+bi 的形式，例如 ln(2)+pi*i。', 'value', (d) => {
      const [[a, b, , n, m], k] = [d.pick(GAUSS), d.int(1, 6)];
      const imaginary = `${piTimes(n, m)} i`;
      return { q: `求 $z=${complexText(a * k, b * k)}$ 的对数的主值 $\\ln z$（辐角在 $(-\\pi,\\pi]$ 内）`, a: `\\frac{1}{2}\\ln ${2 * k * k}${imaginary.startsWith('-') ? '' : '+'}${imaginary}`, note: '$\\ln z=\\ln|z|+i\\arg z$，$\\ln\\sqrt{c}=\\frac{1}{2}\\ln c$' };
    }, 60),
    quiz('imaginary-power', '虚数次幂的主值', '输入精确值，例如 e^(-pi)。', 'value', (d) => {
      const [k, isMinus] = [d.other(-5, 5), d.is()];
      const exponent = fr(isMinus ? k : -k, 2);
      return { q: `求 $${isMinus ? '(-i)' : 'i'}^{${complexText(0, k)}}$ 的主值`, a: `e^{${piTimes(exponent.n, exponent.d)}}`, note: '$z^w=e^{w\\ln z}$，$\\ln i=\\frac{i\\pi}{2}$' };
    }, 60),
  ]),
  group('phasors', '振动与复指数', [
    quiz('wave-to-phasor', '振动的复振幅', COMPLEX, 'value', (d) => {
      const [a, b, w] = [d.other(-9, 9), d.other(-9, 9), d.int(2, 9)];
      return { q: `$${sum([a, `\\cos${w}t`], [b, `\\sin${w}t`])}=\\Re\\left(Ae^{${w}it}\\right)$，求复数 $A$`, a: complexText(a, -b), note: '$\\Re\\left((a-bi)e^{i\\omega t}\\right)=a\\cos\\omega t+b\\sin\\omega t$' };
    }, 45),
    quiz('phasor-amplitude', '合振动的振幅', VALUE, 'value', (d) => {
      const [a, b, w] = [d.other(-9, 9), d.other(-9, 9), d.int(2, 9)];
      return { q: `求 $${sum([a, `\\cos${w}t`], [b, `\\sin${w}t`])}$ 的振幅`, a: root(a * a + b * b), note: '$|A|=\\sqrt{a^2+b^2}$' };
    }, 25),
    quiz('phasor-sum', '同频率振动的叠加', VALUE, 'value', (d) => {
      const [a, b, [angle, c]] = [d.int(1, 9), d.int(1, 9), d.pick<[string, number]>([['\\frac{\\pi}{3}', 1], ['\\frac{\\pi}{2}', 0], ['\\frac{2\\pi}{3}', -1], ['\\pi', -2]])];
      return { q: `求 $${sum([a, '\\cos\\omega t'])}+${b === 1 ? '' : b}\\cos\\left(\\omega t+${angle}\\right)$ 的振幅`, a: root(a * a + b * b + c * a * b), note: '复振幅相加：$|a+be^{i\\varphi}|^2=a^2+b^2+2ab\\cos\\varphi$' };
    }, 60),
  ]),
  group('complex-mappings', '复变函数与映射', [
    quiz('image-of-point', '点的像', COMPLEX, 'value', (d) => {
      const [x, y, kind] = [d.other(-4, 4), d.other(-4, 4), d.int(0, 2)];
      const z = complexText(x, y);
      if (kind === 0) return { q: `求 $z=${z}$ 在映射 $w=z^2$ 下的像`, a: complexText(x * x - y * y, 2 * x * y), note: '$(x+iy)^2=x^2-y^2+2xyi$' };
      if (kind === 1) return { q: `求 $z=${z}$ 在映射 $w=\\frac{1}{z}$ 下的像`, a: complexText(fr(x, x * x + y * y), fr(-y, x * x + y * y)), note: '$\\frac{1}{z}=\\frac{\\bar{z}}{|z|^2}$' };
      const [a, b] = [d.other(-4, 4), d.other(-4, 4)];
      return { q: `求 $z=${z}$ 在映射 $w=iz${signed(a)}${b < 0 ? '-' : '+'}${Math.abs(b) === 1 ? '' : Math.abs(b)}i$ 下的像`, a: complexText(a - y, b + x), note: '先旋转 $90^\\circ$，再平移' };
    }, 45),
    quiz('image-of-circle', '圆的像', '输入像的半径。', 'number', (d) => {
      const [r, kind] = [d.int(2, 9), d.int(0, 2)];
      if (kind === 0) return { q: `映射 $w=z^2$ 把圆 $|z|=${r}$ 变为一个圆，求它的半径`, a: r * r, note: '$|z^2|=|z|^2$' };
      if (kind === 1) return { q: `映射 $w=\\frac{1}{z}$ 把圆 $|z|=${r}$ 变为一个圆，求它的半径`, a: fr(1, r), note: '$|w|=\\frac{1}{|z|}$' };
      const [a, b, c] = d.pick(TRIPLES);
      return { q: `映射 $w=(${complexText(a, b)})z+1$ 把圆 $|z|=${r}$ 变为一个圆，求它的半径`, a: r * c, note: '长度乘以 $|a|$，平移不改变半径' };
    }, 35),
    claims('mapping-facts', '常见的映射', [
      ['$w=z^2$ 把第一象限变为上半平面', true, '辐角加倍'],
      ['$w=e^z$ 把竖直的直线变为圆', true, '$|w|=e^x$ 不变'],
      ['$w=e^z$ 把水平的直线变为圆', false, '辐角 $y$ 不变，像是从原点出发的射线'],
      ['$w=\\frac{1}{z}$ 把不过原点的圆变为圆', true, '它把圆与直线变为圆或直线'],
      ['$w=\\frac{1}{z}$ 把过原点的圆变为圆', false, '像是直线'],
      ['$w=\\bar{z}$ 是关于实轴的对称', true, '虚部变号'],
      ['$w=2iz$ 把图形放大到 2 倍并旋转 $90^\\circ$', true, '$|2i|=2$，辐角为 $90^\\circ$'],
      ['$w=z^2$ 在原点处保持角度不变', false, '导数在 0 处为 0，角度加倍'],
    ]),
  ]),
]);

