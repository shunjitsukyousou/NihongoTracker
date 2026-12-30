import { group, NUMBER, quiz, VALUE, yes } from '../quiz';
import { bracketed, fr, signed, sum, term, type Dice } from '../tools';

const FORMULA = '用 n 表示。';
const ARITHMETIC = '在等差数列 $\\{a_n\\}$ 中';
const GEOMETRIC = '在等比数列 $\\{a_n\\}$ 中';
const index = (n: number) => `a_{${n}}`;
const list = (values: (number | { toString(): string })[]) => values.join(',\\;');
const KINDS = '输入“等差”“等比”“都是”或“都不是”（也可输入 a / g / b / n）。';
const kinds = { arithmetic: ['等差', '等差数列', 'a'], geometric: ['等比', '等比数列', 'g'], both: ['都是', 'both', 'b'], neither: ['都不是', 'neither', 'n'] };

/** An arithmetic sequence with its terms. */
const arithmetic = (d: Dice) => {
  const [a, step] = [d.int(-9, 12), d.other(-6, 7)];
  return { a, step, at: (n: number) => a + (n - 1) * step };
};

/** The value of q^(n-1) as a text: 3\cdot2^{n-1}. */
const geometricText = (a: number, q: number, power = 'n-1') => `${a === 1 ? '' : a === -1 ? '-' : `${a}\\cdot`}${bracketed(q)}^{${power}}`;

