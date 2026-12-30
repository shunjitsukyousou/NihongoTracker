import { group, NUMBER, quiz, VALUE } from '../quiz';
import { bracketed, fr, signed, sum, term, type Dice } from '../tools';

const FORMULA = 'Type it with n.';
const ARITHMETIC = 'In an arithmetic sequence';
const GEOMETRIC = 'In a geometric sequence';
const index = (n: number) => `a_{${n}}`;
const list = (values: (number | { toString(): string })[]) => values.join(',\\;');
const KINDS = 'Type arithmetic, geometric, both, or neither.';
const kinds = { arithmetic: ['arithmetic', 'a'], geometric: ['geometric', 'g'], both: ['both', 'b'], neither: ['neither', 'n'] };

/** An arithmetic sequence with its terms. */
const arithmetic = (d: Dice) => {
  const [a, step] = [d.int(-9, 12), d.other(-6, 7)];
  return { a, step, at: (n: number) => a + (n - 1) * step };
};

/** The value of q^(n-1) as a text: 3\cdot2^{n-1}. */
const geometricText = (a: number, q: number, power = 'n-1') => `${a === 1 ? '' : a === -1 ? '-' : `${a}\\cdot`}${bracketed(q)}^{${power}}`;

export const sequences = group('sequences', 'Sequences', [
  group('sequence-basics', 'Terms and rules', [
    quiz('sequence-kind', 'Which kind of sequence', KINDS, 'word', (d) => {
      const [text, kind] = d.pick<[string, keyof typeof kinds]>([
        ['2,4,6,8', 'arithmetic'], ['2,4,8,16', 'geometric'], ['5,5,5,5', 'both'], ['1,4,9,16', 'neither'], ['7,3,-1,-5', 'arithmetic'], ['1,-2,4,-8', 'geometric'],
        ['0,0,0,0', 'arithmetic'], ['1,1,2,3', 'neither'], ['0,5,0,5', 'neither'], ['27,9,3,1', 'geometric'], ['-1,1,-1,1', 'geometric'], ['3,4,6,9', 'neither'], ['1,\\frac{1}{2},\\frac{1}{3},\\frac{1}{4}', 'neither'], ['\\frac{1}{2},1,\\frac{3}{2},2', 'arithmetic'],
      ]);
      return { q: `$${text},\\ldots$`, a: kinds[kind], note: 'Arithmetic: equal differences. Geometric: equal quotients, and no term is 0' };
    }, 16),
    quiz('sequence-kind-rule', 'The kind from the formula', KINDS, 'word', (d) => {
      const [text, kind] = d.pick<[string, keyof typeof kinds]>([
        ['3n+2', 'arithmetic'], ['\\left(\\frac{1}{2}\\right)^n', 'geometric'], ['5', 'both'], ['n^2', 'neither'], ['2^{n-1}', 'geometric'], ['7-4n', 'arithmetic'], ['2^n+1', 'neither'],
        ['3\\cdot(-2)^n', 'geometric'], ['(-1)^n', 'geometric'], ['\\frac{1}{n}', 'neither'], ['\\lg2^n', 'arithmetic'], ['n(n+1)', 'neither'],
      ]);
      return { q: `$a_n=${text}$`, a: kinds[kind], note: 'Arithmetic: $a_n=kn+b$. Geometric: $a_n=c\\cdot q^n$' };
    }, 16),
    quiz('sequence-term', 'A term from the formula', NUMBER, 'number', (d) => {
      const [n, a, b] = [d.int(1, 9), d.int(1, 4), d.int(1, 5)];
      const top = d.pick([1, n]);
      return { q: `$a_n=\\frac{(-1)^{n}${top === 1 ? '' : '\\,n'}}{${sum([a, 'n'], [b, ''])}}$. Find $a_{${n}}$`, a: fr((n % 2 ? -1 : 1) * top, a * n + b), note: '$(-1)^n$ is negative for odd $n$' };
    }, 20),
    quiz('sequence-is-term', 'Which place a value has', 'Type n.', 'number', (d) => {
      const [n, b] = [d.int(3, 14), d.int(-9, 9)];
      return { q: `$a_n=n^2${b ? signed(b) : ''}$. For which $n$ is $a_n=${n * n + b}$?`, a: n };
    }, 20),
    quiz('rule-alternating', 'Rule of an alternating sequence', FORMULA, 'value', (d) => {
      const [a, isFirstNegative] = [d.int(1, 5), d.is()];
      const at = (n: number) => fr((n % 2 === 1) === isFirstNegative ? -1 : 1, n + a);
      return { q: `$${list([1, 2, 3, 4].map(at))},\\ldots$ Find $a_n$`, a: `\\frac{(-1)^{n${isFirstNegative ? '' : '+1'}}}{n+${a}}`, note: '$(-1)^n$ starts with a minus, and $(-1)^{n+1}$ with a plus' };
    }, 45),
    quiz('rule-fraction', 'Rule of a sequence of fractions', FORMULA, 'value', (d) => {
      const [k, b] = [d.int(2, 3), d.other(-1, 3)];
      return { q: `$${list([1, 2, 3, 4].map((n) => `\\frac{${n}}{${k * n + b}}`))},\\ldots$ Find $a_n$`, a: `\\frac{n}{${sum([k, 'n'], [b, ''])}}`, note: 'Find the rule above and the one below apart' };
    }, 45),
    quiz('rule-squares', 'Squares and powers with a shift', FORMULA, 'value', (d) => {
      const [c, isPower] = [d.other(-3, 5), d.is()];
      return { q: `$${list([1, 2, 3, 4].map((n) => (isPower ? 2 ** n : n * n) + c))},\\ldots$ Find $a_n$`, a: `${isPower ? '2^{n}' : 'n^2'}${signed(c)}`, note: 'Compare with $1,4,9,16$ and with $2,4,8,16$' };
    }, 45),
  ]),
  group('arithmetic-sequences', 'Arithmetic sequences', [
    quiz('arithmetic-term', 'A term from the first one and d', NUMBER, 'number', (d) => {
      const { a, step, at } = arithmetic(d);
      const n = d.int(5, 60);
      return { q: `${ARITHMETIC}, $a_1=${a}$ and $d=${step}$. Find $${index(n)}$`, a: at(n), note: '$a_n=a_1+(n-1)d$' };
    }),
    quiz('arithmetic-term-two', 'A term from the first two', NUMBER, 'number', (d) => {
      const { a, at } = arithmetic(d);
      const n = d.pick([5, 8, 10, 20, 50, 101, 2025]);
      return { q: `${ARITHMETIC}, $a_1=${a}$ and $a_2=${at(2)}$. Find $${index(n)}$`, a: at(n), note: 'First $d=a_2-a_1$' };
    }, 45),
    quiz('arithmetic-difference', 'd from two terms', 'Type d.', 'number', (d) => {
      const { at, step } = arithmetic(d);
      const [m, n] = d.several(2, 1, 12);
      return { q: `${ARITHMETIC}, $${index(m)}=${at(m)}$ and $${index(n)}=${at(n)}$. Find $d$`, a: step, note: '$d=\\frac{a_n-a_m}{n-m}$' };
    }),
    quiz('arithmetic-first', 'First term from two terms', 'Type a_1.', 'number', (d) => {
      const { a, at } = arithmetic(d);
      const [m, n] = d.several(2, 2, 9);
      return { q: `${ARITHMETIC}, $${index(m)}=${at(m)}$ and $${index(n)}=${at(n)}$. Find $a_1$`, a, note: 'First $d=\\frac{a_n-a_m}{n-m}$, then go back' };
    }, 60),
    quiz('arithmetic-rule', 'The formula', FORMULA, 'value', (d) => {
      const { at, step, a } = arithmetic(d);
      return { q: `$${list([1, 2, 3, 4].map(at))},\\ldots$ Find $a_n$`, a: sum([step, 'n'], [a - step, '']), note: '$a_n=dn+(a_1-d)$' };
    }),
    quiz('arithmetic-place', 'The place of a value', 'Type n.', 'number', (d) => {
      const { a, step, at } = arithmetic(d);
      const n = d.int(5, 40);
      return { q: `${ARITHMETIC}, $a_1=${a}$ and $d=${step}$. Which term is ${at(n)}?`, a: n, note: '$n=\\frac{a_n-a_1}{d}+1$' };
    }),
    quiz('arithmetic-mean', 'Arithmetic mean', NUMBER, 'number', (d) => {
      const [a, b] = [d.int(-20, 20), d.int(-20, 20)];
      return { q: `$${a}$, $x$, $${b}$ is an arithmetic sequence. Find $x$`, a: fr(a + b, 2), note: '$x=\\frac{a+b}{2}$' };
    }, 16),
    quiz('arithmetic-mean-roots', 'Arithmetic mean with roots', NUMBER, 'number', (d) => {
      const [a, m] = [d.int(-6, 9), d.pick([2, 3, 5, 7])];
      return { q: `The arithmetic mean of $${a}-\\sqrt{${m}}$ and $${a}+\\sqrt{${m}}$`, a, note: 'The roots cancel' };
    }, 12),
    quiz('arithmetic-pair', 'Equal sums of the places', NUMBER, 'number', (d) => {
      const [middle, m, n] = [d.int(7, 11), d.int(1, 3), d.int(4, 6)];
      const total = d.other(-20, 30);
      return { q: `${ARITHMETIC}, $${index(middle - m)}+${index(middle + m)}=${total}$. Find $${index(middle - n)}+${index(middle + n)}$`, a: total, note: 'If $m+n=p+q$, then $a_m+a_n=a_p+a_q$' };
    }, 16),
    quiz('arithmetic-middle', 'The middle of two terms', NUMBER, 'number', (d) => {
      const [middle, m, total] = [d.int(5, 11), d.int(1, 4), d.other(-20, 30)];
      return { q: `${ARITHMETIC}, $${index(middle - m)}+${index(middle + m)}=${2 * total}$. Find $${index(middle)}$`, a: total, note: '$a_{n-m}+a_{n+m}=2a_n$' };
    }, 16),
  ]),
  group('arithmetic-series', 'Sums of arithmetic sequences', [
    quiz('arithmetic-sum-ends', 'From the first and the last term', 'Type the sum.', 'number', (d) => {
      const { a, at } = arithmetic(d);
      const n = d.int(4, 20);
      return { q: `${ARITHMETIC}, $a_1=${a}$ and $${index(n)}=${at(n)}$. Find $S_{${n}}$`, a: (n * (a + at(n))) / 2, note: '$S_n=\\frac{n(a_1+a_n)}{2}$' };
    }),
    quiz('arithmetic-sum-d', 'From the first term and d', 'Type the sum.', 'number', (d) => {
      const [{ a, step }, n] = [arithmetic(d), d.int(4, 20)];
      return { q: `${ARITHMETIC}, $a_1=${a}$ and $d=${step}$. Find $S_{${n}}$`, a: n * a + (n * (n - 1) * step) / 2, note: '$S_n=na_1+\\frac{n(n-1)}{2}d$' };
    }, 45),
    quiz('arithmetic-sum-middle', 'From the middle term', 'Type the sum.', 'number', (d) => {
      const [m, value] = [d.int(2, 10), d.other(-9, 12)];
      return { q: `${ARITHMETIC}, $${index(m)}=${value}$. Find $S_{${2 * m - 1}}$`, a: (2 * m - 1) * value, note: '$S_{2m-1}=(2m-1)a_m$' };
    }, 20),
    quiz('sum-first-numbers', 'Sum of the first n numbers', NUMBER, 'number', (d) => {
      const [n, isOdd] = [d.int(5, 60), d.is(0.4)];
      return isOdd
        ? { q: `$1+3+5+\\cdots+${2 * n - 1}$`, a: n * n, note: '$1+3+\\cdots+(2n-1)=n^2$' }
        : { q: `$1+2+3+\\cdots+${n}$`, a: (n * (n + 1)) / 2, note: '$1+2+\\cdots+n=\\frac{n(n+1)}{2}$' };
    }, 25),
    quiz('arithmetic-sum-best', 'The largest sum', 'Type the n with the largest S_n.', 'number', (d) => {
      const [n, step] = [d.int(3, 12), -d.int(2, 6)];
      const a = -step * n - d.int(1, -step - 1);
      return { q: `${ARITHMETIC}, $a_1=${a}$ and $d=${step}$. For which $n$ is $S_n$ the largest?`, a: n, note: 'Add as long as the terms are positive' };
    }, 60),
    quiz('arithmetic-sum-blocks', 'Sums of equal blocks', NUMBER, 'number', (d) => {
      const [first, step] = [d.int(1, 9), d.int(1, 9)];
      const k = d.int(2, 5);
      return { q: `${ARITHMETIC}, $S_{${k}}=${first}$ and $S_{${2 * k}}=${2 * first + step}$. Find $S_{${3 * k}}$`, a: 3 * first + 3 * step, note: '$S_k$, $S_{2k}-S_k$, $S_{3k}-S_{2k}$ is arithmetic too' };
    }, 60),
  ]),
  group('geometric-sequences', 'Geometric sequences', [
    quiz('geometric-term', 'A term from the first one and q', NUMBER, 'number', (d) => {
      const [a, q, n] = [d.other(-5, 5), d.pick([2, 3, -2, -3]), d.int(3, 6)];
      return { q: `${GEOMETRIC}, $a_1=${a}$ and $q=${q}$. Find $${index(n)}$`, a: a * q ** (n - 1), note: '$a_n=a_1q^{n-1}$' };
    }),
    quiz('geometric-term-fraction', 'With a fraction as q', NUMBER, 'number', (d) => {
      const [a, b, s, n] = [d.int(1, 9), d.pick([2, 3]), d.sign(), d.int(3, 5)];
      return { q: `${GEOMETRIC}, $a_1=${a}$ and $q=${fr(s, b)}$. Find $${index(n)}$`, a: fr(a * s ** (n - 1), b ** (n - 1)), note: '$a_n=a_1q^{n-1}$' };
    }),
    quiz('geometric-ratio', 'q from two terms in a row', 'Type q.', 'number', (d) => {
      const [a, q, n] = [d.other(-9, 9), fr(d.other(-5, 5), d.pick([1, 1, 2, 3])), d.int(1, 9)];
      const start = a * q.d;
      return { q: `${GEOMETRIC}, $${index(n)}=${start}$ and $${index(n + 1)}=${q.times(start)}$. Find $q$`, a: q, note: '$q=\\frac{a_{n+1}}{a_n}$' };
    }, 16),
    quiz('geometric-ratio-two', 'q from terms that are two apart', 'Type all values of q.', 'list', (d) => {
      const [a, q, n] = [d.other(-5, 5), d.int(2, 6), d.int(1, 7)];
      return { q: `${GEOMETRIC}, $${index(n)}=${a}$ and $${index(n + 2)}=${a * q * q}$. Find $q$`, a: `\\pm${q}`, note: '$q^2=\\frac{a_{n+2}}{a_n}$ has two solutions' };
    }, 25),
    quiz('geometric-ratio-three', 'q from terms that are three apart', 'Type q.', 'number', (d) => {
      const [a, q, n] = [d.other(-4, 4), d.pick([2, 3, -2, -3]), d.int(1, 6)];
      return { q: `${GEOMETRIC}, $${index(n)}=${a}$ and $${index(n + 3)}=${a * q ** 3}$. Find $q$`, a: q, note: '$q^3=\\frac{a_{n+3}}{a_n}$ has one real solution' };
    }, 25),
    quiz('geometric-rule', 'The formula', FORMULA, 'value', (d) => {
      const [a, q] = [d.other(-5, 5), d.pick([2, 3, -2, -3, 4, 5])];
      return { q: `$${list([0, 1, 2].map((n) => a * q ** n))},\\ldots$ is geometric. Find $a_n$`, a: geometricText(a, q), note: '$a_n=a_1q^{n-1}$' };
    }),
    quiz('geometric-mean', 'Geometric mean', 'Type all values.', 'list', (d) => {
      const [k, m, n] = [d.int(1, 5), d.int(1, 4), d.int(1, 5)];
      return { q: `The geometric means of $${k * m * m}$ and $${k * n * n}$`, a: `\\pm${k * m * n}`, note: '$x^2=ab$ gives $x=\\pm\\sqrt{ab}$' };
    }, 20),
    quiz('geometric-mean-positive', 'Positive geometric mean', NUMBER, 'number', (d) => {
      const [k, m, n] = [d.int(1, 5), d.int(1, 4), d.int(1, 5)];
      return { q: `The positive geometric mean of $${k * m * m}$ and $${k * n * n}$`, a: k * m * n, note: '$\\sqrt{ab}$' };
    }, 16),
    quiz('geometric-middle', 'The middle of two terms', 'Type all values.', 'list', (d) => {
      const [middle, m, x] = [d.int(5, 9), d.pick([1, 3]), d.int(2, 12)];
      return { q: `${GEOMETRIC}, $${index(middle - m)}\\cdot ${index(middle + m)}=${x * x}$. Find $${index(middle)}$`, a: `\\pm${x}`, note: '$a_{n-m}\\cdot a_{n+m}=a_n^2$' };
    }, 20),
    quiz('geometric-pair', 'Equal sums of the places', NUMBER, 'number', (d) => {
      const [middle, m, n, x] = [d.int(7, 11), d.int(1, 3), d.int(4, 6), d.other(-30, 30)];
      return { q: `${GEOMETRIC}, $${index(middle - m)}\\cdot ${index(middle + m)}=${Math.abs(x)}$. Find $${index(middle - n)}\\cdot ${index(middle + n)}$`, a: Math.abs(x), note: 'If $m+n=p+q$, then $a_ma_n=a_pa_q$' };
    }, 16),
    quiz('geometric-between', 'The middle one of five', NUMBER, 'number', (d) => {
      const [a, q] = [d.int(1, 5), d.pick([2, 3])];
      return { q: `$${a}$, $x$, $y$, $z$, $${a * q ** 4}$ is a geometric sequence of real numbers. Find $y$`, a: a * q * q, note: '$y=a_1q^2$ has the sign of the first term' };
    }),
  ]),
  group('geometric-series', 'Sums of geometric sequences', [
    quiz('geometric-sum', 'Sum of some terms', NUMBER, 'number', (d) => {
      const [a, q, n] = [d.int(1, 4), d.pick([2, 3, -2]), d.int(3, 6)];
      return { q: `${GEOMETRIC}, $a_1=${a}$ and $q=${q}$. Find $S_{${n}}$`, a: (a * (q ** n - 1)) / (q - 1), note: '$S_n=\\frac{a_1(1-q^n)}{1-q}$' };
    }, 45),
    quiz('geometric-sum-rule', 'Formula of the sum', FORMULA, 'value', (d) => {
      const [a, q] = [d.int(1, 6), d.pick([2, 3, 4, 5])];
      const { n: top, d: below } = fr(a, q - 1);
      const text = top === 1 ? `${q}^{n}-1` : `${top}(${q}^{n}-1)`;
      return { q: `$a_1=${a}$ and $a_{n+1}=${q}a_n$. Find $S_n$`, a: below === 1 ? text : `\\frac{${text}}{${below}}`, note: '$S_n=\\frac{a_1(q^n-1)}{q-1}$' };
    }, 45),
    quiz('geometric-sum-infinite', 'Infinite sum', NUMBER, 'number', (d) => {
      const [a, below] = [d.int(1, 9), d.int(2, 6)];
      const q = fr(d.sign() * d.int(1, below - 1), below);
      return { q: `$${a}${signed(q.times(a))}${signed(q.times(q).times(a))}${signed(q.times(q).times(q).times(a))}+\\cdots$`, a: fr(a).over(fr(1).minus(q)), note: '$S=\\frac{a_1}{1-q}$ for $|q|<1$' };
    }, 45),
    quiz('geometric-sum-double', 'S_4 from S_2 and q', NUMBER, 'number', (d) => {
      const [x, q, k] = [d.other(-6, 6), d.pick([2, 3, -2]), d.pick([2, 3])];
      return { q: `${GEOMETRIC}, $S_{${k}}=${x}$ and $q=${q}$. Find $S_{${2 * k}}$`, a: x * (1 + q ** k), note: '$S_{2k}=S_k(1+q^k)$' };
    }, 45),
    quiz('geometric-sum-blocks', 'Sums of equal blocks', NUMBER, 'number', (d) => {
      const [x, r, k] = [d.int(1, 9), d.int(2, 5), d.pick([2, 3, 4])];
      return { q: `${GEOMETRIC}, $S_{${k}}=${x}$ and $S_{${2 * k}}=${x * (1 + r)}$. Find $S_{${3 * k}}$`, a: x * (1 + r + r * r), note: '$S_k$, $S_{2k}-S_k$, $S_{3k}-S_{2k}$ is geometric too' };
    }, 60),
    quiz('geometric-sum-ratio', 'From a relation between sums', NUMBER, 'number', (d) => {
      // S_6 = (1 + t + t^2) S_2 for t = q^2, so S_4 = (1+t) S_2 and S_8 = (1+t)(1+t^2) S_2.
      const [t, x] = [d.int(2, 4), d.other(-4, 4)];
      return { q: `${GEOMETRIC} of real numbers, $S_4=${x * (1 + t)}$ and $S_6=${1 + t + t * t}S_2$. Find $S_8$`, a: x * (1 + t) * (1 + t * t), note: 'Set $t=q^2$: $S_6=(1+t+t^2)S_2$, and $S_8=(1+t^2)S_4$' };
    }, 100),
  ]),
  group('sum-to-term', 'From the sum to the term', [
    quiz('sum-first-term', 'The first term', 'Type a_1.', 'number', (d) => {
      const [a, b, c] = [d.int(1, 4), d.int(-5, 5), d.int(-5, 5)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'], [c, ''])}$. Find $a_1$`, a: a + b + c, note: '$a_1=S_1$' };
    }, 16),
    quiz('sum-quadratic', 'From a quadratic sum', FORMULA, 'value', (d) => {
      const [a, b] = [d.int(1, 4), d.int(-5, 5)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'])}$. Find $a_n$`, a: sum([2 * a, 'n'], [b - a, '']), note: '$a_n=S_n-S_{n-1}$ for $n\\ge2$. Then check $n=1$' };
    }, 60),
    quiz('sum-one-term', 'One term from the sum', NUMBER, 'number', (d) => {
      const [a, b, c, n] = [d.int(1, 3), d.int(-5, 5), d.int(-5, 5), d.int(3, 10)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'], [c, ''])}$. Find $a_{${n}}$`, a: a * (2 * n - 1) + b, note: '$a_n=S_n-S_{n-1}$' };
    }, 45),
    quiz('sum-does-it-fit', 'Does the first term fit', 'Is the sequence arithmetic from the first term? Type yes or no.', 'word', (d) => {
      const [a, b, c] = [d.int(1, 5), d.int(-5, 5), d.is() ? 0 : d.other(-5, 5)];
      return { q: `$S_n=${sum([a, 'n^2'], [b, 'n'], [c, ''])}$`, a: c ? ['no', 'n'] : ['yes', 'y'], note: 'Only $S_n=an^2+bn$ without a constant is arithmetic from the start' };
    }, 16),
    quiz('sum-power', 'From a sum with a power', FORMULA, 'value', (d) => {
      const [k, q] = [d.int(1, 4), d.pick([2, 3, 4, 5])];
      return { q: `$S_n=${k === 1 ? '' : `${k}\\cdot`}${q}^n-${k}$. Find $a_n$`, a: `${k * (q - 1) === 1 ? '' : `${k * (q - 1)}\\cdot`}${q}^{n-1}`, note: '$a_n=S_n-S_{n-1}=k(q-1)q^{n-1}$' };
    }, 60),
    quiz('sum-recursion', 'From S_n = p a_n + r', FORMULA, 'value', (d) => {
      const [[p, below], a] = [d.pick([[2, 1], [3, 2], [4, 3], [5, 4]]), d.other(-3, 5)];
      // S_n = p/b a_n + r gives q = p/(p-b) and a_1 = r b/(b-p).
      const q = p / (p - below);
      const r = fr(a * (below - p), below);
      return { q: `$S_n=${term(fr(p, below), 'a_n')}${signed(r)}$. Find $a_n$`, a: geometricText(a, q), note: 'Subtract $S_{n-1}$: $a_n=pa_n-pa_{n-1}$. Find $a_1$ from $n=1$' };
    }, 100),
  ]),
  group('recursions', 'Recursive rules', [
    quiz('recursion-steps', 'Follow the rule', NUMBER, 'number', (d) => {
      const [a, k, b, n] = [d.int(-3, 4), d.pick([2, 3, -1, -2]), d.other(-4, 4), d.int(3, 5)];
      let value = a;
      for (let step = 1; step < n; step += 1) value = k * value + b;
      return { q: `$a_1=${a}$ and $a_{n+1}=${sum([k, 'a_n'], [b, ''])}$. Find $a_{${n}}$`, a: value };
    }, 45),
    quiz('recursion-add', 'Add a number each time', FORMULA, 'value', (d) => {
      const [a, b] = [d.int(-6, 6), d.other(-6, 6)];
      return { q: `$a_1=${a}$ and $a_{n+1}=a_n${signed(b)}$. Find $a_n$`, a: sum([b, 'n'], [a - b, '']), note: 'It is arithmetic with $d$ as the number' };
    }, 25),
    quiz('recursion-linear', 'a_{n+1} = k a_n + b', FORMULA, 'value', (d) => {
      const [k, x, c] = [d.pick([2, 3, 4]), d.other(-4, 4), d.other(-4, 5)];
      // x is the fixed point, and a_n - x is geometric.
      return { q: `$a_1=${x + c}$ and $a_{n+1}=${sum([k, 'a_n'], [x * (1 - k), ''])}$. Find $a_n$`, a: `${geometricText(c, k)}${signed(x)}`, note: 'Find $x$ with $x=kx+b$. Then $a_n-x$ is geometric' };
    }, 100),
    quiz('recursion-reciprocal', 'With the reciprocal', NUMBER, 'number', (d) => {
      const [b, k, n] = [d.int(1, 4), d.int(1, 4), d.int(4, 20)];
      return { q: `$a_1=${fr(1, b)}$ and $a_{n+1}=\\frac{a_n}{1+${k === 1 ? '' : k}a_n}$. Find $a_{${n}}$`, a: fr(1, b + (n - 1) * k), note: '$\\frac{1}{a_{n+1}}=\\frac{1}{a_n}+k$, so $\\frac{1}{a_n}$ is arithmetic' };
    }, 60),
    quiz('recursion-sign', 'With a changing sign', NUMBER, 'number', (d) => {
      const [a, k, n] = [d.other(-3, 3), d.int(2, 3), d.int(3, 5)];
      let value = a;
      for (let step = 2; step <= n; step += 1) value *= (step % 2 ? -1 : 1) * k;
      return { q: `$a_1=${a}$ and $a_n=(-1)^n\\cdot${k}a_{n-1}$ for $n\\ge2$. Find $a_{${n}}$`, a: value, note: 'Write each step with its own sign' };
    }, 45),
    quiz('recursion-period', 'A sequence that repeats', NUMBER, 'number', (d) => {
      const a = fr(d.pick([2, 3, 4, 5, -1, -2]));
      const next = (value: typeof a) => fr(1).minus(fr(1).over(value));
      const all = [a, next(a), next(next(a))];
      const n = d.int(20, 2030);
      return { q: `$a_1=${a}$ and $a_{n+1}=1-\\frac{1}{a_n}$. Find $a_{${n}}$`, a: all[(n - 1) % 3], note: 'Compute some terms. It repeats after 3' };
    }, 60),
    quiz('recursion-telescope', 'Add n each time', FORMULA, 'value', (d) => {
      const [a, k] = [d.int(-4, 6), d.int(1, 4)];
      return { q: `$a_1=${a}$ and $a_{n+1}=a_n+${2 * k}n$. Find $a_n$`, a: `${k === 1 ? '' : k}n(n-1)${a ? signed(a) : ''}`, note: '$a_n=a_1+\\sum(a_{k+1}-a_k)$' };
    }, 75),
  ]),
  group('sums', 'Other sums', [
    quiz('sigma-linear', 'Sigma of a linear rule', NUMBER, 'number', (d) => {
      const [a, b, n] = [d.int(1, 5), d.int(-5, 5), d.int(4, 12)];
      return { q: `$\\sum_{k=1}^{${n}}(${sum([a, 'k'], [b, ''])})$`, a: (a * n * (n + 1)) / 2 + b * n, note: '$\\sum k=\\frac{n(n+1)}{2}$ and $\\sum c=cn$' };
    }, 45),
    quiz('sigma-squares', 'Sum of squares', NUMBER, 'number', (d) => {
      const n = d.int(3, 12);
      return { q: `$1^2+2^2+\\cdots+${n}^2$`, a: (n * (n + 1) * (2 * n + 1)) / 6, note: '$\\sum k^2=\\frac{n(n+1)(2n+1)}{6}$' };
    }, 30),
    quiz('sigma-cubes', 'Sum of cubes', NUMBER, 'number', (d) => {
      const n = d.int(3, 10);
      return { q: `$1^3+2^3+\\cdots+${n}^3$`, a: ((n * (n + 1)) / 2) ** 2, note: '$\\sum k^3=\\left(\\frac{n(n+1)}{2}\\right)^2$' };
    }, 30),
    quiz('sum-groups', 'Split into two sums', FORMULA, 'value', (d) => {
      const [k, q] = [d.other(-3, 4), d.pick([2, 3])];
      const power = q === 2 ? '2^{n+1}-2' : '\\frac{3^{n+1}-3}{2}';
      return { q: `$a_n=${q}^{n}${signed(2 * k)}n$. Find $S_n$`, a: `${power}${k > 0 ? '+' : '-'}${Math.abs(k) === 1 ? '' : Math.abs(k)}n(n+1)`, note: 'Sum the geometric part and the arithmetic part apart' };
    }, 100),
    quiz('sum-telescoping', 'Telescoping sum', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(4, 50), d.pick([1, 1, 2])];
      return k === 1
        ? { q: `$\\frac{1}{1\\cdot2}+\\frac{1}{2\\cdot3}+\\cdots+\\frac{1}{${n}\\cdot${n + 1}}$`, a: fr(n, n + 1), note: '$\\frac{1}{k(k+1)}=\\frac{1}{k}-\\frac{1}{k+1}$' }
        : { q: `$\\frac{1}{1\\cdot3}+\\frac{1}{3\\cdot5}+\\cdots+\\frac{1}{${2 * n - 1}\\cdot${2 * n + 1}}$`, a: fr(n, 2 * n + 1), note: '$\\frac{1}{(2k-1)(2k+1)}=\\frac{1}{2}\\left(\\frac{1}{2k-1}-\\frac{1}{2k+1}\\right)$' };
    }, 45),
    quiz('sum-telescoping-roots', 'Telescoping sum with roots', VALUE, 'number', (d) => {
      const n = d.pick([4, 9, 16, 25, 36, 49, 64, 81, 100]);
      return { q: `$\\frac{1}{1+\\sqrt{2}}+\\frac{1}{\\sqrt{2}+\\sqrt{3}}+\\cdots+\\frac{1}{\\sqrt{${n - 1}}+\\sqrt{${n}}}$`, a: Math.sqrt(n) - 1, note: '$\\frac{1}{\\sqrt{k}+\\sqrt{k+1}}=\\sqrt{k+1}-\\sqrt{k}$' };
    }, 45),
  ]),
]);
