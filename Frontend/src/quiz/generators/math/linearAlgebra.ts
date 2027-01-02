import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { above, fr, gcd, isSquare, open, root, squareParts, sum, sumOfRoots, surd, TRIPLES, type Dice, type Fraction, type Real } from '../tools';
import { claims, column, cross, det2, det3, determinant, dot, entries, matrix, multiply, power, ROWS, some, tuple, vector, VECTOR } from './write';

const grid = (d: Dice, rows: number, columns: number, low = -4, high = 4) => Array.from({ length: rows }, () => some(d, columns, low, high));
const turned = (rows: number[][]) => rows[0].map((_, place) => rows.map((row) => row[place]));
/** A matrix with a determinant other than 0. */
function regular(d: Dice, low = -4, high = 4): number[][] {
  const rows = grid(d, 2, 2, low, high);
  return det2(rows) ? rows : regular(d, low, high);
}
/** A matrix with the determinant 1 or -1, so its inverse has whole numbers. */
function unit(d: Dice): number[][] {
  const rows = grid(d, 2, 2, -3, 3);
  return Math.abs(det2(rows)) === 1 && rows.flat().filter((value) => !value).length < 2 ? rows : unit(d);
}
const inverse = (rows: number[][]): Fraction[][] => {
  const [[a, b], [c, e]] = rows;
  const size = det2(rows);
  return [[fr(e, size), fr(-b, size)], [fr(-c, size), fr(a, size)]];
};
const whole = (rows: Fraction[][]) => rows.map((row) => row.map((value) => value.value));
/** A matrix with these eigenvalues and with other numbers than a diagonal one. */
function withValues(d: Dice, a: number, b: number) {
  const base = unit(d);
  const inside = [[a, 0], [0, b]];
  return { base, rows: multiply(multiply(base, inside), whole(inverse(base))) };
}
const rankOf = (input: number[][]) => {
  const rows = input.map((row) => row.map((value) => fr(value)));
  let rank = 0;
  for (let column = 0; column < rows[0].length && rank < rows.length; column += 1) {
    const pivot = rows.findIndex((row, place) => place >= rank && row[column].n);
    if (pivot < 0) continue;
    [rows[rank], rows[pivot]] = [rows[pivot], rows[rank]];
    for (let other = rank + 1; other < rows.length; other += 1) {
      const factor = rows[other][column].over(rows[rank][column]);
      rows[other] = rows[other].map((value, place) => value.minus(rows[rank][place].times(factor)));
    }
    rank += 1;
  }
  return rank;
};
/** A whole number before a bracket, without a factor of 1. */
const times = (value: number) => (value === 1 ? '' : value === -1 ? '-' : `${value}`);
const A_IS = (rows: (Real | string)[][]) => `$A=${matrix(rows)}$`;
const LIST = '输入所有特征值，用逗号隔开。';
const size = (v: number[]) => dot(v, v);
const reduced = (values: number[]) => {
  const common = values.reduce((all, value) => gcd(all, value), 0) || 1;
  return values.map((value) => value / common || 0);
};
const system = (rows: number[][], right: number[]) => `\\begin{cases}${rows.map((row, place) => `${sum(...row.map((value, at): [number, string] => [value, 'xyz'[at]]))}=${right[place]}`).join('\\\\')}\\end{cases}`;

