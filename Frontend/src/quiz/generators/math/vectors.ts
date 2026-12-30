import { group, NUMBER, POINT, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, root, signed, sum, surd, type Dice } from '../tools';

const VECTOR = 'Type the vector, as (2,-1).';
const any = (d: Dice, size = 6): [number, number] => {
  for (;;) {
    const found: [number, number] = [d.int(-size, size), d.int(-size, size)];
    if (found[0] || found[1]) return found;
  }
};
const v = ([x, y]: [number, number]) => `(${x},${y})`;
const A = '\\vec{a}';
const B = '\\vec{b}';
const given = (a: [number, number], b: [number, number]) => `$${A}=${v(a)}$, $${B}=${v(b)}$`;
/** The cosine of each angle as a factor and a root: cos 30° is 1/2 of the root of 3. */
const COSINES: Record<number, [number, number]> = { 30: [1, 3], 45: [1, 2], 60: [1, 1], 90: [0, 1], 120: [-1, 1], 135: [-1, 2], 150: [-1, 3] };

export const vectors = group('vectors', 'Vectors', [
  group('vector-coordinates', 'Coordinates', [
    quiz('vector-add', 'Sum', VECTOR, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `${given(a, b)}. Find $${A}+${B}$`, a: `(${a[0] + b[0]},${a[1] + b[1]})`, note: 'Add each coordinate' };
    }, 16),
    quiz('vector-subtract', 'Difference', VECTOR, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `${given(a, b)}. Find $${A}-${B}$`, a: `(${a[0] - b[0]},${a[1] - b[1]})`, note: 'Subtract each coordinate' };
    }, 16),
    quiz('vector-scale', 'A number times a vector', VECTOR, 'tuple', (d) => {
      const [a, k] = [any(d, 9), d.other(-6, 6, 1)];
      return { q: `$${A}=${v(a)}$. Find $${k === -1 ? '-' : k}${A}$`, a: `(${k * a[0] || 0},${k * a[1] || 0})`, note: 'Multiply each coordinate' };
    }, 16),
    quiz('vector-combine', 'Combination of two vectors', VECTOR, 'tuple', (d) => {
      const [a, b, m, n] = [any(d), any(d), d.other(-4, 4), d.other(-4, 4)];
      return { q: `${given(a, b)}. Find $${sum([m, A], [n, B])}$`, a: `(${m * a[0] + n * b[0]},${m * a[1] + n * b[1]})`, note: 'First the products, then the sum' };
    }, 45),
    quiz('vector-from-points', 'From two points', VECTOR, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `$A${v(a)}$, $B${v(b)}$. Find $\\overrightarrow{AB}$`, a: `(${b[0] - a[0]},${b[1] - a[1]})`, note: 'End minus start' };
    }, 16),
    quiz('vector-end', 'The end of a vector', POINT, 'tuple', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `$A${v(a)}$ and $\\overrightarrow{AB}=${v(b)}$. Find $B$`, a: `(${a[0] + b[0]},${a[1] + b[1]})`, note: '$B=A+\\overrightarrow{AB}$' };
    }, 16),
    quiz('vector-fourth-point', 'Fourth point of a parallelogram', POINT, 'tuple', (d) => {
      const [a, b, c] = [any(d), any(d), any(d)];
      return { q: `$ABCD$ is a parallelogram with $A${v(a)}$, $B${v(b)}$, $C${v(c)}$. Find $D$`, a: `(${a[0] + c[0] - b[0]},${a[1] + c[1] - b[1]})`, note: '$\\overrightarrow{AD}=\\overrightarrow{BC}$, so $D=A+C-B$' };
    }, 45),
  ]),
  group('vector-length', 'Length', [
    quiz('vector-modulus', 'Length of a vector', VALUE, 'value', (d) => {
      const a = any(d, 9);
      return { q: `$${A}=${v(a)}$. Find $|${A}|$`, a: root(a[0] ** 2 + a[1] ** 2), note: '$|\\vec{a}|=\\sqrt{x^2+y^2}$' };
    }, 20),
    quiz('vector-modulus-sum', 'Length of a sum', VALUE, 'value', (d) => {
      const [a, b, s] = [any(d), any(d), d.sign()];
      return { q: `${given(a, b)}. Find $|${A}${s > 0 ? '+' : '-'}${B}|$`, a: root((a[0] + s * b[0]) ** 2 + (a[1] + s * b[1]) ** 2), note: 'First the sum, then the length' };
    }, 45),
    quiz('vector-unit', 'Unit vector', VECTOR, 'tuple', (d) => {
      const [m, n, r] = d.pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [6, 8, 10], [8, 15, 17]]);
      const [x, y] = [m * d.sign(), n * d.sign()];
      return { q: `The unit vector in the direction of $${A}=(${x},${y})$`, a: `\\left(${fr(x, r)},${fr(y, r)}\\right)`, note: '$\\frac{\\vec{a}}{|\\vec{a}|}$' };
    }),
    quiz('vector-modulus-angle', 'Length of a sum from lengths and an angle', VALUE, 'value', (d) => {
      const [a, b, angle, m, s] = [d.int(1, 5), d.int(1, 5), d.pick([60, 90, 120]), d.int(1, 2), d.sign()];
      const dot = angle === 90 ? 0 : (angle === 60 ? a * b : -a * b) / 2;
      return { q: `$|${A}|=${a}$, $|${B}|=${b}$, and the angle between them is $${angle}^\\circ$. Find $|${m === 1 ? '' : m}${A}${s > 0 ? '+' : '-'}${B}|$`, a: root(m * m * a * a + b * b + 2 * s * m * dot), note: '$|\\vec{a}+\\vec{b}|^2=|\\vec{a}|^2+2\\vec{a}\\cdot\\vec{b}+|\\vec{b}|^2$' };
    }, 60),
    quiz('vector-shortest', 'Shortest length of a + tb', VALUE, 'value', (d) => {
      const [a, b] = [any(d, 4), d.pick<[number, number]>([[1, 1], [1, -1], [3, 4], [1, 2], [2, -1], [4, -3]])];
      const [cross, square] = [Math.abs(a[0] * b[1] - a[1] * b[0]), b[0] ** 2 + b[1] ** 2];
      return { q: `${given(a, b)}. The smallest value of $|${A}+t${B}|$ for real $t$`, a: surd(fr(cross, square), square), note: 'It is smallest when $(\\vec{a}+t\\vec{b})\\perp\\vec{b}$' };
    }, 90),
  ]),
  group('dot-products', 'Dot product', [
    quiz('dot-coordinates', 'From coordinates', NUMBER, 'number', (d) => {
      const [a, b] = [any(d, 9), any(d, 9)];
      return { q: `${given(a, b)}. Find $${A}\\cdot${B}$`, a: a[0] * b[0] + a[1] * b[1], note: '$x_1x_2+y_1y_2$' };
    }, 20),
    quiz('dot-angle', 'From lengths and the angle', VALUE, 'value', (d) => {
      const [a, b, angle] = [d.int(1, 8), d.int(1, 8), d.pick([30, 45, 60, 90, 120, 135, 150])];
      const [k, m] = COSINES[angle];
      return { q: `$|${A}|=${a}$, $|${B}|=${b}$, and the angle between them is $${angle}^\\circ$. Find $${A}\\cdot${B}$`, a: surd(fr(a * b * k, 2), m), note: '$\\vec{a}\\cdot\\vec{b}=|\\vec{a}||\\vec{b}|\\cos\\theta$' };
    }, 25),
    quiz('dot-cosine', 'Cosine of the angle', VALUE, 'value', (d) => {
      const [a, b] = [any(d, 5), any(d, 5)];
      const [dot, square] = [a[0] * b[0] + a[1] * b[1], (a[0] ** 2 + a[1] ** 2) * (b[0] ** 2 + b[1] ** 2)];
      return { q: `${given(a, b)}. Find the cosine of the angle between them`, a: surd(fr(dot, square), square), note: '$\\cos\\theta=\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{a}||\\vec{b}|}$' };
    }, 60),
    quiz('dot-expand', 'Product with brackets', NUMBER, 'number', (d) => {
      const [a, b, dot, k] = [d.int(1, 5), d.int(1, 5), d.int(-6, 6), d.other(-3, 3)];
      return { q: `$|${A}|=${a}$, $|${B}|=${b}$, $${A}\\cdot${B}=${dot}$. Find $${A}\\cdot(${A}${signed(k)}${B})$`.replace(/([+-])1\\vec/, '$1\\vec'), a: a * a + k * dot, note: '$\\vec{a}\\cdot\\vec{a}=|\\vec{a}|^2$' };
    }, 45),
    quiz('dot-projection', 'Projection of a on b', 'Type its signed length.', 'value', (d) => {
      const [a, b] = [any(d), d.pick<[number, number]>([[3, 4], [-3, 4], [4, -3], [1, 1], [1, -1], [1, 2], [0, 2], [5, 12]])];
      const [dot, square] = [a[0] * b[0] + a[1] * b[1], b[0] ** 2 + b[1] ** 2];
      return { q: given(a, b), a: surd(fr(dot, square), square), note: '$|\\vec{a}|\\cos\\theta=\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|}$' };
    }, 45),
  ]),
  group('vector-directions', 'Parallel and perpendicular', [
    quiz('perpendicular-check', 'Are they perpendicular', YES_NO, 'word', (d) => {
      const [a, k] = [any(d, 5), d.pick([1, 2, -1])];
      const b: [number, number] = d.is() ? [-a[1] * k || 0, a[0] * k] : [a[1] * k + d.pick([0, 1]), a[0] * k];
      return { q: given(a, b), a: yes(a[0] * b[0] + a[1] * b[1] === 0), note: '$\\vec{a}\\perp\\vec{b}$ means $x_1x_2+y_1y_2=0$' };
    }, 16),
    quiz('perpendicular-vector', 'Parameter for perpendicular vectors', 'Type x.', 'number', (d) => {
      const [m, a, b] = [d.other(-6, 6), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${A}=(x,${a})$ and $${B}=(${m},${b})$ are perpendicular`, a: fr(-a * b, m), note: '$x_1x_2+y_1y_2=0$' };
    }, 20),
    quiz('parallel-vector', 'Parameter for parallel vectors', 'Type x.', 'number', (d) => {
      const [m, a, b] = [d.other(-6, 6), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${A}=(x,${a})$ and $${B}=(${m},${b})$ are parallel`, a: fr(m * a, b), note: '$x_1y_2-x_2y_1=0$' };
    }, 20),
    quiz('perpendicular-sum', 'A perpendicular combination', 'Type t.', 'number', (d) => {
      for (;;) {
        const [a, b] = [any(d, 4), any(d, 4)];
        const dot = a[0] * b[0] + a[1] * b[1];
        if (dot) return { q: `${given(a, b)}, and $(${A}+t${B})\\perp${A}$`, a: fr(-(a[0] ** 2 + a[1] ** 2), dot), note: '$\\vec{a}\\cdot\\vec{a}+t\\,\\vec{a}\\cdot\\vec{b}=0$' };
      }
    }, 60),
    quiz('collinear-points', 'Three points on one line', 'Type m.', 'number', (d) => {
      const [a, b, k] = [any(d, 5), [d.other(-4, 4), d.int(-4, 4)], d.other(-3, 3, 1)];
      return { q: `$A${v(a)}$, $B(${a[0] + b[0]},${a[1] + b[1]})$, and $C(${a[0] + k * b[0]},m)$ are on one line`, a: a[1] + k * b[1], note: '$\\overrightarrow{AB}\\parallel\\overrightarrow{AC}$' };
    }, 45),
  ]),
  group('vector-figures', 'Vectors in figures', [
    quiz('vector-chain', 'Chains of vectors', 'Type the two letters, as AC, or 0.', 'word', (d) => {
      const [p, q, r, x] = d.shuffled(['A', 'B', 'C', 'D']);
      const arrow = (from: string, to: string) => `\\overrightarrow{${from}${to}}`;
      const [text, result] = d.pick<[string, string]>([
        [`${arrow(p, q)}+${arrow(q, r)}`, p + r], [`${arrow(p, q)}-${arrow(p, r)}`, r + q], [`${arrow(p, q)}+${arrow(q, r)}+${arrow(r, x)}`, p + x],
        [`${arrow(p, q)}+${arrow(q, r)}+${arrow(r, p)}`, '0'], [`${arrow(p, q)}-${arrow(r, q)}`, p + r], [`-${arrow(p, q)}+${arrow(p, r)}`, q + r],
      ]);
      return { q: `$${text}$`, a: [result.toLowerCase()], note: '$\\overrightarrow{AB}+\\overrightarrow{BC}=\\overrightarrow{AC}$ and $\\overrightarrow{AB}-\\overrightarrow{AC}=\\overrightarrow{CB}$' };
    }, 16),
    quiz('vector-parallelogram', 'In a parallelogram ABCD', 'Type the two letters, as AC.', 'word', (d) => {
      const [text, ...results] = d.pick([
        ['\\overrightarrow{AB}+\\overrightarrow{AD}', 'ac'], ['\\overrightarrow{AB}-\\overrightarrow{AD}', 'db'], ['\\overrightarrow{AD}-\\overrightarrow{AB}', 'bd'],
        ['\\overrightarrow{BA}+\\overrightarrow{BC}', 'bd'], ['\\overrightarrow{CB}+\\overrightarrow{CD}', 'ca'], ['\\overrightarrow{AC}-\\overrightarrow{AB}', 'bc', 'ad'],
        ['\\overrightarrow{AC}-\\overrightarrow{AD}', 'dc', 'ab'], ['\\overrightarrow{DA}+\\overrightarrow{DC}', 'db'], ['\\overrightarrow{BA}-\\overrightarrow{BC}', 'ca'],
      ]);
      return { q: `$${text}$`, a: results, note: 'The sum is the diagonal from the same corner, and the difference is the other one' };
    }, 20),
    quiz('vector-midpoint', 'Vector to a point of a side', 'Type it with a and b.', 'value', (d) => {
      const [m, n] = [d.int(1, 3), d.int(1, 3)];
      const start = `In the triangle $ABC$, $\\overrightarrow{AB}=${A}$ and $\\overrightarrow{AC}=${B}$.`;
      const where = m === n ? '$D$ is the midpoint of $BC$' : `$D$ is on $BC$ with $BD:DC=${fr(m, n).n}:${fr(m, n).d}$`;
      return { q: `${start} ${where}. Find $\\overrightarrow{AD}$`, a: sum([fr(n, m + n), 'a'], [fr(m, m + n), 'b']), note: '$\\overrightarrow{AD}=\\frac{n}{m+n}\\overrightarrow{AB}+\\frac{m}{m+n}\\overrightarrow{AC}$ for $BD:DC=m:n$' };
    }, 45),
  ]),
]);