export const sequences = group('sequences', '数列', [
  group('sequence-basics', '项与通项公式', [
    quiz('sequence-kind', '判断数列的类型', KINDS, 'word', (d) => {
      const [text, kind] = d.pick<[string, keyof typeof kinds]>([
        ['2,4,6,8', 'arithmetic'], ['2,4,8,16', 'geometric'], ['5,5,5,5', 'both'], ['1,4,9,16', 'neither'], ['7,3,-1,-5', 'arithmetic'], ['1,-2,4,-8', 'geometric'],
        ['0,0,0,0', 'arithmetic'], ['1,1,2,3', 'neither'], ['0,5,0,5', 'neither'], ['27,9,3,1', 'geometric'], ['-1,1,-1,1', 'geometric'], ['3,4,6,9', 'neither'], ['1,\\frac{1}{2},\\frac{1}{3},\\frac{1}{4}', 'neither'], ['\\frac{1}{2},1,\\frac{3}{2},2', 'arithmetic'],
      ]);
      return { q: `$${text},\\ldots$`, a: kinds[kind], note: '等差：相邻两项的差相等；等比：相邻两项的比相等，且各项不为 0' };
    }, 16),
    quiz('sequence-kind-rule', '由通项公式判断类型', KINDS, 'word', (d) => {
      const [text, kind] = d.pick<[string, keyof typeof kinds]>([
        ['3n+2', 'arithmetic'], ['\\left(\\frac{1}{2}\\right)^n', 'geometric'], ['5', 'both'], ['n^2', 'neither'], ['2^{n-1}', 'geometric'], ['7-4n', 'arithmetic'], ['2^n+1', 'neither'],
        ['3\\cdot(-2)^n', 'geometric'], ['(-1)^n', 'geometric'], ['\\frac{1}{n}', 'neither'], ['\\lg2^n', 'arithmetic'], ['n(n+1)', 'neither'],
      ]);
      return { q: `$a_n=${text}$`, a: kinds[kind], note: '等差：$a_n=kn+b$；等比：$a_n=c\\cdot q^n$' };
    }, 16),
    quiz('sequence-term', '由通项公式求项', NUMBER, 'number', (d) => {
      const [n, a, b] = [d.int(1, 9), d.int(1, 4), d.int(1, 5)];
      const top = d.pick([1, n]);
      return { q: `已知 $a_n=\\frac{(-1)^{n}${top === 1 ? '' : '\\,n'}}{${sum([a, 'n'], [b, ''])}}$，求 $a_{${n}}$`, a: fr((n % 2 ? -1 : 1) * top, a * n + b), note: '$n$ 为奇数时 $(-1)^n$ 为负' };
    }, 20),
    quiz('sequence-is-term', '某值是第几项', '输入 n。', 'number', (d) => {
      const [n, b] = [d.int(3, 14), d.int(-9, 9)];
      return { q: `已知 $a_n=n^2${b ? signed(b) : ''}$，$a_n=${n * n + b}$ 时 $n$ 是多少？`, a: n };
    }, 20),
    quiz('rule-alternating', '正负交替数列的通项', FORMULA, 'value', (d) => {
      const [a, isFirstNegative] = [d.int(1, 5), d.is()];
      const at = (n: number) => fr((n % 2 === 1) === isFirstNegative ? -1 : 1, n + a);
      return { q: `$${list([1, 2, 3, 4].map(at))},\\ldots$，求 $a_n$`, a: `\\frac{(-1)^{n${isFirstNegative ? '' : '+1'}}}{n+${a}}`, note: '$(-1)^n$ 首项为负，$(-1)^{n+1}$ 首项为正' };
    }, 45),
    quiz('rule-fraction', '分数数列的通项', FORMULA, 'value', (d) => {
      const [k, b] = [d.int(2, 3), d.other(-1, 3)];
      return { q: `$${list([1, 2, 3, 4].map((n) => `\\frac{${n}}{${k * n + b}}`))},\\ldots$，求 $a_n$`, a: `\\frac{n}{${sum([k, 'n'], [b, ''])}}`, note: '分子与分母分别找规律' };
    }, 45),
    quiz('rule-squares', '平方或幂加常数', FORMULA, 'value', (d) => {
      const [c, isPower] = [d.other(-3, 5), d.is()];
      return { q: `$${list([1, 2, 3, 4].map((n) => (isPower ? 2 ** n : n * n) + c))},\\ldots$，求 $a_n$`, a: `${isPower ? '2^{n}' : 'n^2'}${signed(c)}`, note: '与 $1,4,9,16$ 和 $2,4,8,16$ 比较' };
    }, 45),
  ]),
  group('arithmetic-sequences', '等差数列', [
    quiz('arithmetic-term', '由首项与公差求项', NUMBER, 'number', (d) => {
      const { a, step, at } = arithmetic(d);
      const n = d.int(5, 60);
      return { q: `${ARITHMETIC}，$a_1=${a}$，$d=${step}$，求 $${index(n)}$`, a: at(n), note: '$a_n=a_1+(n-1)d$' };
    }),
    quiz('arithmetic-term-two', '由前两项求项', NUMBER, 'number', (d) => {
      const { a, at } = arithmetic(d);
      const n = d.pick([5, 8, 10, 20, 50, 101, 2025]);
      return { q: `${ARITHMETIC}，$a_1=${a}$，$a_2=${at(2)}$，求 $${index(n)}$`, a: at(n), note: '先求 $d=a_2-a_1$' };
    }, 45),
    quiz('arithmetic-difference', '由两项求公差', '输入 d。', 'number', (d) => {
      const { at, step } = arithmetic(d);
      const [m, n] = d.several(2, 1, 12);
      return { q: `${ARITHMETIC}，$${index(m)}=${at(m)}$，$${index(n)}=${at(n)}$，求 $d$`, a: step, note: '$d=\\frac{a_n-a_m}{n-m}$' };
    }),
    quiz('arithmetic-first', '由两项求首项', '输入 a_1。', 'number', (d) => {
      const { a, at } = arithmetic(d);
      const [m, n] = d.several(2, 2, 9);
      return { q: `${ARITHMETIC}，$${index(m)}=${at(m)}$，$${index(n)}=${at(n)}$，求 $a_1$`, a, note: '先求 $d=\\frac{a_n-a_m}{n-m}$，再倒推' };
    }, 60),
    quiz('arithmetic-rule', '通项公式', FORMULA, 'value', (d) => {
      const { at, step, a } = arithmetic(d);
      return { q: `$${list([1, 2, 3, 4].map(at))},\\ldots$，求 $a_n$`, a: sum([step, 'n'], [a - step, '']), note: '$a_n=dn+(a_1-d)$' };
    }),
    quiz('arithmetic-place', '求项数', '输入 n。', 'number', (d) => {
      const { a, step, at } = arithmetic(d);
      const n = d.int(5, 40);
      return { q: `${ARITHMETIC}，$a_1=${a}$，$d=${step}$，${at(n)} 是第几项？`, a: n, note: '$n=\\frac{a_n-a_1}{d}+1$' };
    }),
    quiz('arithmetic-mean', '等差中项', NUMBER, 'number', (d) => {
      const [a, b] = [d.int(-20, 20), d.int(-20, 20)];
      return { q: `$${a}$，$x$，$${b}$ 成等差数列，求 $x$`, a: fr(a + b, 2), note: '$x=\\frac{a+b}{2}$' };
    }, 16),
    quiz('arithmetic-mean-roots', '含根式的等差中项', NUMBER, 'number', (d) => {
      const [a, m] = [d.int(-6, 9), d.pick([2, 3, 5, 7])];
      return { q: `求 $${a}-\\sqrt{${m}}$ 与 $${a}+\\sqrt{${m}}$ 的等差中项`, a, note: '根式相消' };
    }, 12),
    quiz('arithmetic-pair', '下标和相等', NUMBER, 'number', (d) => {
      const [middle, m, n] = [d.int(7, 11), d.int(1, 3), d.int(4, 6)];
      const total = d.other(-20, 30);
      return { q: `${ARITHMETIC}，$${index(middle - m)}+${index(middle + m)}=${total}$，求 $${index(middle - n)}+${index(middle + n)}$`, a: total, note: '若 $m+n=p+q$，则 $a_m+a_n=a_p+a_q$' };
    }, 16),
    quiz('arithmetic-middle', '两项的中间项', NUMBER, 'number', (d) => {
      const [middle, m, total] = [d.int(5, 11), d.int(1, 4), d.other(-20, 30)];
      return { q: `${ARITHMETIC}，$${index(middle - m)}+${index(middle + m)}=${2 * total}$，求 $${index(middle)}$`, a: total, note: '$a_{n-m}+a_{n+m}=2a_n$' };
    }, 16),
  ]),
  group('arithmetic-series', '等差数列的前 n 项和', [
    quiz('arithmetic-sum-ends', '由首项与末项求和', '输入和。', 'number', (d) => {
      const { a, at } = arithmetic(d);
      const n = d.int(4, 20);
      return { q: `${ARITHMETIC}，$a_1=${a}$，$${index(n)}=${at(n)}$，求 $S_{${n}}$`, a: (n * (a + at(n))) / 2, note: '$S_n=\\frac{n(a_1+a_n)}{2}$' };
    }),
    quiz('arithmetic-sum-d', '由首项与公差求和', '输入和。', 'number', (d) => {
      const [{ a, step }, n] = [arithmetic(d), d.int(4, 20)];
      return { q: `${ARITHMETIC}，$a_1=${a}$，$d=${step}$，求 $S_{${n}}$`, a: n * a + (n * (n - 1) * step) / 2, note: '$S_n=na_1+\\frac{n(n-1)}{2}d$' };
    }, 45),
    quiz('arithmetic-sum-middle', '由中间项求和', '输入和。', 'number', (d) => {
      const [m, value] = [d.int(2, 10), d.other(-9, 12)];
      return { q: `${ARITHMETIC}，$${index(m)}=${value}$，求 $S_{${2 * m - 1}}$`, a: (2 * m - 1) * value, note: '$S_{2m-1}=(2m-1)a_m$' };
    }, 20),
    quiz('sum-first-numbers', '前 n 个正整数或奇数之和', NUMBER, 'number', (d) => {
      const [n, isOdd] = [d.int(5, 60), d.is(0.4)];
      return isOdd
        ? { q: `$1+3+5+\\cdots+${2 * n - 1}$`, a: n * n, note: '$1+3+\\cdots+(2n-1)=n^2$' }
        : { q: `$1+2+3+\\cdots+${n}$`, a: (n * (n + 1)) / 2, note: '$1+2+\\cdots+n=\\frac{n(n+1)}{2}$' };
    }, 25),
    quiz('arithmetic-sum-best', '前 n 项和的最大值', '输入使 S_n 最大的 n。', 'number', (d) => {
      const [n, step] = [d.int(3, 12), -d.int(2, 6)];
      const a = -step * n - d.int(1, -step - 1);
      return { q: `${ARITHMETIC}，$a_1=${a}$，$d=${step}$，$n$ 为何值时 $S_n$ 最大？`, a: n, note: '把所有正项加起来时最大' };
    }, 60),
    quiz('arithmetic-sum-blocks', '等长片段和', NUMBER, 'number', (d) => {
      const [first, step] = [d.int(1, 9), d.int(1, 9)];
      const k = d.int(2, 5);
      return { q: `${ARITHMETIC}，$S_{${k}}=${first}$，$S_{${2 * k}}=${2 * first + step}$，求 $S_{${3 * k}}$`, a: 3 * first + 3 * step, note: '$S_k$，$S_{2k}-S_k$，$S_{3k}-S_{2k}$ 也成等差数列' };
    }, 60),
  ]),
  group('geometric-sequences', '等比数列', [
    quiz('geometric-term', '由首项与公比求项', NUMBER, 'number', (d) => {
      const [a, q, n] = [d.other(-5, 5), d.pick([2, 3, -2, -3]), d.int(3, 6)];
      return { q: `${GEOMETRIC}，$a_1=${a}$，$q=${q}$，求 $${index(n)}$`, a: a * q ** (n - 1), note: '$a_n=a_1q^{n-1}$' };
    }),
    quiz('geometric-term-fraction', '公比为分数', NUMBER, 'number', (d) => {
      const [a, b, s, n] = [d.int(1, 9), d.pick([2, 3]), d.sign(), d.int(3, 5)];
      return { q: `${GEOMETRIC}，$a_1=${a}$，$q=${fr(s, b)}$，求 $${index(n)}$`, a: fr(a * s ** (n - 1), b ** (n - 1)), note: '$a_n=a_1q^{n-1}$' };
    }),
    quiz('geometric-ratio', '由相邻两项求公比', '输入 q。', 'number', (d) => {
      const [a, q, n] = [d.other(-9, 9), fr(d.other(-5, 5), d.pick([1, 1, 2, 3])), d.int(1, 9)];
      const start = a * q.d;
      return { q: `${GEOMETRIC}，$${index(n)}=${start}$，$${index(n + 1)}=${q.times(start)}$，求 $q$`, a: q, note: '$q=\\frac{a_{n+1}}{a_n}$' };
    }, 16),
    quiz('geometric-ratio-two', '由相隔两项求公比', '输入 q 的所有值。', 'list', (d) => {
      const [a, q, n] = [d.other(-5, 5), d.int(2, 6), d.int(1, 7)];
      return { q: `${GEOMETRIC}，$${index(n)}=${a}$，$${index(n + 2)}=${a * q * q}$，求 $q$`, a: `\\pm${q}`, note: '$q^2=\\frac{a_{n+2}}{a_n}$ 有两个解' };
    }, 25),
    quiz('geometric-ratio-three', '由相隔三项求公比', '输入 q。', 'number', (d) => {
      const [a, q, n] = [d.other(-4, 4), d.pick([2, 3, -2, -3]), d.int(1, 6)];
      return { q: `${GEOMETRIC}，$${index(n)}=${a}$，$${index(n + 3)}=${a * q ** 3}$，求 $q$`, a: q, note: '$q^3=\\frac{a_{n+3}}{a_n}$ 只有一个实数解' };
    }, 25),
    quiz('geometric-rule', '通项公式', FORMULA, 'value', (d) => {
      const [a, q] = [d.other(-5, 5), d.pick([2, 3, -2, -3, 4, 5])];
      return { q: `$${list([0, 1, 2].map((n) => a * q ** n))},\\ldots$ 是等比数列，求 $a_n$`, a: geometricText(a, q), note: '$a_n=a_1q^{n-1}$' };
    }),
    quiz('geometric-mean', '等比中项', '输入所有值。', 'list', (d) => {
      const [k, m, n] = [d.int(1, 5), d.int(1, 4), d.int(1, 5)];
      return { q: `求 $${k * m * m}$ 与 $${k * n * n}$ 的等比中项`, a: `\\pm${k * m * n}`, note: '由 $x^2=ab$ 得 $x=\\pm\\sqrt{ab}$' };
    }, 20),
    quiz('geometric-mean-positive', '正的等比中项', NUMBER, 'number', (d) => {
      const [k, m, n] = [d.int(1, 5), d.int(1, 4), d.int(1, 5)];
      return { q: `求 $${k * m * m}$ 与 $${k * n * n}$ 的正的等比中项`, a: k * m * n, note: '$\\sqrt{ab}$' };
    }, 16),
    quiz('geometric-middle', '两项的中间项', '输入所有值。', 'list', (d) => {
      const [middle, m, x] = [d.int(5, 9), d.pick([1, 3]), d.int(2, 12)];
      return { q: `${GEOMETRIC}，$${index(middle - m)}\\cdot ${index(middle + m)}=${x * x}$，求 $${index(middle)}$`, a: `\\pm${x}`, note: '$a_{n-m}\\cdot a_{n+m}=a_n^2$' };
    }, 20),
    quiz('geometric-pair', '下标和相等', NUMBER, 'number', (d) => {
      const [middle, m, n, x] = [d.int(7, 11), d.int(1, 3), d.int(4, 6), d.other(-30, 30)];
      return { q: `${GEOMETRIC}，$${index(middle - m)}\\cdot ${index(middle + m)}=${Math.abs(x)}$，求 $${index(middle - n)}\\cdot ${index(middle + n)}$`, a: Math.abs(x), note: '若 $m+n=p+q$，则 $a_ma_n=a_pa_q$' };
    }, 16),
    quiz('geometric-between', '五项中的中间项', NUMBER, 'number', (d) => {
      const [a, q] = [d.int(1, 5), d.pick([2, 3])];
      return { q: `实数 $${a}$，$x$，$y$，$z$，$${a * q ** 4}$ 成等比数列，求 $y$`, a: a * q * q, note: '$y=a_1q^2$ 与首项同号' };
    }),
  ]),
  group('geometric-series', '等比数列的前 n 项和', [
    quiz('geometric-sum', '由首项与公比求和', NUMBER, 'number', (d) => {
      const [a, q, n] = [d.int(1, 4), d.pick([2, 3, -2]), d.int(3, 6)];
      return { q: `${GEOMETRIC}，$a_1=${a}$，$q=${q}$，求 $S_{${n}}$`, a: (a * (q ** n - 1)) / (q - 1), note: '$S_n=\\frac{a_1(1-q^n)}{1-q}$' };
    }, 45),
    quiz('geometric-sum-rule', '前 n 项和的公式', FORMULA, 'value', (d) => {
      const [a, q] = [d.int(1, 6), d.pick([2, 3, 4, 5])];
      const { n: top, d: below } = fr(a, q - 1);
      const text = top === 1 ? `${q}^{n}-1` : `${top}(${q}^{n}-1)`;
      return { q: `$a_1=${a}$，$a_{n+1}=${q}a_n$，求 $S_n$`, a: below === 1 ? text : `\\frac{${text}}{${below}}`, note: '$S_n=\\frac{a_1(q^n-1)}{q-1}$' };
    }, 45),
    quiz('geometric-sum-infinite', '无穷等比数列的和', NUMBER, 'number', (d) => {
      const [a, below] = [d.int(1, 9), d.int(2, 6)];
      const q = fr(d.sign() * d.int(1, below - 1), below);
      return { q: `$${a}${signed(q.times(a))}${signed(q.times(q).times(a))}${signed(q.times(q).times(q).times(a))}+\\cdots$`, a: fr(a).over(fr(1).minus(q)), note: '当 $|q|<1$ 时，$S=\\frac{a_1}{1-q}$' };
    }, 45),
    quiz('geometric-sum-double', '由 S_k 与公比求 S_2k', NUMBER, 'number', (d) => {
      const [x, q, k] = [d.other(-6, 6), d.pick([2, 3, -2]), d.pick([2, 3])];
      return { q: `${GEOMETRIC}，$S_{${k}}=${x}$，$q=${q}$，求 $S_{${2 * k}}$`, a: x * (1 + q ** k), note: '$S_{2k}=S_k(1+q^k)$' };
    }, 45),
    quiz('geometric-sum-blocks', '等长片段和', NUMBER, 'number', (d) => {
      const [x, r, k] = [d.int(1, 9), d.int(2, 5), d.pick([2, 3, 4])];
      return { q: `${GEOMETRIC}，$S_{${k}}=${x}$，$S_{${2 * k}}=${x * (1 + r)}$，求 $S_{${3 * k}}$`, a: x * (1 + r + r * r), note: '$S_k$，$S_{2k}-S_k$，$S_{3k}-S_{2k}$ 也成等比数列' };
    }, 60),
    quiz('geometric-sum-ratio', '由和的关系求和', NUMBER, 'number', (d) => {
      // S_6 = (1 + t + t^2) S_2 for t = q^2, so S_4 = (1+t) S_2 and S_8 = (1+t)(1+t^2) S_2.
      const [t, x] = [d.int(2, 4), d.other(-4, 4)];
      return { q: `已知实数等比数列 $\\{a_n\\}$ 中，$S_4=${x * (1 + t)}$，$S_6=${1 + t + t * t}S_2$，求 $S_8$`, a: x * (1 + t) * (1 + t * t), note: '令 $t=q^2$：$S_6=(1+t+t^2)S_2$，$S_8=(1+t^2)S_4$' };
    }, 100),
  ]),
  group('sum-to-term', '由 S_n 求 a_n', [
    quiz('sum-first-term', '求首项', '输入 a_1。', 'number', (d) => {
      const [a, b, c] = [d.int(1, 4), d.int(-5, 5), d.int(-5, 5)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'], [c, ''])}$，求 $a_1$`, a: a + b + c, note: '$a_1=S_1$' };
    }, 16),
    quiz('sum-quadratic', 'S_n 为二次式', FORMULA, 'value', (d) => {
      const [a, b] = [d.int(1, 4), d.int(-5, 5)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'])}$，求 $a_n$`, a: sum([2 * a, 'n'], [b - a, '']), note: '当 $n\\ge2$ 时 $a_n=S_n-S_{n-1}$，再检验 $n=1$' };
    }, 60),
    quiz('sum-one-term', '由 S_n 求某一项', NUMBER, 'number', (d) => {
      const [a, b, c, n] = [d.int(1, 3), d.int(-5, 5), d.int(-5, 5), d.int(3, 10)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'], [c, ''])}$，求 $a_{${n}}$`, a: a * (2 * n - 1) + b, note: '$a_n=S_n-S_{n-1}$' };
    }, 45),
    quiz('sum-does-it-fit', '首项是否符合', '数列从第一项起是等差数列吗？输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
      const [a, b, c] = [d.int(1, 5), d.int(-5, 5), d.is() ? 0 : d.other(-5, 5)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'], [c, ''])}$`, a: yes(!c), note: '只有不含常数项的 $S_n=an^2+bn$ 才从第一项起就是等差数列' };
    }, 16),
    quiz('sum-power', 'S_n 含幂', FORMULA, 'value', (d) => {
      const [k, q] = [d.int(1, 4), d.pick([2, 3, 4, 5])];
      return { q: `$S_n=${k === 1 ? '' : `${k}\\cdot`}${q}^n-${k}$，求 $a_n$`, a: `${k * (q - 1) === 1 ? '' : `${k * (q - 1)}\\cdot`}${q}^{n-1}`, note: '$a_n=S_n-S_{n-1}=k(q-1)q^{n-1}$' };
    }, 60),
    quiz('sum-recursion', '由 S_n = p a_n + r 求通项', FORMULA, 'value', (d) => {
      const [[p, below], a] = [d.pick([[2, 1], [3, 2], [4, 3], [5, 4]]), d.other(-3, 5)];
      // S_n = p/b a_n + r gives q = p/(p-b) and a_1 = r b/(b-p).
      const q = p / (p - below);
      const r = fr(a * (below - p), below);
      return { q: `$S_n=${term(fr(p, below), 'a_n')}${signed(r)}$，求 $a_n$`, a: geometricText(a, q), note: '与 $S_{n-1}$ 相减：$a_n=pa_n-pa_{n-1}$，再由 $n=1$ 求 $a_1$' };
    }, 100),
  ]),
  group('recursions', '递推数列', [
    quiz('recursion-steps', '按递推式逐项计算', NUMBER, 'number', (d) => {
      const [a, k, b, n] = [d.int(-3, 4), d.pick([2, 3, -1, -2]), d.other(-4, 4), d.int(3, 5)];
      let value = a;
      for (let step = 1; step < n; step += 1) value = k * value + b;
      return { q: `$a_1=${a}$，$a_{n+1}=${sum([k, 'a_n'], [b, ''])}$，求 $a_{${n}}$`, a: value };
    }, 45),
    quiz('recursion-add', '每次加一个常数', FORMULA, 'value', (d) => {
      const [a, b] = [d.int(-6, 6), d.other(-6, 6)];
      return { q: `$a_1=${a}$，$a_{n+1}=a_n${signed(b)}$，求 $a_n$`, a: sum([b, 'n'], [a - b, '']), note: '这是以该常数为公差的等差数列' };
    }, 25),
    quiz('recursion-linear', 'a_{n+1} = k a_n + b', FORMULA, 'value', (d) => {
      const [k, x, c] = [d.pick([2, 3, 4]), d.other(-4, 4), d.other(-4, 5)];
      // x is the fixed point, and a_n - x is geometric.
      return { q: `$a_1=${x + c}$，$a_{n+1}=${sum([k, 'a_n'], [x * (1 - k), ''])}$，求 $a_n$`, a: `${geometricText(c, k)}${signed(x)}`, note: '由 $x=kx+b$ 求出 $x$，则 $a_n-x$ 成等比数列' };
    }, 100),
    quiz('recursion-reciprocal', '取倒数', NUMBER, 'number', (d) => {
      const [b, k, n] = [d.int(1, 4), d.int(1, 4), d.int(4, 20)];
      return { q: `$a_1=${fr(1, b)}$，$a_{n+1}=\\frac{a_n}{1+${k === 1 ? '' : k}a_n}$，求 $a_{${n}}$`, a: fr(1, b + (n - 1) * k), note: '$\\frac{1}{a_{n+1}}=\\frac{1}{a_n}+k$，所以 $\\frac{1}{a_n}$ 成等差数列' };
    }, 60),
    quiz('recursion-sign', '符号交替的递推', NUMBER, 'number', (d) => {
      const [a, k, n] = [d.other(-3, 3), d.int(2, 3), d.int(3, 5)];
      let value = a;
      for (let step = 2; step <= n; step += 1) value *= (step % 2 ? -1 : 1) * k;
      return { q: `已知 $a_1=${a}$，当 $n\\ge2$ 时 $a_n=(-1)^n\\cdot${k}a_{n-1}$，求 $a_{${n}}$`, a: value, note: '逐步计算，注意每一步的符号' };
    }, 45),
    quiz('recursion-period', '周期数列', NUMBER, 'number', (d) => {
      const a = fr(d.pick([2, 3, 4, 5, -1, -2]));
      const next = (value: typeof a) => fr(1).minus(fr(1).over(value));
      const all = [a, next(a), next(next(a))];
      const n = d.int(20, 2030);
      return { q: `$a_1=${a}$，$a_{n+1}=1-\\frac{1}{a_n}$，求 $a_{${n}}$`, a: all[(n - 1) % 3], note: '先算几项，周期为 3' };
    }, 60),
    quiz('recursion-telescope', '累加法', FORMULA, 'value', (d) => {
      const [a, k] = [d.int(-4, 6), d.int(1, 4)];
      return { q: `$a_1=${a}$，$a_{n+1}=a_n+${2 * k}n$，求 $a_n$`, a: `${k === 1 ? '' : k}n(n-1)${a ? signed(a) : ''}`, note: '$a_n=a_1+\\sum(a_{k+1}-a_k)$' };
    }, 75),
  ]),
  group('sums', '其他求和', [
    quiz('sigma-linear', '一次式的 Σ 求和', NUMBER, 'number', (d) => {
      const [a, b, n] = [d.int(1, 5), d.int(-5, 5), d.int(4, 12)];
      return { q: `$\\sum_{k=1}^{${n}}(${sum([a, 'k'], [b, ''])})$`, a: (a * n * (n + 1)) / 2 + b * n, note: '$\\sum k=\\frac{n(n+1)}{2}$，$\\sum c=cn$' };
    }, 45),
    quiz('sigma-squares', '平方和', NUMBER, 'number', (d) => {
      const n = d.int(3, 12);
      return { q: `$1^2+2^2+\\cdots+${n}^2$`, a: (n * (n + 1) * (2 * n + 1)) / 6, note: '$\\sum k^2=\\frac{n(n+1)(2n+1)}{6}$' };
    }, 30),
    quiz('sigma-cubes', '立方和', NUMBER, 'number', (d) => {
      const n = d.int(3, 10);
      return { q: `$1^3+2^3+\\cdots+${n}^3$`, a: ((n * (n + 1)) / 2) ** 2, note: '$\\sum k^3=\\left(\\frac{n(n+1)}{2}\\right)^2$' };
    }, 30),
    quiz('sum-groups', '分组求和', FORMULA, 'value', (d) => {
      const [k, q] = [d.other(-3, 4), d.pick([2, 3])];
      const power = q === 2 ? '2^{n+1}-2' : '\\frac{3^{n+1}-3}{2}';
      return { q: `$a_n=${q}^{n}${signed(2 * k)}n$，求 $S_n$`, a: `${power}${k > 0 ? '+' : '-'}${Math.abs(k) === 1 ? '' : Math.abs(k)}n(n+1)`, note: '等比部分与等差部分分别求和' };
    }, 100),
    quiz('sum-telescoping', '裂项相消', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(4, 50), d.pick([1, 1, 2])];
      return k === 1
        ? { q: `$\\frac{1}{1\\cdot2}+\\frac{1}{2\\cdot3}+\\cdots+\\frac{1}{${n}\\cdot${n + 1}}$`, a: fr(n, n + 1), note: '$\\frac{1}{k(k+1)}=\\frac{1}{k}-\\frac{1}{k+1}$' }
        : { q: `$\\frac{1}{1\\cdot3}+\\frac{1}{3\\cdot5}+\\cdots+\\frac{1}{${2 * n - 1}\\cdot${2 * n + 1}}$`, a: fr(n, 2 * n + 1), note: '$\\frac{1}{(2k-1)(2k+1)}=\\frac{1}{2}\\left(\\frac{1}{2k-1}-\\frac{1}{2k+1}\\right)$' };
    }, 45),
    quiz('sum-telescoping-roots', '含根式的裂项相消', VALUE, 'number', (d) => {
      const n = d.pick([4, 9, 16, 25, 36, 49, 64, 81, 100]);
      return { q: `$\\frac{1}{1+\\sqrt{2}}+\\frac{1}{\\sqrt{2}+\\sqrt{3}}+\\cdots+\\frac{1}{\\sqrt{${n - 1}}+\\sqrt{${n}}}$`, a: Math.sqrt(n) - 1, note: '$\\frac{1}{\\sqrt{k}+\\sqrt{k+1}}=\\sqrt{k+1}-\\sqrt{k}$' };
    }, 45),
  ]),
]);