export const matrices = group('matrix-algebra', '矩阵与线性方程组', [
  group('matrices', '矩阵的运算', [
    quiz('matrix-product', '矩阵乘法', ROWS, 'tuple', (d) => {
      const [a, b] = [grid(d, 2, 2), grid(d, 2, 2)];
      return { q: `求 $${matrix(a)}${matrix(b)}$`, a: entries(multiply(a, b)), note: '第一个矩阵的行乘以第二个矩阵的列' };
    }, 60),
    quiz('matrix-combination', '加法与数乘', ROWS, 'tuple', (d) => {
      const [a, b, k, m] = [grid(d, 2, 2, -5, 5), grid(d, 2, 2, -5, 5), d.int(2, 4), d.int(2, 4)];
      return { q: `求 $${k}${matrix(a)}-${m}${matrix(b)}$`, a: entries(a.map((row, i) => row.map((value, j) => k * value - m * b[i][j]))), note: '对应的元素分别运算' };
    }, 45),
    quiz('product-size', '乘积的大小', '输入行数与列数，例如 2, 3。', 'tuple', (d) => {
      const [m, n, p] = [d.int(1, 7), d.int(1, 7), d.int(1, 7)];
      const isTurned = d.is();
      return isTurned ? { q: `$A$ 是 $${m}\\times${n}$ 矩阵，$B$ 是 $${m}\\times${p}$ 矩阵，求 $A^TB$ 的行数与列数`, a: tuple(n, p), note: '$A^T$ 是 $n\\times m$ 矩阵' } : { q: `$A$ 是 $${m}\\times${n}$ 矩阵，$B$ 是 $${n}\\times${p}$ 矩阵，求 $AB$ 的行数与列数`, a: tuple(m, p), note: '$(m\\times n)(n\\times p)=m\\times p$' };
    }, 20),
    claims('matrix-facts', '矩阵运算的性质', [
      ['$AB=BA$ 总成立', false, '矩阵乘法没有交换律'],
      ['$(AB)C=A(BC)$', true, '矩阵乘法有结合律'],
      ['$(AB)^T=A^TB^T$', false, '$(AB)^T=B^TA^T$'],
      ['若 $AB=0$，则 $A=0$ 或 $B=0$', false, '两个非零矩阵的积可以是零矩阵'],
      ['$(A+B)^2=A^2+2AB+B^2$ 总成立', false, '要求 $AB=BA$'],
      ['$A^TA$ 总是对称矩阵', true, '$(A^TA)^T=A^TA$'],
      ['$AB$ 的列是 $A$ 的列的线性组合', true, '$B$ 的列给出系数'],
      ['若 $AB=AC$ 且 $A\\ne0$，则 $B=C$', false, '只有 $A$ 可逆时才能消去'],
    ], 25),
  ]),
  group('gaussian-elimination', '高斯消元法', [
    quiz('solve-three', '三元一次方程组', '输入 (x, y, z)。', 'tuple', (d) => {
      for (;;) {
        const [rows, x] = [grid(d, 3, 3, -3, 3), some(d, 3, -4, 4)];
        if (Math.abs(det3(rows)) && rows.every((row) => row.some(Boolean))) return { q: `解方程组 $${system(rows, rows.map((row) => dot(row, x)))}$`, a: tuple(...x), note: '消元成三角形，再从下往上回代' };
      }
    }, 180),
    quiz('matrix-rank', '矩阵的秩', NUMBER, 'number', (d) => {
      const [a, b, k, m, kind] = [vector(d, 3, -2, 3), vector(d, 3, -2, 3), d.other(-2, 3), d.other(-2, 3), d.int(0, 2)];
      const rows = kind === 0 ? [a, a.map((value) => k * value), a.map((value) => m * value)] : kind === 1 ? [a, b, a.map((value, place) => k * value + m * b[place])] : [a, b, vector(d, 3, -2, 3)];
      return { q: `求 $${matrix(rows)}$ 的秩`, a: rankOf(rows), note: '消元后主元的个数' };
    }, 75),
    quiz('row-multiplier', '消元的倍数', '输入 k。', 'number', (d) => {
      const [p, a, b, c, e, f] = [d.other(-5, 5), d.other(-9, 9), ...some(d, 4, -5, 5)];
      return { q: `对 $${matrix([[p, b, c], [a, e, f]])}$，第 2 行减去第 1 行的 $k$ 倍，使左下角为 0，求 $k$`, a: fr(a, p), note: '$k=$ 要消去的元素除以主元' };
    }, 25),
    quiz('reduced-form', '行最简形', ROWS, 'tuple', (d) => {
      const [x, y, base] = [d.int(-5, 5), d.int(-5, 5), regular(d)];
      const rows = base.map(([a, b]) => [a, b, a * x + b * y]);
      return { q: `求 $${matrix(rows)}$ 的行最简形`, a: entries([[1, 0, x], [0, 1, y]]), note: '主元都是 1，主元所在列的其余元素都是 0' };
    }, 90),
  ]),
  group('linear-solution-sets', '线性方程组的全部解', [
    quiz('free-variables', '自由变量的个数', NUMBER, 'number', (d) => {
      const [m, n] = [d.int(2, 7), d.int(2, 9)];
      const r = d.int(1, Math.min(m, n));
      return { q: `$A$ 是 $${m}\\times${n}$ 矩阵，秩为 ${r}，$Ax=0$ 的解有几个自由变量？`, a: n - r, note: '$n-r$' };
    }, 15),
    quiz('special-solution', '零空间的特解', '输入 (x, y, z)。', 'tuple', (d) => {
      const [a, b, base] = [d.int(-5, 5), d.int(-5, 5), unit(d)];
      const rows = base.map(([p, q]) => [p, q, -(p * a + q * b)]);
      return { q: `求 $${matrix(rows)}x=0$ 的解，其中第三个分量为 1`, a: tuple(a, b, 1), note: '自由变量取 1，再求主元变量' };
    }, 75),
    quiz('solvable-right-side', '有解的条件', '输入 k。', 'number', (d) => {
      const [a, m, p] = [vector(d, 2, -5, 5), d.other(-4, 4, 1), d.other(-9, 9)];
      return { q: `$${matrix([a, a.map((value) => value * m)])}x=${column(p, 'k')}$ 有解，求 $k$`, a: m * p, note: '左边各行的关系，右边也要有' };
    }, 30),
    quiz('solution-number', '解的个数', '输入 0、1 或 3，3 表示无穷多个。', 'number', (d) => {
      const [a, m, p, kind] = [vector(d, 2, -5, 5), d.other(-3, 3), d.other(-9, 9), d.int(0, 2)];
      const second = a.map((value, place) => value * m + (kind === 1 && place === (a[0] ? 1 : 0) ? 1 : 0));
      return { q: `$${system([a, second], [p, p * m + Number(kind === 0)])}$ 有几组解？`, a: kind === 0 ? 0 : kind === 1 ? 1 : 3, note: '比较系数矩阵与增广矩阵的秩' };
    }, 50),
  ]),
  group('inverse-matrix', '逆矩阵', [
    quiz('inverse-two', '二阶逆矩阵', ROWS, 'tuple', (d) => {
      const a = regular(d);
      return { q: `求 $${matrix(a)}$ 的逆矩阵`, a: entries(inverse(a)), note: '$\\frac{1}{ad-bc}\\begin{pmatrix}d&-b\\\\-c&a\\end{pmatrix}$' };
    }, 50),
    quiz('not-invertible', '不可逆的条件', '输入 k 的所有值。', 'list', (d) => {
      const [a, b] = [d.int(1, 6), d.int(1, 6)];
      if (d.is()) return { q: `$${matrix([['k', a * a], [1, 'k']])}$ 不可逆，求 $k$`, a: `-${a},${a}`, note: '行列式为 0' };
      const c = d.other(-9, 9);
      return { q: `$${matrix([['k', a], [c, b]])}$ 不可逆，求 $k$`, a: fr(a * c, b), note: '行列式为 0' };
    }, 30),
    claims('inverse-facts', '逆矩阵的性质', [
      ['$(AB)^{-1}=A^{-1}B^{-1}$', false, '$(AB)^{-1}=B^{-1}A^{-1}$'],
      ['$(A^T)^{-1}=(A^{-1})^T$', true, '对 $AA^{-1}=I$ 取转置'],
      ['$(A+B)^{-1}=A^{-1}+B^{-1}$', false, '$A+B$ 甚至可以不可逆'],
      ['若 $Ax=0$ 有非零解，则 $A$ 不可逆', true, '否则 $x=A^{-1}0=0$'],
      ['可逆矩阵一定是方阵', true, '左逆与右逆都要存在'],
      ['$(2A)^{-1}=2A^{-1}$', false, '$(2A)^{-1}=\\frac{1}{2}A^{-1}$'],
      ['主元的个数等于阶数时，方阵可逆', true, '消元能得到单位矩阵'],
      ['两个可逆矩阵的和一定可逆', false, '$I+(-I)=0$'],
    ], 25),
  ]),
  group('lu-factorization', '三角分解', [
    quiz('lu-two', '二阶的分解', '输入 $l,u_{11},u_{12},u_{22}$。', 'tuple', (d) => {
      const [l, a, b, c] = [d.other(-4, 4), d.other(-5, 5), d.int(-5, 5), d.other(-5, 5)];
      return { q: `$${matrix([[a, b], [l * a, l * b + c]])}=${matrix([[1, 0], ['l', 1]])}${matrix([['u_{11}', 'u_{12}'], [0, 'u_{22}']])}$，求各元素`, a: tuple(l, a, b, c), note: '$U$ 是消元的结果，$l$ 是消元时的倍数' };
    }, 60),
    quiz('solve-with-lu', '用分解解方程组', '输入 $x$ 的各分量。', 'tuple', (d) => {
      const [l, a, b, c, x] = [d.other(-3, 3), d.other(-3, 3), d.int(-4, 4), d.other(-3, 3), some(d, 2, -5, 5)];
      const right = [a * x[0] + b * x[1], c * x[1]];
      return { q: `$L=${matrix([[1, 0], [l, 1]])}$，$U=${matrix([[a, b], [0, c]])}$，解 $LUx=${column(right[0], l * right[0] + right[1])}$`, a: tuple(...x), note: '先解 $Ly=b$，再解 $Ux=y$' };
    }, 75),
    claims('permutation-facts', '置换矩阵与分解', [
      ['置换矩阵的逆等于它的转置', true, '它的列是标准正交的'],
      ['三阶置换矩阵共有 6 个', true, '$3!=6$'],
      ['每个可逆矩阵不换行就能写成 $LU$', false, '主元位置为 0 时要先换行：$PA=LU$'],
      ['$L$ 的对角线元素都是 1', true, '消元的倍数在对角线下方'],
      ['$U$ 的对角线元素是主元', true, '它是消元的结果'],
      ['$n$ 阶消元大约需要 $\\frac{n^3}{3}$ 次乘法', true, '每一步的矩阵逐渐变小'],
      ['有了 $LU$ 后，解一个新的右边仍要 $\\frac{n^3}{3}$ 次乘法', false, '只要约 $n^2$ 次'],
      ['两个下三角矩阵之积是下三角矩阵', true, '对角线上方的各项都为 0'],
    ], 30),
  ]),
  group('determinants', '行列式', [
    quiz('determinant-two', '二阶行列式', NUMBER, 'number', (d) => {
      const a = grid(d, 2, 2, -9, 9);
      return { q: `求 $${determinant(a)}$`, a: det2(a), note: '$ad-bc$' };
    }, 20),
    quiz('determinant-three', '三阶行列式', NUMBER, 'number', (d) => {
      const a = grid(d, 3, 3, -3, 4);
      return { q: `求 $${determinant(a)}$`, a: det3(a), note: '按一行展开，或先消元' };
    }, 75),
    quiz('determinant-rules', '行列式的性质', NUMBER, 'number', (d) => {
      const [a, b, k, n, kind] = [d.other(-6, 6), d.other(-6, 6), d.int(2, 3), d.int(2, 4), d.int(0, 4)];
      const start = `$A$、$B$ 为 ${n} 阶方阵，$\\det A=${a}$，$\\det B=${b}$，求 `;
      if (kind === 0) return { q: `${start}$\\det(AB)$`, a: a * b, note: '$\\det(AB)=\\det A\\det B$' };
      if (kind === 1) return { q: `${start}$\\det(${k}A)$`, a: k ** n * a, note: '$\\det(kA)=k^n\\det A$' };
      if (kind === 2) return { q: `${start}$\\det(A^{-1}B)$`, a: fr(b, a), note: '$\\det A^{-1}=\\frac{1}{\\det A}$' };
      if (kind === 3) return { q: `${start}$\\det(A^TA)$`, a: a * a, note: '$\\det A^T=\\det A$' };
      return { q: `${start}交换 $A$ 的两行后的行列式`, a: -a, note: '交换两行时变号' };
    }, 25),
  ]),
  group('cofactors', '代数余子式与克拉默法则', [
    quiz('cofactor', '代数余子式', NUMBER, 'number', (d) => {
      const [a, i, j] = [grid(d, 3, 3), d.int(0, 2), d.int(0, 2)];
      const minor = a.filter((_, row) => row !== i).map((row) => row.filter((_, place) => place !== j));
      return { q: `求 $${matrix(a)}$ 第 ${i + 1} 行第 ${j + 1} 列的代数余子式`, a: (i + j) % 2 ? -det2(minor) : det2(minor), note: '$(-1)^{i+j}$ 乘以去掉这一行一列后的行列式' };
    }, 40),
    quiz('cramer', '克拉默法则', '输入 $x$ 的值。', 'number', (d) => {
      const [a, right] = [regular(d, -5, 5), some(d, 2, -9, 9)];
      return { q: `用克拉默法则求 $${system(a, right)}$ 中的 $x$`, a: fr(det2([[right[0], a[0][1]], [right[1], a[1][1]]]), det2(a)), note: '把系数行列式的第一列换成右边，再除以系数行列式' };
    }, 50),
    quiz('area-by-determinant', '三角形的面积', NUMBER, 'number', (d) => {
      const [p, u, v] = [some(d, 2, -4, 4), vector(d, 2, -5, 5), vector(d, 2, -5, 5)];
      if (!det2([u, v])) return { q: '求以 $(0,0)$、$(3,1)$、$(1,2)$ 为顶点的三角形的面积', a: fr(5, 2), note: '$\\frac{1}{2}|\\det|$' };
      return { q: `求以 $(${p})$、$(${p[0] + u[0]},${p[1] + u[1]})$、$(${p[0] + v[0]},${p[1] + v[1]})$ 为顶点的三角形的面积`, a: fr(Math.abs(det2([u, v])), 2), note: '$\\frac{1}{2}|\\det(\\vec{u},\\vec{v})|$' };
    }, 50),
  ]),
]);

