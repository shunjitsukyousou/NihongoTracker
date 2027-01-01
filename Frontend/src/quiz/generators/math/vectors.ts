import { group, NUMBER, POINT, quiz, VALUE, yes } from '../quiz';
import { fr, root, signed, sum, surd, type Dice } from '../tools';

const VECTOR = '输入向量，例如 (2,-1)。';
const any = (d: Dice, size = 6): [number, number] => {
  for (;;) {
    const found: [number, number] = [d.int(-size, size), d.int(-size, size)];
    if (found[0] || found[1]) return found;
  }
};
const v = ([x, y]: [number, number]) => `(${x},${y})`;
const A = '\\vec{a}';
const B = '\\vec{b}';
const given = (a: [number, number], b: [number, number]) => `$${A}=${v(a)}$，$${B}=${v(b)}$`;
/** The cosine of each angle as a factor and a root: cos 30° is 1/2 of the root of 3. */
const COSINES: Record<number, [number, number]> = { 30: [1, 3], 45: [1, 2], 60: [1, 1], 90: [0, 1], 120: [-1, 1], 135: [-1, 2], 150: [-1, 3] };

export const vectors = group('vectors', '平面向量', [
  group('vector-coordinates', '坐标运算', [
    quiz('vector-add', '向量加法', VECTOR, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `${given(a, b)}，求 $${A}+${B}$`, a: `(${a[0] + b[0]},${a[1] + b[1]})`, wrong: [`(${a[0] - b[0]},${a[1] - b[1]})`, `(${a[0] + a[1]},${b[0] + b[1]})`, `(${a[0] + b[1]},${a[1] + b[0]})`], note: '对应坐标相加' };
    }, 16),
    quiz('vector-subtract', '向量减法', VECTOR, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `${given(a, b)}，求 $${A}-${B}$`, a: `(${a[0] - b[0]},${a[1] - b[1]})`, wrong: [`(${b[0] - a[0]},${b[1] - a[1]})`, `(${a[0] + b[0]},${a[1] + b[1]})`, `(${a[0] - b[0]},${a[1] + b[1]})`], note: '对应坐标相减' };
    }, 16),
    quiz('vector-scale', '数乘向量', VECTOR, 'tuple', (d) => {
      const [a, k] = [any(d, 9), d.other(-6, 6, 1)];
      return { q: `$${A}=${v(a)}$，求 $${k === -1 ? '-' : k}${A}$`, a: `(${k * a[0] || 0},${k * a[1] || 0})`, wrong: [`(${k * a[0] || 0},${a[1]})`, `(${k + a[0]},${k + a[1]})`, `(${-k * a[0] || 0},${-k * a[1] || 0})`], note: '每个坐标都乘以该数' };
    }, 16),
    quiz('vector-combine', '线性运算', VECTOR, 'tuple', (d) => {
      const [a, b, m, n] = [any(d), any(d), d.other(-4, 4), d.other(-4, 4)];
      return { q: `${given(a, b)}，求 $${sum([m, A], [n, B])}$`, a: `(${m * a[0] + n * b[0]},${m * a[1] + n * b[1]})`, wrong: [`(${m * a[0] - n * b[0]},${m * a[1] - n * b[1]})`, `(${n * a[0] + m * b[0]},${n * a[1] + m * b[1]})`, `(${m * a[0] + n * b[0]},${m * a[1] - n * b[1]})`, `(${m * a[0] + b[0]},${m * a[1] + b[1]})`], note: '先数乘，再相加' };
    }, 45),
    quiz('vector-from-points', '由两点求向量', VECTOR, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `$A${v(a)}$，$B${v(b)}$，求 $\\overrightarrow{AB}$`, a: `(${b[0] - a[0]},${b[1] - a[1]})`, wrong: [`(${a[0] - b[0]},${a[1] - b[1]})`, `(${a[0] + b[0]},${a[1] + b[1]})`, `\\left(${fr(a[0] + b[0], 2)},${fr(a[1] + b[1], 2)}\\right)`], note: '终点减起点' };
    }, 16),
    quiz('vector-end', '求向量的终点', POINT, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `$A${v(a)}$，$\\overrightarrow{AB}=${v(b)}$，求 $B$`, a: `(${a[0] + b[0]},${a[1] + b[1]})`, wrong: [`(${a[0] - b[0]},${a[1] - b[1]})`, `(${b[0] - a[0]},${b[1] - a[1]})`, `(${a[0] + b[0]},${a[1] - b[1]})`], note: '$B=A+\\overrightarrow{AB}$' };
    }, 16),
    quiz('vector-fourth-point', '平行四边形的第四个顶点', POINT, 'tuple', (d) => {
      const [a, b, c] = [any(d), any(d), any(d)];
      return { q: `平行四边形 $ABCD$ 中，$A${v(a)}$，$B${v(b)}$，$C${v(c)}$，求 $D$`, a: `(${a[0] + c[0] - b[0]},${a[1] + c[1] - b[1]})`, wrong: [`(${a[0] + b[0] - c[0]},${a[1] + b[1] - c[1]})`, `(${b[0] + c[0] - a[0]},${b[1] + c[1] - a[1]})`, `\\left(${fr(a[0] + c[0], 2)},${fr(a[1] + c[1], 2)}\\right)`], note: '$\\overrightarrow{AD}=\\overrightarrow{BC}$，所以 $D=A+C-B$' };
    }, 45),
  ]),
  group('vector-length', '向量的模', [
    quiz('vector-modulus', '求向量的模', VALUE, 'value', (d) => {
      const a = any(d, 9);
      return { q: `$${A}=${v(a)}$，求 $|${A}|$`, a: root(a[0] ** 2 + a[1] ** 2), wrong: [Math.abs(a[0]) + Math.abs(a[1]), a[0] ** 2 + a[1] ** 2, root(Math.abs(a[0] ** 2 - a[1] ** 2)), root(Math.abs(a[0]) + Math.abs(a[1]))], note: '$|\\vec{a}|=\\sqrt{x^2+y^2}$' };
    }, 20),
    quiz('vector-modulus-sum', '和与差的模', VALUE, 'value', (d) => {
      const [a, b, s] = [any(d), any(d), d.sign()];
      return { q: `${given(a, b)}，求 $|${A}${s > 0 ? '+' : '-'}${B}|$`, a: root((a[0] + s * b[0]) ** 2 + (a[1] + s * b[1]) ** 2), wrong: [root((a[0] - s * b[0]) ** 2 + (a[1] - s * b[1]) ** 2), root(a[0] ** 2 + a[1] ** 2 + b[0] ** 2 + b[1] ** 2), (a[0] + s * b[0]) ** 2 + (a[1] + s * b[1]) ** 2, Math.abs(a[0] + s * b[0]) + Math.abs(a[1] + s * b[1])], note: '先求和，再求模' };
    }, 45),
    quiz('vector-unit', '单位向量', VECTOR, 'tuple', (d) => {
      const [m, n, r] = d.pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [6, 8, 10], [8, 15, 17]]);
      const [x, y] = [m * d.sign(), n * d.sign()];
      return { q: `求与 $${A}=(${x},${y})$ 同方向的单位向量`, a: `\\left(${fr(x, r)},${fr(y, r)}\\right)`, wrong: [`\\left(${fr(-x, r)},${fr(-y, r)}\\right)`, `\\left(${fr(y, r)},${fr(x, r)}\\right)`, `\\left(${fr(x, m + n)},${fr(y, m + n)}\\right)`, `\\left(${fr(x, r)},${fr(-y, r)}\\right)`], note: '$\\frac{\\vec{a}}{|\\vec{a}|}$' };
    }),
    quiz('vector-modulus-angle', '由模与夹角求和的模', VALUE, 'value', (d) => {
      const [a, b, angle, m, s] = [d.int(1, 5), d.int(1, 5), d.pick([60, 90, 120]), d.int(1, 2), d.sign()];
      const dot = angle === 90 ? 0 : (angle === 60 ? a * b : -a * b) / 2;
      return { q: `$|${A}|=${a}$，$|${B}|=${b}$，夹角为 $${angle}^\\circ$，求 $|${m === 1 ? '' : m}${A}${s > 0 ? '+' : '-'}${B}|$`, a: root(m * m * a * a + b * b + 2 * s * m * dot), wrong: [root(m * m * a * a + b * b - 2 * s * m * dot), root(m * m * a * a + b * b), root(m * m * a * a + b * b + s * m * dot), m * a + b, root(m * a * a + b * b + 2 * s * m * dot)], note: '$|\\vec{a}+\\vec{b}|^2=|\\vec{a}|^2+2\\vec{a}\\cdot\\vec{b}+|\\vec{b}|^2$' };
    }, 60),
    quiz('vector-shortest', 'a + tb 的模的最小值', VALUE, 'value', (d) => {
      const [a, b] = [any(d, 4), d.pick<[number, number]>([[1, 1], [1, -1], [3, 4], [1, 2], [2, -1], [4, -3]])];
      const [cross, square] = [Math.abs(a[0] * b[1] - a[1] * b[0]), b[0] ** 2 + b[1] ** 2];
      return { q: `${given(a, b)}，$t$ 为实数，求 $|${A}+t${B}|$ 的最小值`, a: surd(fr(cross, square), square), wrong: [cross, root(a[0] ** 2 + a[1] ** 2), fr(cross, square), surd(fr(Math.abs(a[0] * b[0] + a[1] * b[1]), square), square)].filter((wrong) => `${wrong}` !== '0'), note: '当 $(\\vec{a}+t\\vec{b})\\perp\\vec{b}$ 时最小' };
    }, 90),
  ]),
  group('dot-products', '数量积', [
    quiz('dot-coordinates', '由坐标求数量积', NUMBER, 'number', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `${given(a, b)}，求 $${A}\\cdot${B}$`, a: a[0] * b[0] + a[1] * b[1], wrong: [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0], a[0] * b[1] - a[1] * b[0], (a[0] + a[1]) * (b[0] + b[1])], note: '$x_1x_2+y_1y_2$' };
    }, 20),
    quiz('dot-angle', '由模与夹角求数量积', VALUE, 'value', (d) => {
      const [a, b, angle] = [d.int(1, 8), d.int(1, 8), d.pick([30, 45, 60, 90, 120, 135, 150])];
      const [k, m] = COSINES[angle];
      return { q: `$|${A}|=${a}$，$|${B}|=${b}$，夹角为 $${angle}^\\circ$，求 $${A}\\cdot${B}$`, a: surd(fr(a * b * k, 2), m), wrong: [surd(fr(-a * b * k, 2), m), surd(fr(a * b, 2), 4 - (k ? m : 0)), a * b, surd(fr(-a * b, 2), 4 - (k ? m : 0)), surd(fr(a * b * k, 4), m)], note: '$\\vec{a}\\cdot\\vec{b}=|\\vec{a}||\\vec{b}|\\cos\\theta$' };
    }, 25),
    quiz('dot-cosine', '夹角的余弦', VALUE, 'value', (d) => {
      const [a, b] = [any(d, 5), any(d, 5)];
      const [dot, square] = [a[0] * b[0] + a[1] * b[1], (a[0] ** 2 + a[1] ** 2) * (b[0] ** 2 + b[1] ** 2)];
      return { q: `${given(a, b)}，求两向量夹角的余弦值`, a: surd(fr(dot, square), square), wrong: [surd(fr(-dot, square), square), surd(fr(a[0] * b[1] + a[1] * b[0], square), square), fr(dot, square), surd(fr(a[0] * b[0] - a[1] * b[1], square), square)], note: '$\\cos\\theta=\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{a}||\\vec{b}|}$' };
    }, 60),
    quiz('dot-expand', '含括号的数量积', NUMBER, 'number', (d) => {
      const [a, b, dot, k] = [d.int(1, 5), d.int(1, 5), d.int(-6, 6), d.other(-3, 3)];
      return { q: `$|${A}|=${a}$，$|${B}|=${b}$，$${A}\\cdot${B}=${dot}$，求 $${A}\\cdot(${A}${signed(k)}${B})$`.replace(/([+-])1\\vec/, '$1\\vec'), a: a * a + k * dot, wrong: [a * a - k * dot, b * b + k * dot, a + k * dot, k * (a * a + dot), a * a + dot], note: '$\\vec{a}\\cdot\\vec{a}=|\\vec{a}|^2$' };
    }, 45),
    quiz('dot-projection', 'a 在 b 方向上的投影', '输入投影的数量（带符号）。', 'value', (d) => {
      const [a, b] = [any(d), d.pick<[number, number]>([[3, 4], [-3, 4], [4, -3], [1, 1], [1, -1], [1, 2], [0, 2], [5, 12]])];
      const [dot, square] = [a[0] * b[0] + a[1] * b[1], b[0] ** 2 + b[1] ** 2];
      return { q: given(a, b), a: surd(fr(dot, square), square), wrong: [surd(fr(dot, a[0] ** 2 + a[1] ** 2), a[0] ** 2 + a[1] ** 2), dot, surd(fr(-dot, square), square), fr(dot, square)], note: '$|\\vec{a}|\\cos\\theta=\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|}$' };
    }, 45),
  ]),
  group('vector-directions', '平行与垂直', [
    quiz('perpendicular-check', '判断是否垂直', '两个向量垂直吗？输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
      const [a, k] = [any(d, 5), d.pick([1, 2, -1])];
      const b: [number, number] = d.is() ? [-a[1] * k || 0, a[0] * k] : [a[1] * k + d.pick([0, 1]), a[0] * k];
      return { q: given(a, b), a: yes(a[0] * b[0] + a[1] * b[1] === 0), note: '$\\vec{a}\\perp\\vec{b}$ 即 $x_1x_2+y_1y_2=0$' };
    }, 16),
    quiz('perpendicular-vector', '由向量垂直求参数', '输入 x。', 'number', (d) => {
      const [m, a, b] = [d.other(-6, 6), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${A}=(x,${a})$ 与 $${B}=(${m},${b})$ 垂直，求 $x$`, a: fr(-a * b, m), wrong: [fr(a * b, m), fr(m * a, b), fr(-m * a, b)], note: '$x_1x_2+y_1y_2=0$' };
    }, 20),
    quiz('parallel-vector', '由向量平行求参数', '输入 x。', 'number', (d) => {
      const [m, a, b] = [d.other(-6, 6), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${A}=(x,${a})$ 与 $${B}=(${m},${b})$ 平行，求 $x$`, a: fr(m * a, b), wrong: [fr(-m * a, b), fr(-a * b, m), fr(m * b, a), fr(a * b, m)], note: '$x_1y_2-x_2y_1=0$' };
    }, 20),
    quiz('perpendicular-sum', '线性组合垂直', '输入 t。', 'number', (d) => {
      for (;;) {
        const [a, b] = [any(d, 4), any(d, 4)];
        const dot = a[0] * b[0] + a[1] * b[1];
        if (dot) return { q: `${given(a, b)}，且 $(${A}+t${B})\\perp${A}$，求 $t$`, a: fr(-(a[0] ** 2 + a[1] ** 2), dot), wrong: [fr(a[0] ** 2 + a[1] ** 2, dot), fr(-dot, a[0] ** 2 + a[1] ** 2), fr(-(b[0] ** 2 + b[1] ** 2), dot), fr(dot, a[0] ** 2 + a[1] ** 2)], note: '$\\vec{a}\\cdot\\vec{a}+t\\,\\vec{a}\\cdot\\vec{b}=0$' };
      }
    }, 60),
    quiz('collinear-points', '三点共线求参数', '输入 m。', 'number', (d) => {
      const [a, b, k] = [any(d, 5), [d.other(-4, 4), d.int(-4, 4)], d.other(-3, 3, 1)];
      return { q: `点 $A${v(a)}$，$B(${a[0] + b[0]},${a[1] + b[1]})$，$C(${a[0] + k * b[0]},m)$ 共线，求 $m$`, a: a[1] + k * b[1], note: '$\\overrightarrow{AB}\\parallel\\overrightarrow{AC}$' };
    }, 45),
  ]),
  group('vector-figures', '图形中的向量', [
    quiz('vector-chain', '向量首尾相接', '输入两个字母，例如 AC；零向量输入 0。', 'word', (d) => {
      const [p, q, r, x] = d.shuffled(['A', 'B', 'C', 'D']);
      const arrow = (from: string, to: string) => `\\overrightarrow{${from}${to}}`;
      const [text, result] = d.pick<[string, string]>([
        [`${arrow(p, q)}+${arrow(q, r)}`, p + r], [`${arrow(p, q)}-${arrow(p, r)}`, r + q], [`${arrow(p, q)}+${arrow(q, r)}+${arrow(r, x)}`, p + x],
        [`${arrow(p, q)}+${arrow(q, r)}+${arrow(r, p)}`, '0'], [`${arrow(p, q)}-${arrow(r, q)}`, p + r], [`-${arrow(p, q)}+${arrow(p, r)}`, q + r],
      ]);
      return { q: `$${text}$`, a: [result], wrong: [result === '0' ? p + q : result[1] + result[0], q + r, r + p, p + q, p + r, r + q], note: '$\\overrightarrow{AB}+\\overrightarrow{BC}=\\overrightarrow{AC}$，$\\overrightarrow{AB}-\\overrightarrow{AC}=\\overrightarrow{CB}$' };
    }, 16),
    quiz('vector-parallelogram', '平行四边形 ABCD 中', '在平行四边形 ABCD 中，输入两个字母，例如 AC。', 'word', (d) => {
      const [text, ...results] = d.pick([
        ['\\overrightarrow{AB}+\\overrightarrow{AD}', 'AC'], ['\\overrightarrow{AB}-\\overrightarrow{AD}', 'DB'], ['\\overrightarrow{AD}-\\overrightarrow{AB}', 'BD'],
        ['\\overrightarrow{BA}+\\overrightarrow{BC}', 'BD'], ['\\overrightarrow{CB}+\\overrightarrow{CD}', 'CA'], ['\\overrightarrow{AC}-\\overrightarrow{AB}', 'BC', 'AD'],
        ['\\overrightarrow{AC}-\\overrightarrow{AD}', 'DC', 'AB'], ['\\overrightarrow{DA}+\\overrightarrow{DC}', 'DB'], ['\\overrightarrow{BA}-\\overrightarrow{BC}', 'CA'],
      ]);
      return { q: `$${text}$`, a: results, note: '和为同一起点的对角线，差为另一条对角线' };
    }, 20),
    quiz('vector-midpoint', '指向边上一点的向量', '用 a、b 表示。', 'value', (d) => {
      const [m, n] = [d.int(1, 3), d.int(1, 3)];
      const start = `在 $\\triangle ABC$ 中，$\\overrightarrow{AB}=${A}$，$\\overrightarrow{AC}=${B}$，`;
      const where = m === n ? '$D$ 是 $BC$ 的中点' : `点 $D$ 在 $BC$ 上，且 $BD:DC=${fr(m, n).n}:${fr(m, n).d}$`;
      return { q: `${start}${where}，求 $\\overrightarrow{AD}$`, a: sum([fr(n, m + n), 'a'], [fr(m, m + n), 'b']), note: '当 $BD:DC=m:n$ 时，$\\overrightarrow{AD}=\\frac{n}{m+n}\\overrightarrow{AB}+\\frac{m}{m+n}\\overrightarrow{AC}$' };
    }, 45),
  ]),
]);