export const spaces = group('linear-spaces', '向量空间', [
  claims('vector-spaces', '子空间', [
    ['$\\{(x,y):x+y=0\\}$ 是 $\\mathbb{R}^2$ 的子空间', true, '过原点的直线'],
    ['$\\{(x,y):x+y=1\\}$ 是 $\\mathbb{R}^2$ 的子空间', false, '它不含零向量'],
    ['$\\{(x,y):xy\\ge0\\}$ 是 $\\mathbb{R}^2$ 的子空间', false, '$(2,1)+(-1,-2)=(1,-1)$ 不在其中'],
    ['$\\{(x,y):x\\ge0\\}$ 是 $\\mathbb{R}^2$ 的子空间', false, '乘以 $-1$ 后不在其中'],
    ['$Ax=0$ 的解集是子空间', true, '它是零空间'],
    ['$Ax=b$（$b\\ne0$）的解集是子空间', false, '它不含零向量'],
    ['两个子空间的交是子空间', true, '和与数乘都留在两者之中'],
    ['两个子空间的并总是子空间', false, '两条不同的直线的并不是'],
    ['满足 $f(0)=0$ 的连续函数组成向量空间', true, '和与数乘仍满足条件'],
    ['满足 $f(0)=1$ 的连续函数组成向量空间', false, '和在 0 处为 2'],
    ['次数恰为 2 的多项式组成向量空间', false, '$x^2+(-x^2)=0$'],
    ['二阶对称矩阵组成向量空间', true, '它的维数为 3'],
  ]),
  group('linear-independence', '线性无关', [
    quiz('independent-check', '是否线性无关', YES_NO, 'word', (d) => {
      const [a, b, k, m] = [vector(d, 3, -2, 3), vector(d, 3, -2, 3), d.other(-2, 2), d.other(-2, 2)];
      const c = d.is() ? a.map((value, place) => k * value + m * b[place]) : vector(d, 3, -2, 3);
      return { q: `$(${a})$、$(${b})$、$(${c})$ 线性无关吗？`, a: yes(det3([a, b, c]) !== 0), note: '行列式不为 0 时线性无关' };
    }, 60),
    quiz('dependent-value', '线性相关的条件', '输入 k。', 'number', (d) => {
      for (;;) {
        const [a, b, c] = [vector(d, 3, -3, 3), vector(d, 3, -3, 3), some(d, 2, -4, 4)];
        const n = cross(a, b);
        if (n[2]) return { q: `$(${a})$、$(${b})$、$(${c},k)$ 线性相关，求 $k$`, a: fr(-(n[0] * c[0] + n[1] * c[1]), n[2]), note: '行列式为 0' };
      }
    }, 90),
    quiz('combination-factors', '写成线性组合', '输入两个系数。', 'tuple', (d) => {
      const [[u, v], x] = [regular(d), some(d, 2, -5, 5)];
      return { q: `$(${u.map((value, place) => x[0] * value + x[1] * v[place])})=a(${u})+b(${v})$，求 $a$、$b$`, a: tuple(...x), note: '解二元一次方程组' };
    }, 60),
  ]),
  group('basis-dimension', '基与维数', [
    quiz('dimension', '维数', NUMBER, 'number', (d) => {
      const [n, m] = [d.int(2, 6), d.int(2, 5)];
      const [text, a, note] = d.pick<[string, number, string]>([
        [`次数不大于 ${n} 的多项式组成的空间`, n + 1, '$1,x,\\ldots,x^n$ 是一组基'], [`$${m}\\times${n}$ 矩阵组成的空间`, m * n, '每个元素一个自由度'],
        [`${n} 阶对称矩阵组成的空间`, (n * (n + 1)) / 2, '$\\frac{n(n+1)}{2}$'], [`${n} 阶反对称矩阵组成的空间`, (n * (n - 1)) / 2, '$\\frac{n(n-1)}{2}$，对角线为 0'],
        [`$\\mathbb{R}^{${n}}$ 中满足 $x_1+x_2+\\cdots+x_{${n}}=0$ 的向量组成的空间`, n - 1, '一个方程减少一维'], [`${n} 阶上三角矩阵组成的空间`, (n * (n + 1)) / 2, '$\\frac{n(n+1)}{2}$'],
      ]);
      return { q: `求${text}的维数`, a, note };
    }, 30),
    claims('basis-facts', '基的性质', [
      ['$\\mathbb{R}^3$ 中任意 4 个向量线性相关', true, '个数大于维数'],
      ['$\\mathbb{R}^3$ 中任意 3 个向量都是一组基', false, '它们可以线性相关'],
      ['一个空间的各组基有相同的个数', true, '这个数就是维数'],
      ['$\\mathbb{R}^3$ 中 2 个向量可以张成 $\\mathbb{R}^3$', false, '最多张成一个平面'],
      ['$n$ 维空间中 $n$ 个线性无关的向量是一组基', true, '它们自动张成整个空间'],
      ['含零向量的向量组线性相关', true, '零向量的系数可以不为 0'],
      ['同一个向量在一组基下的坐标是唯一的', true, '由线性无关得到'],
      ['零空间 $\\{0\\}$ 的维数为 1', false, '维数为 0'],
    ], 25),
  ]),
  group('four-subspaces', '秩与四个基本子空间', [
    quiz('subspace-dimension', '四个子空间的维数', NUMBER, 'number', (d) => {
      const [m, n] = [d.int(2, 8), d.int(2, 8)];
      const r = d.int(1, Math.min(m, n));
      const [name, a, note] = d.pick<[string, number, string]>([['列空间', r, '等于秩 $r$'], ['零空间', n - r, '$n-r$'], ['行空间', r, '等于秩 $r$'], ['左零空间（$A^Ty=0$ 的解）', m - r, '$m-r$']]);
      return { q: `$A$ 是 $${m}\\times${n}$ 矩阵，秩为 ${r}，求它的${name}的维数`, a, note };
    }, 15),
    claims('four-subspaces-facts', '子空间的关系', [
      ['行空间与零空间互相垂直', true, '$Ax=0$ 说明 $x$ 垂直于每一行'],
      ['列空间与零空间互相垂直', false, '它们可以在不同的空间中'],
      ['列空间与左零空间互相垂直', true, '$A^Ty=0$'],
      ['行变换不改变行空间', true, '新的行是旧的行的组合'],
      ['行变换不改变列空间', false, '但它保持列的线性关系与维数'],
      ['$Ax=b$ 有解，当且仅当 $b$ 在列空间中', true, '$Ax$ 是列的组合'],
      ['$r(A)=r(A^T)$', true, '行秩等于列秩'],
      ['$r(AB)$ 可以大于 $r(A)$', false, '$AB$ 的列在 $A$ 的列空间中'],
      ['列满秩时，$Ax=0$ 只有零解', true, '$n-r=0$'],
    ], 30),
  ]),
  group('incidence-matrices', '图与关联矩阵', [
    quiz('graph-loops', '独立回路的个数', NUMBER, 'number', (d) => {
      const nodes = d.int(3, 9);
      const edges = d.int(nodes - 1, nodes + 6);
      return { q: `连通图有 ${nodes} 个顶点、${edges} 条边，有几个独立的回路？`, a: edges - nodes + 1, note: '欧拉公式：$m-n+1$，即左零空间的维数' };
    }, 20),
    quiz('incidence-rank', '关联矩阵的秩', NUMBER, 'number', (d) => {
      const [nodes, parts] = [d.int(4, 12), d.int(1, 3)];
      return { q: `图有 ${nodes} 个顶点，分成 ${parts} 个连通的部分，求关联矩阵的秩`, a: nodes - parts, note: '零空间的维数等于连通部分的个数' };
    }, 20),
    claims('incidence-facts', '关联矩阵的意义', [
      ['关联矩阵每一行恰有一个 1 和一个 $-1$', true, '每条边有一个起点与一个终点'],
      ['连通图的关联矩阵的零空间由 $(1,1,\\ldots,1)$ 张成', true, '所有顶点的电势相同时，没有电势差'],
      ['$A^Ty=0$ 是基尔霍夫电流定律', true, '流入每个顶点的电流等于流出的'],
      ['$Ax$ 给出各边上的电势差', true, '终点减起点'],
      ['回路对应的各行线性无关', false, '沿回路相加得 0，所以线性相关'],
      ['连通图的生成树有 $n$ 条边', false, '有 $n-1$ 条'],
      ['树没有回路', true, '$m=n-1$'],
      ['$A^TA$ 的对角线元素是各顶点的边数', true, '它是图的拉普拉斯矩阵'],
    ], 30),
  ]),
  group('linear-maps', '线性映射', [
    quiz('image-from-basis', '由基的像求', '输入像的坐标。', 'tuple', (d) => {
      const [a, b, x] = [some(d, 2, -5, 5), some(d, 2, -5, 5), [d.other(-5, 5), d.other(-5, 5)]];
      return { q: `线性映射 $T$ 满足 $T(1,0)=(${a})$，$T(0,1)=(${b})$，求 $T(${x})$`, a: tuple(x[0] * a[0] + x[1] * b[0], x[0] * a[1] + x[1] * b[1]), note: '$T(x,y)=xT(1,0)+yT(0,1)$' };
    }, 35),
    quiz('kernel-dimension', '核与像的维数', NUMBER, 'number', (d) => {
      const [n, m] = [d.int(3, 9), d.int(2, 9)];
      const r = d.int(1, Math.min(n, m));
      return d.is() ? { q: `线性映射 $T:\\mathbb{R}^{${n}}\\to\\mathbb{R}^{${m}}$ 的像的维数为 ${r}，求核的维数`, a: n - r, note: '核的维数与像的维数之和等于定义域的维数' } : { q: `线性映射 $T:\\mathbb{R}^{${n}}\\to\\mathbb{R}^{${m}}$ 的核的维数为 ${n - r}，求像的维数`, a: r, note: '核的维数与像的维数之和等于定义域的维数' };
    }, 20),
    claims('linear-check', '是不是线性映射', [
      ['$T(x,y)=(x+y,x-y)$ 是线性映射', true, '各分量都是一次齐次式'],
      ['$T(x,y)=(x+1,y)$ 是线性映射', false, '$T(0,0)\\ne(0,0)$'],
      ['$T(x,y)=xy$ 是线性映射', false, '$T(2x,2y)=4T(x,y)$'],
      ['求导 $f\\mapsto f\'$ 是线性映射', true, '$(af+bg)\'=af\'+bg\'$'],
      ['$f\\mapsto\\int_0^1f\\,\\mathrm{d}x$ 是线性映射', true, '积分是线性的'],
      ['$f\\mapsto f^2$ 是线性映射', false, '$(2f)^2=4f^2$'],
      ['$A\\mapsto\\det A$ 是线性映射', false, '$\\det(2A)\\ne2\\det A$（二阶以上）'],
      ['$A\\mapsto A^T$ 是线性映射', true, '$(aA+bB)^T=aA^T+bB^T$'],
      ['$x\\mapsto|x|$ 是线性映射', false, '$|-1|\\ne-|1|$'],
    ], 25),
  ]),
  group('matrix-of-map', '线性映射的矩阵', [
    quiz('plane-map-matrix', '平面变换的矩阵', ROWS, 'tuple', (d) => {
      const k = d.int(2, 9);
      const [text, rows, note] = d.pick<[string, (number | string)[][], string]>([
        ['绕原点逆时针旋转 $90^\\circ$', [[0, -1], [1, 0]], '第一列是 $(1,0)$ 的像'], ['绕原点顺时针旋转 $90^\\circ$', [[0, 1], [-1, 0]], '第一列是 $(1,0)$ 的像'],
        ['关于 $x$ 轴的对称', [[1, 0], [0, -1]], '$(x,y)\\mapsto(x,-y)$'], ['关于直线 $y=x$ 的对称', [[0, 1], [1, 0]], '$(x,y)\\mapsto(y,x)$'],
        ['关于直线 $y=-x$ 的对称', [[0, -1], [-1, 0]], '$(x,y)\\mapsto(-y,-x)$'], ['向 $x$ 轴的正投影', [[1, 0], [0, 0]], '$(x,y)\\mapsto(x,0)$'],
        ['绕原点逆时针旋转 $60^\\circ$', [['\\frac{1}{2}', '-\\frac{\\sqrt{3}}{2}'], ['\\frac{\\sqrt{3}}{2}', '\\frac{1}{2}']], '$\\begin{pmatrix}\\cos\\theta&-\\sin\\theta\\\\\\sin\\theta&\\cos\\theta\\end{pmatrix}$'],
        [`沿 $x$ 方向拉伸到 ${k} 倍`, [[k, 0], [0, 1]], '$(x,y)\\mapsto(kx,y)$'],
      ]);
      return { q: `求${text}的矩阵`, a: entries(rows), note };
    }, 35),
    quiz('derivative-matrix', '求导的矩阵', ROWS, 'tuple', (d) => {
      const [a, b] = [d.int(1, 5), d.int(-5, 5)];
      return { q: `在基 $1,x,x^2$ 下，求 $T(p)=${sum([a, 'p\''], [b, 'p'])}$ 的三阶矩阵`, a: entries([[b, a, 0], [0, b, 2 * a], [0, 0, b]]), note: '第 $j$ 列是第 $j$ 个基向量的像的坐标：$1\'=0$，$x\'=1$，$(x^2)\'=2x$' };
    }, 60),
    quiz('composed-map', '复合映射的矩阵', ROWS, 'tuple', (d) => {
      const [a, b] = [grid(d, 2, 2, -3, 3), grid(d, 2, 2, -3, 3)];
      return { q: `$S$ 的矩阵为 $${matrix(a)}$，$T$ 的矩阵为 $${matrix(b)}$，求“先作 $T$，再作 $S$”的矩阵`, a: entries(multiply(a, b)), note: '$S(Tx)=(AB)x$，先作的在右边' };
    }, 60),
  ]),
  group('change-of-basis', '基变换与相似矩阵', [
    quiz('new-coordinates', '新的坐标', '输入坐标。', 'tuple', (d) => {
      const [b, x] = [unit(d), some(d, 2, -6, 6)];
      const columns = turned(b);
      return { q: `求 $(${multiply(b, x.map((value) => [value])).flat()})$ 在基 $(${columns[0]})$、$(${columns[1]})$ 下的坐标`, a: tuple(...x), note: '解 $Bc=v$，$B$ 的列是新的基' };
    }, 60),
    quiz('similar-matrix', '相似矩阵', ROWS, 'tuple', (d) => {
      const [b, a] = [unit(d), grid(d, 2, 2, -3, 3)];
      return { q: `${A_IS(a)}，$B=${matrix(b)}$，求 $B^{-1}AB$`, a: entries(multiply(multiply(whole(inverse(b)), a), b)), note: '它是同一个映射在新的基下的矩阵' };
    }, 100),
    claims('similar-facts', '相似矩阵的性质', [
      ['相似矩阵有相同的特征值', true, '特征多项式相同'],
      ['相似矩阵有相同的特征向量', false, '特征向量随基改变'],
      ['相似矩阵有相同的行列式', true, '$\\det(B^{-1}AB)=\\det A$'],
      ['相似矩阵有相同的迹', true, '迹是特征值之和'],
      ['特征值相同的两个矩阵一定相似', false, '$\\begin{pmatrix}1&1\\\\0&1\\end{pmatrix}$ 与 $I$ 不相似'],
      ['相似矩阵有相同的秩', true, '乘以可逆矩阵不改变秩'],
      ['单位矩阵只与自己相似', true, '$B^{-1}IB=I$'],
      ['$AB$ 与 $BA$ 相似，其中 $A$ 可逆', true, '$BA=A^{-1}(AB)A$'],
    ], 25),
  ]),
]);

/** Two vectors with whole numbers and a right angle between them. */
const QR: [number[], number[]][] = [[[3, 4], [1, 2]], [[3, 4], [5, 0]], [[4, 3], [5, 10]], [[5, 12], [13, 0]], [[3, 4], [0, 5]], [[6, 8], [5, 5]]];

export const orthogonality = group('orthogonal-geometry', '正交与投影', [
  group('orthogonality', '正交的向量与子空间', [
    quiz('orthogonal-value', '使向量垂直', '输入 k。', 'number', (d) => {
      const [a, b] = [[...some(d, 3, -5, 5), d.other(-5, 5)], some(d, 3, -5, 5)];
      return { q: `$(${a})$ 与 $(${b},k)$ 垂直，求 $k$`, a: fr(-dot(a.slice(0, 3), b), a[3]), note: '数量积为 0' };
    }, 35),
    quiz('complement-dimension', '正交补的维数', NUMBER, 'number', (d) => {
      const n = d.int(3, 12);
      const k = d.int(1, n - 1);
      return { q: `$\\mathbb{R}^{${n}}$ 的子空间 $V$ 的维数为 ${k}，求 $V^{\\perp}$ 的维数`, a: n - k, note: '两者之和为 $n$' };
    }, 15),
    quiz('complement-vector', '垂直于两个向量', '输入向量，第一个不为 0 的分量取正，各分量为互质的整数。', 'tuple', (d) => {
      for (;;) {
        const [a, b] = [vector(d, 3, -2, 3), vector(d, 3, -2, 3)];
        const n = reduced(cross(a, b));
        const first = n.find(Boolean);
        if (first) return { q: `求与 $(${a})$、$(${b})$ 都垂直的向量`, a: tuple(...n.map((value) => value * Math.sign(first) || 0)), note: '解两个方程，或用向量积' };
      }
    }, 75),
    claims('orthogonal-facts', '正交的性质', [
      ['两两垂直的非零向量线性无关', true, '与其中一个作数量积'],
      ['$V$ 与 $V^{\\perp}$ 的交只有零向量', true, '$v\\cdot v=0$ 推出 $v=0$'],
      ['$(V^{\\perp})^{\\perp}=V$', true, '在有限维空间中'],
      ['三维空间中，两个垂直的平面（过原点）是正交的子空间', false, '它们的交线与自己不垂直'],
      ['$|u+v|^2=|u|^2+|v|^2$，当且仅当 $u\\perp v$', true, '勾股定理'],
      ['若 $u\\perp v$ 且 $v\\perp w$，则 $u\\perp w$', false, '取 $w=u$'],
      ['零空间是行空间的正交补', true, '维数之和为 $n$'],
    ], 25),
  ]),
  group('projections', '投影', [
    quiz('project-on-line', '到直线的投影', VECTOR, 'tuple', (d) => {
      const [a, b] = [vector(d, d.int(2, 3), -3, 3), [] as number[]];
      b.push(...some(d, a.length, -5, 5));
      return { q: `求 $(${b})$ 在 $(${a})$ 方向上的投影向量`, a: tuple(...a.map((value) => fr(value * dot(a, b), size(a)))), note: '$\\frac{a\\cdot b}{a\\cdot a}a$' };
    }, 50),
    quiz('project-on-plane', '到平面的投影', VECTOR, 'tuple', (d) => {
      const [n, b] = [d.pick([[1, 1, 1], [1, 1, 0], [1, -1, 0], [1, 2, 2], [2, 1, 2], [1, 1, -1], [1, 2, -1]]), some(d, 3, -5, 5)];
      const factor = fr(dot(n, b), size(n));
      return { q: `求 $(${b})$ 在平面 $${sum([n[0], 'x'], [n[1], 'y'], [n[2], 'z'])}=0$ 上的投影`, a: tuple(...b.map((value, place) => fr(value).minus(factor.times(n[place])))), note: '减去法向量方向上的投影' };
    }, 75),
    quiz('projection-matrix', '投影矩阵', ROWS, 'tuple', (d) => {
      const a = [d.int(1, 4), d.other(-4, 4)];
      return { q: `求到直线 $(${a})t$ 的投影矩阵`, a: entries(a.map((x) => a.map((y) => fr(x * y, size(a))))), note: '$P=\\frac{aa^T}{a^Ta}$' };
    }, 50),
    claims('projection-facts', '投影矩阵的性质', [
      ['投影矩阵满足 $P^2=P$', true, '再投影一次不改变'],
      ['正投影的矩阵是对称矩阵', true, '$P^T=P$'],
      ['投影矩阵的特征值只有 0 与 1', true, '由 $P^2=P$ 得到'],
      ['不是单位矩阵的投影矩阵可逆', false, '它把误差的方向变为 0'],
      ['投影矩阵的迹等于子空间的维数', true, '迹是特征值之和'],
      ['$I-P$ 也是投影矩阵', true, '它投影到正交补'],
      ['$b-Pb$ 与子空间垂直', true, '误差垂直于子空间'],
      ['$P=A(A^TA)^{-1}A^T$ 要求 $A$ 是方阵', false, '要求 $A$ 的列线性无关'],
    ], 25),
  ]),
  group('least-squares', '最小二乘法', [
    quiz('fit-line', '拟合直线', '输入 $y=a+bx$ 的 a, b。', 'tuple', (d) => {
      const [x, y] = [d.pick([[-1, 0, 1], [0, 1, 2], [-2, 0, 2], [0, 1, 3], [1, 2, 3]]), some(d, 3, -3, 6)];
      const [sx, sy, sxx, sxy] = [x, y, x.map((value) => value * value), x.map((value, place) => value * y[place])].map((all) => all.reduce((one, other) => one + other, 0));
      const b = fr(3 * sxy - sx * sy, 3 * sxx - sx * sx);
      return { q: `求 ${x.map((value, place) => `$(${value},${y[place]})$`).join('、')} 的最小二乘直线 $y=a+bx$`, a: tuple(fr(sy, 3).minus(b.times(fr(sx, 3))), b), note: '正规方程 $A^TA\\hat{x}=A^Tb$' };
    }, 120),
    quiz('fit-constant', '最佳常数与比例', '输入最小二乘解。', 'number', (d) => {
      const [a, b] = [vector(d, 3, -3, 3), some(d, 3, -5, 5)];
      return { q: `求 $x$，使 $\\left|${column(...a)}x-${column(...b)}\\right|$ 最小`, a: fr(dot(a, b), size(a)), note: '$\\hat{x}=\\frac{a^Tb}{a^Ta}$' };
    }, 40),
    claims('least-squares-facts', '最小二乘的意义', [
      ['误差向量 $b-A\\hat{x}$ 与 $A$ 的列空间垂直', true, '这就是正规方程'],
      ['最小二乘解使 $Ax=b$ 严格成立', false, '只有 $b$ 在列空间中时才成立'],
      ['$A$ 的列线性无关时，$A^TA$ 可逆', true, '$|Ax|^2=x^TA^TAx$'],
      ['$A\\hat{x}$ 是 $b$ 在列空间上的投影', true, '它是列空间中最近的点'],
      ['拟合直线（含常数项）时，各误差之和为 0', true, '误差与 $(1,\\ldots,1)$ 垂直'],
      ['最小二乘法使误差的绝对值之和最小', false, '它使平方和最小'],
      ['最小二乘直线总是过点 $(\\bar{x},\\bar{y})$', true, '由第一个正规方程得到'],
      ['离群的点对最小二乘直线没有影响', false, '平方使它的影响很大'],
    ], 25),
  ]),
  group('gram-schmidt', '格拉姆-施密特正交化', [
    quiz('second-orthogonal', '第二个正交向量', VECTOR, 'tuple', (d) => {
      const [a, b] = [vector(d, 3, -2, 2), some(d, 3, -4, 4)];
      const factor = fr(dot(a, b), size(a));
      return { q: `$a=(${a})$，$b=(${b})$，求 $b$ 减去它在 $a$ 上的投影`, a: tuple(...b.map((value, place) => fr(value).minus(factor.times(a[place])))), note: '$B=b-\\frac{a\\cdot b}{a\\cdot a}a$' };
    }, 60),
    quiz('qr-entries', '正交三角分解', '输入 $r_{11},r_{12},r_{22}$，$r_{11}$、$r_{22}$ 为正。', 'tuple', (d) => {
      const [[a, b], k] = [d.pick(QR), d.int(1, 3)];
      const u = a.map((value) => value * k);
      const length = Math.sqrt(size(u));
      return { q: `$${matrix([[u[0], b[0]], [u[1], b[1]]])}=QR$，$R=${matrix([['r_{11}', 'r_{12}'], [0, 'r_{22}']])}$，求 $R$ 的元素`, a: tuple(length, fr(dot(u, b), length), fr(Math.abs(det2([u, b])), length)), note: '$r_{11}=|a|$，$r_{12}=q_1\\cdot b$，$r_{11}r_{22}=|\\det A|$' };
    }, 90),
  ]),
  group('orthogonal-matrices', '正交矩阵', [
    quiz('orthogonal-entry', '正交矩阵的元素', '输入 $a,b$，其中 $\\det Q=1$。', 'tuple', (d) => {
      const [x, y, r] = d.pick(TRIPLES);
      const [p, q] = [d.sign() * x, d.sign() * y];
      return { q: `$Q=${matrix([[fr(p, r), 'a'], [fr(q, r), 'b']])}$ 是正交矩阵，$\\det Q=1$，求 $a$、$b$`, a: tuple(fr(-q, r), fr(p, r)), note: '第二列是第一列旋转 $90^\\circ$' };
    }, 40),
    quiz('orthogonal-check', '是不是正交矩阵', YES_NO, 'word', (d) => {
      const [[x, y, r], kind] = [d.pick(TRIPLES), d.int(0, 3)];
      const rows = [[[x, -y], [y, x]], [[x, y], [y, -x]], [[x, y], [y, x]], [[x, y], [-x, y]]][kind];
      return { q: `$\\frac{1}{${r}}${matrix(rows)}$ 是正交矩阵吗？`, a: yes(kind < 2), note: '列的长度为 1，且互相垂直' };
    }, 30),
    claims('orthogonal-matrix-facts', '正交矩阵的性质', [
      ['$Q^{-1}=Q^T$', true, '$Q^TQ=I$'],
      ['$|Qx|=|x|$', true, '它保持长度'],
      ['正交矩阵的行列式一定是 1', false, '也可以是 $-1$'],
      ['两个正交矩阵之积是正交矩阵', true, '$(PQ)^TPQ=I$'],
      ['两个正交矩阵之和是正交矩阵', false, '$I+I=2I$'],
      ['实正交矩阵的特征值的绝对值都是 1', true, '长度不变'],
      ['正交矩阵的行也是标准正交的', true, '$QQ^T=I$'],
      ['列互相垂直的方阵一定是正交矩阵', false, '列的长度还要是 1'],
    ], 25),
  ]),
  group('inner-products', '内积空间与函数空间', [
    quiz('function-inner-product', '函数的内积', NUMBER, 'number', (d) => {
      const [m, n, isEven] = [d.int(0, 4), d.int(0, 4), d.is()];
      return { q: `$\\langle f,g\\rangle=\\int_{${isEven ? -1 : 0}}^1f(x)g(x)\\,\\mathrm{d}x$，求 $\\langle ${power('x', m)},${power('x', n)}\\rangle$`, a: isEven ? ((m + n) % 2 ? 0 : fr(2, m + n + 1)) : fr(1, m + n + 1), note: '奇函数在 $[-1,1]$ 上的积分为 0' };
    }, 40),
    quiz('function-norm', '函数的长度', VALUE, 'value', (d) => {
      const [k, n] = [d.int(1, 9), d.int(0, 4)];
      return { q: `$\\langle f,g\\rangle=\\int_0^1f(x)g(x)\\,\\mathrm{d}x$，求 $f(x)=${n ? `${k === 1 ? '' : k}${power('x', n)}` : k}$ 的长度`, a: surd(fr(k, 2 * n + 1), 2 * n + 1), note: '$\\|f\\|=\\sqrt{\\langle f,f\\rangle}$' };
    }, 40),
    quiz('function-projection', '函数的投影', '输入 c。', 'number', (d) => {
      const [m, n] = [d.int(1, 3), d.int(0, 5)];
      return { q: `在 $[0,1]$ 上，求 $c$，使 $\\int_0^1(${power('x', n === m ? n + 1 : n)}-c\\,${power('x', m)})^2\\,\\mathrm{d}x$ 最小`, a: fr(2 * m + 1, (n === m ? n + 1 : n) + m + 1), note: '$c=\\frac{\\langle f,g\\rangle}{\\langle g,g\\rangle}$' };
    }, 60),
    claims('inner-product-facts', '内积的性质', [
      ['$|\\langle u,v\\rangle|\\le\\|u\\|\\|v\\|$', true, '柯西-施瓦茨不等式'],
      ['$\\|u+v\\|\\le\\|u\\|+\\|v\\|$', true, '三角不等式'],
      ['$\\langle u,v\\rangle=u_1v_1-u_2v_2$ 是 $\\mathbb{R}^2$ 上的内积', false, '$\\langle u,u\\rangle$ 可以为负'],
      ['$\\langle u,v\\rangle=2u_1v_1+3u_2v_2$ 是 $\\mathbb{R}^2$ 上的内积', true, '它是正定的'],
      ['$1$ 与 $x$ 在 $[-1,1]$ 上正交', true, '$\\int_{-1}^1x\\,\\mathrm{d}x=0$'],
      ['$1$ 与 $x$ 在 $[0,1]$ 上正交', false, '积分为 $\\frac{1}{2}$'],
      ['$\\sin x$ 与 $\\cos x$ 在 $[0,2\\pi]$ 上正交', true, '$\\int\\sin x\\cos x\\,\\mathrm{d}x=0$'],
      ['$\\langle u,v\\rangle=0$ 说明 $u=0$ 或 $v=0$', false, '它们正交'],
    ], 25),
  ]),
]);

/** Two different eigenvalues from a small range. */
const two = (d: Dice, low = -4, high = 5) => d.several(2, low, high) as [number, number];

export const eigen = group('eigen-theory', '特征值与矩阵分解', [
  group('eigenvalues', '特征值与特征向量', [
    quiz('find-eigenvalues', '求特征值', LIST, 'list', (d) => {
      const [a, b] = two(d);
      const { rows } = withValues(d, a, b);
      return { q: `求 $${matrix(rows)}$ 的特征值`, a: `${a},${b}`, note: '解 $\\lambda^2-(\\text{迹})\\lambda+\\det A=0$' };
    }, 60),
    quiz('find-eigenvector', '求特征向量', '输入特征向量的第二个分量。', 'number', (d) => {
      for (;;) {
        const [[a, b], isFirst] = [two(d), d.is()];
        const { rows, base } = withValues(d, a, b);
        const v = turned(base)[isFirst ? 0 : 1];
        if (v[0]) return { q: `$${matrix(rows)}$ 的一个特征值为 ${isFirst ? a : b}，对应的特征向量为 $(1,t)$，求 $t$`, a: fr(v[1], v[0]), note: '解 $(A-\\lambda I)x=0$' };
      }
    }, 50),
    quiz('trace-determinant', '迹与行列式', '输入另一个特征值。', 'number', (d) => {
      const [a, b, c, isTrace] = [d.other(-6, 6), d.other(-6, 6), d.other(-4, 4), d.is()];
      return isTrace ? { q: `三阶矩阵的迹为 ${a + b + c}，两个特征值为 ${a} 与 ${b}，求第三个特征值`, a: c, note: '特征值之和等于迹' } : { q: `三阶矩阵的行列式为 ${a * b * c}，两个特征值为 ${a} 与 ${b}，求第三个特征值`, a: c, note: '特征值之积等于行列式' };
    }, 25),
    quiz('eigenvalue-of-function', '矩阵多项式的特征值', NUMBER, 'number', (d) => {
      const [x, k, kind] = [d.other(-4, 5), d.int(1, 5), d.int(0, 3)];
      const [text, a] = [[`A^2`, x * x], ['A^{-1}', fr(1, x)], [`A+${k === 1 ? '' : k}I`, x + k], [`A^2-${k === 1 ? '' : k}A`, x * x - k * x]][kind];
      return { q: `$A$ 的一个特征值为 ${x}，求 $${text}$ 的对应的特征值`, a, note: '特征向量不变，$p(A)$ 的特征值为 $p(\\lambda)$' };
    }, 25),
  ]),
  group('complex-eigenvalues', '复特征值', [
    quiz('find-complex-eigenvalues', '求复特征值', LIST, 'list', (d) => {
      const [a, b, k, isPlain] = [d.int(-4, 4), d.int(1, 5), d.int(1, 3), d.is()];
      const rows = isPlain ? [[a, -b], [b, a]] : [[a + k, -(k * k + b * b)], [1, a - k]];
      const text = b === 1 ? 'i' : `${b}i`;
      return { q: `求 $${matrix(rows)}$ 的特征值`, a: a ? `${a}+${text},${a}-${text}` : `${text},-${text}`, note: '判别式为负，两个特征值共轭' };
    }, 60),
    quiz('rotation-scale', '伸缩与旋转', '输入伸缩的倍数。', 'value', (d) => {
      const [a, b] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${matrix([[a, -b], [b, a]])}$ 是旋转与伸缩的复合，求伸缩的倍数`, a: root(a * a + b * b), note: '$|\\lambda|=\\sqrt{a^2+b^2}$' };
    }, 30),
    claims('complex-eigen-facts', '复特征值的性质', [
      ['实矩阵的复特征值成共轭对出现', true, '特征多项式的系数是实数'],
      ['三阶实矩阵至少有一个实特征值', true, '三次实系数多项式至少有一个实根'],
      ['旋转 $90^\\circ$ 的矩阵有实特征值', false, '特征值为 $\\pm i$'],
      ['$|\\lambda|<1$ 的复特征值使 $A^nx$ 趋于 0', true, '$|\\lambda^n|\\to0$'],
      ['二阶实矩阵的特征值为 $2\\pm3i$，则行列式为 13', true, '$(2+3i)(2-3i)=13$'],
      ['二阶实矩阵的特征值为 $2\\pm3i$，则迹为 6', false, '迹为 4'],
      ['实对称矩阵可以有不是实数的特征值', false, '它的特征值都是实数'],
    ], 25),
  ]),
  group('diagonalization', '对角化', [
    quiz('rebuild-matrix', '由特征值与特征向量求矩阵', ROWS, 'tuple', (d) => {
      const [a, b] = two(d, -3, 4);
      const { rows, base } = withValues(d, a, b);
      const [u, v] = turned(base);
      return { q: `$A(${u})=${times(a)}(${u})$，$A(${v})=${times(b)}(${v})$，求二阶矩阵 $A$`, a: entries(rows), note: '$A=S\\Lambda S^{-1}$，$S$ 的列是特征向量' };
    }, 120),
    quiz('diagonalizable-check', '能否对角化', YES_NO, 'word', (d) => {
      const [a, b, c] = [d.int(-4, 4), d.is() ? null : d.int(-4, 4), d.int(0, 3)];
      const other = b ?? a;
      return { q: `$${matrix([[a, c], [0, other]])}$ 可以对角化吗？`, a: yes(a !== other || c === 0), note: '特征值不同时可以；特征值相同时，只有对角矩阵才可以' };
    }, 25),
    claims('diagonal-facts', '对角化的条件', [
      ['$n$ 个不同的特征值保证可以对角化', true, '不同特征值的特征向量线性无关'],
      ['有重复的特征值时，一定不能对角化', false, '单位矩阵是反例'],
      ['能对角化的矩阵一定可逆', false, '特征值可以为 0'],
      ['可逆的矩阵一定能对角化', false, '$\\begin{pmatrix}1&1\\\\0&1\\end{pmatrix}$ 不能'],
      ['$A=S\\Lambda S^{-1}$ 时，$A^k=S\\Lambda^kS^{-1}$', true, '中间的 $S^{-1}S$ 消去'],
      ['$S$ 的列可以按任意的次序排列', true, '$\\Lambda$ 的次序要相应改变'],
      ['几何重数可以大于代数重数', false, '它总是不大于代数重数'],
      ['实对称矩阵总能对角化', true, '谱定理'],
    ], 25),
  ]),
  group('matrix-powers', '矩阵的幂与线性递推', [
    quiz('power-entry', '矩阵的幂', ROWS, 'tuple', (d) => {
      const [[a, b], n] = [two(d, -2, 3), d.int(3, 5)];
      const { rows } = withValues(d, a, b);
      return { q: `求 $${matrix(rows)}^{${n}}$`, a: entries(Array.from({ length: n - 1 }).reduce<number[][]>((all) => multiply(all, rows), rows)), note: '$A^n=S\\Lambda^nS^{-1}$' };
    }, 150),
    quiz('recurrence-growth', '递推数列的增长', '输入 $\\lim\\frac{a_{n+1}}{a_n}$。', 'value', (d) => {
      const [p, q] = [d.int(1, 6), d.int(1, 6)];
      const gap = p * p + 4 * q;
      const answer = isSquare(gap) ? fr(p + Math.sqrt(gap), 2) : sumOfRoots([[fr(p, 2), 1], [fr(squareParts(gap)[0], 2), squareParts(gap)[1]]]);
      return { q: `$a_0=0$，$a_1=1$，$a_{n+1}=${sum([p, 'a_n'], [q, 'a_{n-1}'])}$，求相邻两项之比的极限`, a: answer, note: '绝对值最大的特征值，即 $x^2=px+q$ 的正根' };
    }, 60),
    quiz('power-on-vector', '作用在特征向量的和上', VECTOR, 'tuple', (d) => {
      const [a, b, n, u, v] = [d.pick([1, 2, -1]), d.pick([3, -2, 0]), d.int(3, 5), d.pick([[1, 1], [1, 0], [2, 1]]), d.pick([[1, -1], [0, 1], [-1, 1]])];
      return { q: `$Au=${a === 1 ? '' : a === -1 ? '-' : a}u$，$Av=${b}v$，$u=(${u})$，$v=(${v})$，求 $A^{${n}}(u+v)$`, a: tuple(...u.map((value, place) => a ** n * value + b ** n * v[place])), note: '$A^n(u+v)=\\lambda_1^nu+\\lambda_2^nv$' };
    }, 45),
  ]),
  group('markov-matrices', '马尔可夫矩阵', [
    quiz('steady-state', '稳定状态', '输入两个分量，它们的和为 1。', 'tuple', (d) => {
      const [p, q] = [d.int(1, 9), d.int(1, 9)];
      return { q: `求马尔可夫矩阵 $${matrix([[(10 - p) / 10, q / 10], [p / 10, (10 - q) / 10]])}$ 的稳定状态`, a: tuple(fr(q, p + q), fr(p, p + q)), note: '解 $Ax=x$，各列的和为 1' };
    }, 60),
    quiz('markov-step', '走一步', '输入下一步的两个分量。', 'tuple', (d) => {
      const [p, q, x] = [d.int(1, 9), d.int(1, 9), d.int(1, 9)];
      const first = ((10 - p) * x + q * (10 - x)) / 100;
      return { q: `求 $${matrix([[(10 - p) / 10, q / 10], [p / 10, (10 - q) / 10]])}${column(x / 10, (10 - x) / 10)}$`, a: tuple(Number(first.toFixed(2)), Number((1 - first).toFixed(2))), note: '结果的两个分量之和仍为 1' };
    }, 45),
    claims('markov-facts', '马尔可夫矩阵的性质', [
      ['马尔可夫矩阵总有特征值 1', true, '各列之和为 1，所以 $A-I$ 的行线性相关'],
      ['马尔可夫矩阵的特征值的绝对值可以大于 1', false, '它们都不大于 1'],
      ['各元素都为正时，$A^n$ 趋于各列都是稳定状态的矩阵', true, '其余的特征值的幂趋于 0'],
      ['两个马尔可夫矩阵之积是马尔可夫矩阵', true, '各列之和仍为 1'],
      ['$\\begin{pmatrix}0&1\\\\1&0\\end{pmatrix}$ 的幂收敛', false, '它在两个矩阵之间交替，特征值为 $\\pm1$'],
      ['稳定状态与初始状态有关，即使各元素都为正', false, '此时稳定状态唯一'],
      ['第二大的特征值决定收敛的快慢', true, '误差约为 $\\lambda_2^n$'],
    ], 25),
  ]),
  group('symmetric-matrices', '对称矩阵与谱定理', [
    quiz('symmetric-eigenvalues', '对称矩阵的特征值', LIST, 'list', (d) => {
      const [a, b] = [d.int(-6, 6), d.other(-6, 6)];
      return { q: `求 $${matrix([[a, b], [b, a]])}$ 的特征值`, a: `${a - b},${a + b}`, note: '特征向量为 $(1,1)$ 与 $(1,-1)$' };
    }, 35),
    quiz('other-eigenvector', '垂直的特征向量', '输入 t。', 'number', (d) => {
      const [p, q] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `二阶实对称矩阵有两个不同的特征值，一个特征向量为 $(${p},${q})$，另一个为 $(1,t)$，求 $t$`, a: fr(-p, q), note: '不同特征值的特征向量互相垂直' };
    }, 25),
    claims('symmetric-facts', '谱定理', [
      ['实对称矩阵的特征值都是实数', true, '谱定理'],
      ['实对称矩阵可以写成 $Q\\Lambda Q^T$，$Q$ 为正交矩阵', true, '谱定理'],
      ['特征值都是实数的矩阵一定对称', false, '例如 $\\begin{pmatrix}1&1\\\\0&2\\end{pmatrix}$'],
      ['实对称矩阵的特征值都为正', false, '例如 $-I$'],
      ['对称矩阵的正主元的个数等于正特征值的个数', true, '惯性定理'],
      ['两个对称矩阵之积一定对称', false, '$(AB)^T=BA$'],
      ['$A=\\lambda_1q_1q_1^T+\\cdots+\\lambda_nq_nq_n^T$', true, '谱分解'],
      ['反对称实矩阵的特征值都是实数', false, '它们是纯虚数或 0'],
    ], 25),
  ]),
  group('hermitian-matrices', '埃尔米特矩阵与酉矩阵', [
    quiz('complex-length', '复向量的长度', VALUE, 'value', (d) => {
      const [a, b, c, e] = [d.int(-4, 4), d.other(-4, 4), d.int(-4, 4), d.int(-4, 4)];
      return { q: `求复向量 $(${sum([a, ''], [b, 'i'])},\\;${sum([c, ''], [e, 'i'])})$ 的长度`, a: root(a * a + b * b + c * c + e * e), note: '$\\|z\\|^2=\\bar{z}^Tz=\\sum|z_k|^2$' };
    }, 25),
    quiz('hermitian-eigenvalues', '埃尔米特矩阵的特征值', LIST, 'list', (d) => {
      const [a, [x, y, r]] = [d.int(-5, 5), d.pick(TRIPLES)];
      const [p, q] = d.is() ? [x, y] : [0, d.int(1, 6)];
      const length = p ? r : q;
      return { q: `求 $${matrix([[a, sum([p, ''], [-q, 'i'])], [sum([p, ''], [q, 'i']), a]])}$ 的特征值`, a: `${a - length},${a + length}`, note: '$(a-\\lambda)^2=|b|^2$，特征值是实数' };
    }, 50),
    claims('hermitian-facts', '性质', [
      ['埃尔米特矩阵的对角线元素是实数', true, '$a_{kk}=\\overline{a_{kk}}$'],
      ['埃尔米特矩阵的特征值是实数', true, '与实对称矩阵相同'],
      ['$\\begin{pmatrix}1&i\\\\i&1\\end{pmatrix}$ 是埃尔米特矩阵', false, '右上角应为 $-i$'],
      ['$\\begin{pmatrix}0&-i\\\\i&0\\end{pmatrix}$ 是埃尔米特矩阵', true, '共轭转置等于自身'],
      ['酉矩阵满足 $U^HU=I$', true, '$U^H$ 是共轭转置'],
      ['酉矩阵的特征值都是实数', false, '它们的绝对值为 1'],
      ['实的酉矩阵就是正交矩阵', true, '实数的共轭是自身'],
      ['$iA$ 是埃尔米特矩阵，其中 $A\\ne0$ 是埃尔米特矩阵', false, '$(iA)^H=-iA$'],
    ], 25),
  ]),
  group('quadratic-forms', '二次型与正定矩阵', [
    quiz('form-matrix', '二次型的矩阵', '输入 $a,b,c$，矩阵为 $\\begin{pmatrix}a&b\\\\b&c\\end{pmatrix}$。', 'tuple', (d) => {
      const [a, b, c] = [d.other(-9, 9), d.other(-9, 9), d.other(-9, 9)];
      return { q: `求二次型 $${sum([a, 'x^2'], [b, 'xy'], [c, 'y^2'])}$ 的对称矩阵`, a: tuple(a, fr(b, 2), c), note: '$xy$ 的系数平分到两个位置' };
    }, 25),
    quiz('positive-range', '正定的条件', '输入 k 的取值范围。', 'set', (d) => {
      const [a, b] = [d.int(1, 6), d.int(1, 6)];
      if (d.is()) return { q: `$${matrix([[a, b], [b, 'k']])}$ 正定，求 $k$ 的取值范围`, a: above(fr(b * b, a)), note: '各阶顺序主子式为正：$a>0$，$ak-b^2>0$' };
      return { q: `$${matrix([[a * a, 'k'], ['k', b * b]])}$ 正定，求 $k$ 的取值范围`, a: open(-a * b, a * b), note: '行列式为正' };
    }, 40),
    quiz('form-kind', '二次型的类型', '输入 1 正定、2 负定、3 不定、4 半正定或半负定。', 'word', (d) => {
      const [a, b, c] = d.is(0.3) ? [d.sign(), 2, 0] : [d.other(-5, 5), d.other(-6, 6), d.other(-5, 5)];
      const last = c || a;
      const gap = 4 * a * last - b * b;
      const kind = gap < 0 ? 3 : gap === 0 ? 4 : a > 0 ? 1 : 2;
      return { q: `二次型 $${sum([a, 'x^2'], [b, 'xy'], [last, 'y^2'])}$ 属于哪一类？`, a: [`${kind}`, ['正定', '负定', '不定', '半定'][kind - 1]], note: '$4ac-b^2>0$ 时由 $a$ 的符号决定；小于 0 时不定；等于 0 时半定' };
    }, 45),
  ]),
  group('svd', '奇异值分解', [
    quiz('singular-values', '奇异值', '输入两个奇异值，从大到小。', 'tuple', (d) => {
      const [a, b, c, isPlain] = [d.int(1, 9), d.int(1, 9), d.int(1, 3), d.is()];
      if (isPlain) return { q: `求 $${matrix([[0, a * d.sign()], [b * d.sign(), 0]])}$ 的奇异值`, a: tuple(Math.max(a, b), Math.min(a, b)), note: '$\\sigma=\\sqrt{\\lambda(A^TA)}$，总不为负' };
      // The columns are orthogonal, so their lengths are the singular values.
      const [[x, y, r], k] = [d.pick(TRIPLES), c + 1];
      return { q: `求 $${matrix([[x * k, -y], [y * k, x]])}$ 的奇异值`, a: tuple(r * k, r), note: '$A^TA$ 是对角矩阵，奇异值是各列的长度' };
    }, 60),
    quiz('rank-one-singular', '秩为 1 的矩阵', '输入不为 0 的奇异值。', 'value', (d) => {
      const [u, v] = [vector(d, 2, -3, 3), vector(d, 2, -3, 3)];
      return { q: `求 $${matrix(u.map((x) => v.map((y) => x * y)))}$ 的不为 0 的奇异值`, a: root(size(u) * size(v)), note: '$A=uv^T$，$\\sigma=|u||v|$' };
    }, 60),
    claims('svd-facts', '奇异值分解的性质', [
      ['每个实矩阵都有奇异值分解', true, '不要求方阵或可对角化'],
      ['奇异值可以为负', false, '它们是平方根'],
      ['不为 0 的奇异值的个数等于秩', true, '$U$、$V$ 可逆'],
      ['奇异值总等于特征值的绝对值', false, '对称矩阵才是这样'],
      ['$A$ 与 $A^T$ 有相同的非零奇异值', true, '$A^TA$ 与 $AA^T$ 的非零特征值相同'],
      ['$\\sigma_1=\\max\\frac{|Ax|}{|x|}$', true, '最大的伸长倍数'],
      ['保留最大的 $k$ 个奇异值，得到秩为 $k$ 的最佳近似', true, '埃卡特-杨定理'],
      ['方阵的奇异值之积等于 $|\\det A|$', true, '$|\\det U|=|\\det V|=1$'],
    ], 25),
  ]),
  group('pseudoinverse', '伪逆', [
    quiz('pseudo-column', '列向量的伪逆', '输入各元素。', 'tuple', (d) => {
      const a = vector(d, d.int(2, 3), -4, 4);
      return { q: `求 $${column(...a)}$ 的伪逆`, a: tuple(...a.map((value) => fr(value, size(a)))), note: '$a^{+}=\\frac{a^T}{a^Ta}$' };
    }, 35),
    quiz('pseudo-diagonal', '对角矩阵的伪逆', ROWS, 'tuple', (d) => {
      const [a, b] = [d.other(-9, 9), d.is() ? 0 : d.other(-9, 9)];
      return { q: `求 $${matrix([[a, 0], [0, b]])}$ 的伪逆`, a: entries([[fr(1, a), 0], [0, b ? fr(1, b) : 0]]), note: '不为 0 的取倒数，为 0 的仍为 0' };
    }, 25),
    claims('pseudo-facts', '伪逆的性质', [
      ['$A$ 可逆时，$A^{+}=A^{-1}$', true, '伪逆推广了逆矩阵'],
      ['$A^{+}b$ 是长度最小的最小二乘解', true, '它在行空间中'],
      ['$AA^{+}=I$ 总成立', false, '$AA^{+}$ 是到列空间的投影'],
      ['$A^{+}A$ 是到行空间的投影', true, '它在零空间上为 0'],
      ['列满秩时，$A^{+}=(A^TA)^{-1}A^T$', true, '左逆'],
      ['零矩阵没有伪逆', false, '它的伪逆是零矩阵（转置的大小）'],
      ['$(A^{+})^{+}=A$', true, '奇异值的倒数再取倒数'],
      ['$m\\times n$ 矩阵的伪逆也是 $m\\times n$ 矩阵', false, '它是 $n\\times m$ 矩阵'],
    ], 25),
  ]),
  group('principal-components', '主成分分析', [
    quiz('explained-share', '解释的方差比例', '输入比例。', 'number', (d) => {
      const values = d.several(3, 1, 12).reverse();
      const count = d.int(1, 2);
      return { q: `协方差矩阵的特征值为 ${values.join('、')}，前 ${count} 个主成分解释了总方差的多少？`, a: fr(values.slice(0, count).reduce((all, value) => all + value, 0), values.reduce((all, value) => all + value, 0)), note: '特征值之比，总方差是特征值之和' };
    }, 30),
    quiz('first-component', '第一主成分', '输入 t。', 'number', (d) => {
      const [a, b] = [d.int(3, 9), d.sign() * d.int(1, 2)];
      if (d.is()) return { q: `协方差矩阵为 $${matrix([[a, b], [b, a]])}$，第一主成分的方向为 $(1,t)$，求 $t$`, a: Math.sign(b), note: '最大的特征值 $a+|b|$ 对应的特征向量' };
      const [p, q, low, high] = [d.int(1, 3), d.int(1, 3), d.int(1, 2), d.int(3, 5)];
      // high and low are the eigenvalues, divided by the length of (p, q) squared.
      return { q: `协方差矩阵为 $${matrix([[high * p * p + low * q * q, (high - low) * p * q], [(high - low) * p * q, high * q * q + low * p * p]])}$，第一主成分的方向为 $(1,t)$，求 $t$`, a: fr(q, p), note: '最大的特征值对应的特征向量' };
    }, 75),
    claims('component-facts', '主成分的意义', [
      ['主成分是协方差矩阵的特征向量', true, '方差就是特征值'],
      ['第一主成分是方差最大的方向', true, '它使 $u^TSu$ 最大'],
      ['做主成分分析前，要减去平均值', true, '协方差用中心化的数据'],
      ['不同的主成分互相垂直', true, '协方差矩阵是对称的'],
      ['改变一个变量的单位不影响主成分', false, '方差随单位改变，所以常先标准化'],
      ['主成分的得分之间不相关', true, '协方差矩阵被对角化'],
      ['主成分可以由中心化数据矩阵的奇异值分解得到', true, '右奇异向量就是主成分'],
      ['最小二乘直线与第一主成分总是相同', false, '前者看竖直的误差，后者看垂直的距离'],
    ], 30),
  ]),
  group('jordan-form', '重特征值与若尔当标准形', [
    quiz('jordan-power', '若尔当块的幂', '输入右上角的元素。', 'number', (d) => {
      const [a, n] = [d.other(-3, 4), d.int(2, 6)];
      return { q: `求 $${matrix([[a, 1], [0, a]])}^{${n}}$ 右上角的元素`, a: n * a ** (n - 1), note: '$\\begin{pmatrix}\\lambda&1\\\\0&\\lambda\\end{pmatrix}^n=\\begin{pmatrix}\\lambda^n&n\\lambda^{n-1}\\\\0&\\lambda^n\\end{pmatrix}$' };
    }, 30),
    quiz('block-count', '若尔当块的个数', NUMBER, 'number', (d) => {
      const n = d.int(3, 8);
      const r = d.int(1, n - 1);
      return { q: `${n} 阶矩阵 $A$ 只有一个特征值 $\\lambda$，$A-\\lambda I$ 的秩为 ${r}，有几个若尔当块？`, a: n - r, note: '块的个数等于线性无关的特征向量的个数' };
    }, 25),
    claims('jordan-facts', '若尔当标准形的性质', [
      ['每个复方阵都相似于若尔当标准形', true, '对角矩阵是特殊情形'],
      ['能对角化时，每个若尔当块都是一阶的', true, '没有对角线上方的 1'],
      ['$\\begin{pmatrix}2&1\\\\0&2\\end{pmatrix}$ 有两个线性无关的特征向量', false, '只有 $(1,0)$ 的倍数'],
      ['$A-\\lambda I$ 在一个 $k$ 阶若尔当块上的 $k$ 次幂为 0', true, '对角线上方的 1 每次上移一行'],
      ['每个矩阵满足自己的特征方程', true, '凯莱-哈密顿定理'],
      ['若尔当块的次序不同，矩阵就不相似', false, '次序可以交换'],
      ['$\\begin{pmatrix}0&1\\\\0&0\\end{pmatrix}^2=0$', true, '它是幂零矩阵'],
      ['特征值相同的三阶矩阵都相似', false, '块的大小可以不同'],
    ], 25),
  ]),
  group('matrix-exponential', '矩阵指数', [
    quiz('exp-of-diagonal', '对角与幂零的情形', '按行输入各元素，例如 e^(2t), 0, 0, 1。', 'tuple', (d) => {
      const [a, b, kind] = [d.other(-5, 5), d.other(-5, 5), d.int(0, 2)];
      const up = (value: number) => `e^{${value === 1 ? '' : value === -1 ? '-' : value}t}`;
      const t = (value: number) => (value === 1 ? '' : value === -1 ? '-' : `${value}`);
      if (kind === 0) return { q: `$A=${matrix([[a, 0], [0, b]])}$，求 $e^{At}$`, a: entries([[up(a), 0], [0, up(b)]]), note: '对角线的元素分别取指数' };
      if (kind === 1) return { q: `$A=${matrix([[0, a], [0, 0]])}$，求 $e^{At}$`, a: entries([[1, `${t(a)}t`], [0, 1]]), note: '$A^2=0$，所以 $e^{At}=I+At$' };
      return { q: `$A=${matrix([[a, b], [0, a]])}$，求 $e^{At}$`, a: entries([[up(a), `${t(b)}t${up(a)}`], [0, up(a)]]), note: '$A=\\lambda I+N$，$e^{At}=e^{\\lambda t}(I+Nt)$' };
    }, 60),
    quiz('exp-determinant', '矩阵指数的行列式', '输入精确值，例如 e^3。', 'value', (d) => {
      const a = grid(d, 2, 2, -5, 5);
      return { q: `$A=${matrix(a)}$，求 $\\det e^A$`, a: a[0][0] + a[1][1] ? `e^{${a[0][0] + a[1][1]}}` : 1, note: '$\\det e^A=e^{\\text{迹}}$' };
    }, 25),
    claims('exp-matrix-facts', '矩阵指数的性质', [
      ['$e^{A+B}=e^Ae^B$ 总成立', false, '要求 $AB=BA$'],
      ['$e^A$ 总是可逆的', true, '逆矩阵为 $e^{-A}$'],
      ['$\\frac{\\mathrm{d}}{\\mathrm{d}t}e^{At}=Ae^{At}$', true, '逐项求导'],
      ['$e^A$ 是把每个元素取指数', false, '只有对角矩阵的对角线是这样'],
      ['$e^{0}=I$，其中 $0$ 是零矩阵', true, '级数只剩第一项'],
      ['$A=S\\Lambda S^{-1}$ 时，$e^{At}=Se^{\\Lambda t}S^{-1}$', true, '每个幂都是这样'],
      ['反对称实矩阵的指数是正交矩阵', true, '$(e^A)^T=e^{-A}$'],
      ['特征值都为负实数时，$e^{At}\\to0$', true, '$e^{\\lambda t}\\to0$'],
    ], 25),
  ]),
]);
