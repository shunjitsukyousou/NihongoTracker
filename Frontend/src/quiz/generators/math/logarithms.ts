import { group, INTERVAL, NUMBER, POINT, quiz, type Generator } from '../quiz';
import { above, below, fr, interval, open, signed, sum, type Dice } from '../tools';

const BASES = [2, 3, 4, 5, 6, 7] as const;
const SIGN = '输入 < 或 >。';
const less = ['<'];
const greater = ['>'];

/** An exponent with a size for this base that somebody can still work out. */
const powerFor = (d: Dice, a: number) => d.int(1, a <= 3 ? 4 : a <= 5 ? 3 : 2);

const compare = (name: string, title: string, note: string, make: (d: Dice) => [string, string, number]): Generator =>
  quiz(name, title, SIGN, 'word', (d) => {
    for (;;) {
      const [left, right, difference] = make(d);
      if (Math.abs(difference) > 1e-6) return { q: `$${left}\\;\\square\\;${right}$`, a: difference < 0 ? less : greater, note };
    }
  }, 16);

const decimal = (value: number) => Number(value.toFixed(2));
const log = (value: number, base: number) => Math.log(value) / Math.log(base);

/** The parts of an inequality with a base that keeps or turns the order. */
function relation(d: Dice, isTurned: boolean) {
  const [isUp, isIn] = [d.is(), d.is()];
  return { text: `${isUp ? (isIn ? '\\ge' : '>') : isIn ? '\\le' : '<'}`, isIn, isAbove: isUp !== isTurned };
}
const SMALL = ['\\frac{1}{2}', '\\frac{1}{3}', '0.5', '0.2'];

export const logarithms = group('exp-log', '指数与对数函数', [
  group('log-basics', '对数的定义', [
    quiz('log-value', '幂的对数', NUMBER, 'number', (d) => {
      const a = d.pick(BASES);
      const n = powerFor(d, a);
      return { q: `$\\log_{${a}}${a ** n}$`, a: n, note: '$\\log_a b=c$ 即 $a^c=b$' };
    }, 16),
    quiz('log-of-fraction', '分数的对数', NUMBER, 'number', (d) => {
      const a = d.pick(BASES);
      const n = powerFor(d, a);
      return { q: `$\\log_{${a}}\\frac{1}{${a ** n}}$`, a: -n, note: '$\\log_a\\frac{1}{b}=-\\log_a b$' };
    }, 16),
    quiz('log-small-base', '底数小于 1', NUMBER, 'number', (d) => {
      const a = d.pick(BASES);
      const n = powerFor(d, a);
      return { q: `$\\log_{\\frac{1}{${a}}}${a ** n}$`, a: -n, note: '$\\log_{\\frac{1}{a}}b=-\\log_a b$' };
    }, 20),
    quiz('log-of-root', '根式的对数', NUMBER, 'number', (d) => {
      const [a, n] = [d.pick([2, 3, 5, 7, 10]), d.pick([2, 3, 4])];
      return { q: `$\\log_{${a}}${n === 2 ? `\\sqrt{${a}}` : `\\sqrt[${n}]{${a}}`}$`, a: fr(1, n), note: '$\\sqrt[n]{a}=a^{\\frac{1}{n}}$' };
    }, 16),
    quiz('log-other-power', '底数与真数是同一数的幂', NUMBER, 'number', (d) => {
      const [a, m, n] = [d.pick([2, 3]), d.int(2, 4), d.int(1, 5)];
      return { q: `$\\log_{${a ** m}}${a ** n}$`, a: fr(n, m), note: '$\\log_{a^m}a^n=\\frac{n}{m}$' };
    }),
    quiz('log-one', '1 与底数的对数', NUMBER, 'number', (d) => {
      const [a, isOne] = [d.pick(['2', '3', '7', '0.5', '\\pi', '\\frac{1}{3}']), d.is()];
      return { q: `$\\log_{${a}}${isOne ? '1' : a}$`, a: isOne ? 0 : 1, note: '$\\log_a1=0$，$\\log_aa=1$' };
    }, 10),
    quiz('ln-value', '自然对数', NUMBER, 'number', (d) => {
      const n = d.other(-6, 6);
      const kind = d.int(0, 2);
      const m = d.int(2, 4);
      if (kind === 0) return { q: `$\\ln e^{${n}}$`, a: n, note: '$\\ln e^x=x$' };
      if (kind === 1) return { q: `$\\ln\\frac{1}{e^{${m}}}$`, a: -m, note: '$\\ln\\frac{1}{x}=-\\ln x$' };
      return { q: `$\\ln\\sqrt[${m}]{e}$`.replace('[2]', ''), a: fr(1, m), note: '$\\sqrt[n]{e}=e^{\\frac{1}{n}}$' };
    }, 16),
    quiz('lg-value', '常用对数', NUMBER, 'number', (d) => {
      const n = d.other(-5, 6);
      return { q: `$\\lg ${n > 0 ? 10 ** n : (10 ** n).toFixed(-n)}$`, a: n, note: '$\\lg x=\\log_{10}x$' };
    }, 16),
    quiz('power-of-log', '指数中含对数', NUMBER, 'number', (d) => {
      const [a, b, k] = [d.pick(['2', '3', '5', '10', 'e']), d.int(2, 9), d.int(1, 3)];
      const logText = a === 'e' ? '\\ln' : a === '10' ? '\\lg' : `\\log_{${a}}`;
      return { q: `$${a}^{${k === 1 ? '' : k}${logText} ${b}}$`, a: b ** k, note: '$a^{\\log_ab}=b$，$a^{k\\log_ab}=b^k$' };
    }, 20),
  ]),
  group('log-laws', '对数的运算法则', [
    quiz('log-sum', '对数相加', NUMBER, 'number', (d) => {
      const a = d.pick([2, 3, 5, 6, 10]);
      const n = a <= 3 ? d.int(2, 4) : 2;
      const total = a ** n;
      const x = d.pick(Array.from({ length: total - 2 }, (_, place) => place + 2).filter((value) => total % value === 0));
      return { q: `$\\log_{${a}}${x}+\\log_{${a}}${total / x}$`, a: n, note: '$\\log_ax+\\log_ay=\\log_a(xy)$' };
    }),
    quiz('log-difference', '对数相减', NUMBER, 'number', (d) => {
      const [a, m] = [d.pick([2, 3, 5, 6]), d.int(2, 7)];
      const n = a <= 3 ? d.int(1, 4) : d.int(1, 2);
      return { q: `$\\log_{${a}}${m * a ** n}-\\log_{${a}}${m}$`, a: n, note: '$\\log_ax-\\log_ay=\\log_a\\frac{x}{y}$' };
    }),
    quiz('log-factor', '对数前的系数', '化为一个对数，输入它的真数。', 'number', (d) => {
      const [a, x, n] = [d.pick([2, 3, 5, 7]), d.int(2, 6), d.int(2, 3)];
      return { q: `$${n}\\log_{${a}}${x}=\\log_{${a}}\\square$`, a: x ** n, note: '$n\\log_ax=\\log_ax^n$' };
    }, 20),
    quiz('lg-two-five', 'lg 2 与 lg 5', NUMBER, 'number', (d) => {
      const n = d.int(1, 3);
      const texts: [string, string] = d.pick([[`${n === 1 ? '' : n}\\lg2`, `\\lg${5 ** n}`], [`${n === 1 ? '' : n}\\lg5`, `\\lg${2 ** n}`]]);
      return { q: `$${d.shuffled(texts).join('+')}$`, a: n, note: '$\\lg2+\\lg5=1$' };
    }),
    quiz('log-split', '用 a、b 表示对数', '用 a、b 表示。', 'value', (d) => {
      const [m, n, k] = [d.int(0, 4), d.int(0, 3), d.int(0, 1)];
      if (m + n < 2) return { q: '已知 $a=\\lg2$，$b=\\lg3$，用 $a$，$b$ 表示 $\\lg6$', a: 'a+b', note: '$\\lg(xy)=\\lg x+\\lg y$' };
      return { q: `已知 $a=\\lg2$，$b=\\lg3$，用 $a$，$b$ 表示 $\\lg${2 ** m * 3 ** n * 10 ** k}$`, a: sum([m, 'a'], [n, 'b'], [k, '']), note: '把真数分解为 2、3、10 的积，$\\lg10=1$' };
    }, 60),
    quiz('log-split-five', '用 lg 2 表示 lg 5', '用 a、b 表示。', 'value', (d) => {
      const [m, n] = [d.int(1, 2), d.int(0, 2)];
      return { q: `已知 $a=\\lg2$，$b=\\lg3$，用 $a$，$b$ 表示 $\\lg${5 ** m * 3 ** n}$`, a: sum([-m, 'a'], [n, 'b'], [m, '']), note: '$\\lg5=1-\\lg2$' };
    }, 45),
  ]),
  group('base-change', '换底公式', [
    quiz('base-change-chain', '可以约去的积', NUMBER, 'number', (d) => {
      const [a, b] = d.shuffled([2, 3, 5, 7]);
      const [m, n] = [d.int(1, 2), d.int(1, 3)];
      return { q: `$\\log_{${a}}${b ** m}\\cdot\\log_{${b}}${a ** n}$`, a: m * n, note: '$\\log_ab\\cdot\\log_ba=1$' };
    }),
    quiz('base-change-three', '三个对数连乘', NUMBER, 'number', (d) => {
      const [a, b, c] = d.shuffled([2, 3, 5, 7]);
      const n = d.int(1, 3);
      return { q: `$\\log_{${a}}${b}\\cdot\\log_{${b}}${c}\\cdot\\log_{${c}}${a ** n}$`, a: n, note: '$\\log_ab\\cdot\\log_bc=\\log_ac$' };
    }),
    quiz('base-change-quotient', '同底对数之商', NUMBER, 'number', (d) => {
      const [c, a, m, n] = [d.pick(['\\ln', '\\lg', '\\log_7']), d.pick([2, 3]), d.int(1, 3), d.int(1, 5)];
      return { q: `$\\frac{${c} ${a ** n}}{${c} ${a ** m}}$`, a: fr(n, m), note: '$\\frac{\\log_cb}{\\log_ca}=\\log_ab$' };
    }),
    quiz('base-change-reciprocal', '对数的倒数', NUMBER, 'number', (d) => {
      const [x, y] = d.pick([[2, 5], [3, 12], [4, 9], [2, 18], [3, 27], [4, 25], [2, 50], [6, 6]]);
      const total = x * y;
      const a = total === 10 || total === 100 ? 10 : total === 81 ? 3 : 6;
      return { q: `$\\frac{1}{\\log_{${x}}${a}}+\\frac{1}{\\log_{${y}}${a}}$`, a: Math.round(log(total, a)), note: '$\\frac{1}{\\log_xa}=\\log_ax$' };
    }, 45),
  ]),
  group('exp-log-equations', '方程', [
    quiz('exp-equation', '指数方程', '输入 x。', 'number', (d) => {
      const a = d.pick([2, 3, 5]);
      const [k, b, n] = [d.int(1, 3), d.int(-4, 4), d.int(-2, a === 2 ? 5 : 3)];
      return { q: `$${a}^{${sum([k, 'x'], [b, ''])}}=${n < 0 ? `\\frac{1}{${a ** -n}}` : a ** n}$`, a: fr(n - b, k), note: '化为同底，再比较指数' };
    }),
    quiz('exp-equation-bases', '底数为同一数的幂', '输入 x。', 'number', (d) => {
      const [a, m, n, b] = [d.pick([2, 3]), d.int(2, 3), d.int(1, 3), d.other(-4, 4)];
      if (m === n) return { q: `$${a ** m}^{x}=${a}^{x${signed(b)}}$`, a: fr(b, m - 1), note: '$(a^m)^x=a^{mx}$' };
      return { q: `$${a ** m}^{x}=${a ** n}^{x${signed(b)}}$`, a: fr(n * b, m - n), note: '$(a^m)^x=a^{mx}$' };
    }, 45),
    quiz('log-equation', '对数方程', '输入 x。', 'number', (d) => {
      const a = d.pick([2, 3, 5]);
      const [k, b, n] = [d.int(1, 3), d.other(-9, 9), d.int(-1, 3)];
      const right = n < 0 ? fr(1, a) : fr(a ** n);
      return { q: `$\\log_{${a}}(${sum([k, 'x'], [b, ''])})=${n}$`, a: right.minus(b).over(k), note: '$\\log_ab=c$ 即 $a^c=b$' };
    }),
    quiz('log-equation-square', '含两个对数的方程', '输入所有解。', 'list', (d) => {
      const [p, a] = [d.int(2, 9), d.pick(['\\ln', '\\lg', '\\log_2'])];
      const q = d.int(1, p - 1);
      // The equation x(x+q-p) = pq has the roots p and -q, and only p is in the domain.
      return { q: `$${a} x+${a}(x${signed(q - p)})=${a} ${p * q}$`, a: p, wrong: [`${-q},\\,${p}`, -q, p + q, `${-p},\\,${q}`], note: '每个真数都要 $>0$，所以要检验' };
    }, 75),
    quiz('exp-equation-hidden', '可化为二次的方程', '输入所有解。', 'list', (d) => {
      const [a, [m, n]] = [d.pick([2, 3]), d.several(2, 0, 3)];
      return { q: `$${a * a}^x-${a ** m + a ** n}\\cdot${a}^x+${a ** (m + n)}=0$`, a: `${m},\\,${n}`, note: '令 $t=a^x$，其中 $t>0$' };
    }, 75),
  ]),
  group('exp-log-inequalities', '不等式', [
    quiz('exp-inequality', '指数不等式（底数大于 1）', INTERVAL, 'set', (d) => {
      const [a, n, b] = [d.pick([2, 3, 5]), d.int(-2, 3), d.int(-4, 4)];
      const r = relation(d, false);
      return { q: `$${a}^{${sum([1, 'x'], [b, ''])}}${r.text} ${n < 0 ? `\\frac{1}{${a ** -n}}` : a ** n}$`, a: r.isAbove ? above(n - b, r.isIn) : below(n - b, r.isIn), note: '$a>1$ 时，指数的大小方向不变' };
    }),
    quiz('exp-inequality-small', '指数不等式（底数小于 1）', INTERVAL, 'set', (d) => {
      const [a, n, b] = [d.pick([2, 3, 5]), d.int(1, 3), d.int(-4, 4)];
      const r = relation(d, true);
      return { q: `$\\left(\\frac{1}{${a}}\\right)^{${sum([1, 'x'], [b, ''])}}${r.text} \\frac{1}{${a ** n}}$`, a: r.isAbove ? above(n - b, r.isIn) : below(n - b, r.isIn), note: '$0<a<1$ 时，指数的大小方向相反' };
    }),
    quiz('log-ineq-zero', '对数与 0 比较（底数大于 1）', INTERVAL, 'set', (d) => {
      const [a, b] = [d.pick(['\\log_2', '\\log_3', '\\lg', '\\ln']), d.int(-6, 6)];
      const r = relation(d, false);
      return { q: `$${a}(${sum([1, 'x'], [b, ''])})${r.text} 0$`, a: r.isAbove ? above(1 - b, r.isIn) : interval(-b, 1 - b, false, r.isIn), note: '$0=\\log_a1$，且真数 $>0$' };
    }, 45),
    quiz('log-ineq-zero-small', '对数与 0 比较（底数小于 1）', INTERVAL, 'set', (d) => {
      const [a, b] = [d.pick(SMALL), d.int(-6, 6)];
      const r = relation(d, true);
      return { q: `$\\log_{${a}}(${sum([1, 'x'], [b, ''])})${r.text} 0$`, a: r.isAbove ? above(1 - b, r.isIn) : interval(-b, 1 - b, false, r.isIn), note: '$0<a<1$ 时方向改变，且真数 $>0$' };
    }, 45),
    quiz('log-ineq-number', '对数与常数比较', INTERVAL, 'set', (d) => {
      const [a, n, b] = [d.pick([2, 3]), d.int(1, 3), d.int(-6, 6)];
      const r = relation(d, false);
      return { q: `$\\log_{${a}}(${sum([1, 'x'], [b, ''])})${r.text} ${n}$`, a: r.isAbove ? above(a ** n - b, r.isIn) : interval(-b, a ** n - b, false, r.isIn), note: '$n=\\log_aa^n$，且真数 $>0$' };
    }, 45),
    quiz('log-ineq-two', '两个对数比较', INTERVAL, 'set', (d) => {
      const isSmall = d.is();
      const a = isSmall ? d.pick(SMALL) : d.pick(['2', '3', '5']);
      // log(x + p) and log(q - x), with a solution between -p and q.
      const [low, high] = d.several(2, -7, 7);
      const middle = fr(low + high, 2);
      const r = relation(d, isSmall);
      return {
        q: `$\\log_{${a}}(${sum([1, 'x'], [-low, ''])})${r.text}\\log_{${a}}(${high ? `${high}-x` : '-x'})$`,
        a: r.isAbove ? interval(middle, high, r.isIn, false) : interval(low, middle, false, r.isIn), note: '两个真数都要 $>0$',
      };
    }, 75),
  ]),
  group('exp-log-graphs', '图象与参数', [
    quiz('exp-fixed-point', '指数型函数的定点', POINT, 'tuple', (d) => {
      const [b, c] = [d.int(-6, 6), d.int(-6, 6)];
      return { q: `函数 $y=a^{${sum([1, 'x'], [b, ''])}}${c ? signed(c) : ''}$ 的图象恒过哪个定点？`, a: `(${-b},${c + 1})`, wrong: [`(${-b},${c})`, `(${b},${c + 1})`, `(${1 - b},${c})`, `(${1 - b},${c + 1})`], note: '$a^0=1$，令指数为 0' };
    }, 20),
    quiz('log-fixed-point', '对数型函数的定点', POINT, 'tuple', (d) => {
      const [b, c] = [d.int(-6, 6), d.int(-6, 6)];
      return { q: `函数 $y=\\log_a(${sum([1, 'x'], [b, ''])})${c ? signed(c) : ''}$ 的图象恒过哪个定点？`, a: `(${1 - b},${c})`, wrong: [`(${-b},${c})`, `(${1 - b},${c + 1})`, `(${1 + b},${c})`, `(${-b},${c + 1})`], note: '$\\log_a1=0$，令真数为 1' };
    }, 20),
    quiz('exp-parameter-up', '由单调递增求参数', INTERVAL, 'set', (d) => {
      const [k, b, isLog] = [d.int(1, 3), d.int(-5, 5), d.is()];
      const inner = sum([k, 'a'], [b, '']);
      return { q: `函数 $y=${isLog ? `\\log_{${inner}}x` : `(${inner})^x`}$ 单调递增，求 $a$ 的取值范围`, a: above(fr(1 - b, k)), note: '底数大于 1' };
    }),
    quiz('exp-parameter-down', '由单调递减求参数', INTERVAL, 'set', (d) => {
      const [k, b, isLog] = [d.int(1, 3), d.int(-5, 5), d.is()];
      const inner = sum([k, 'a'], [b, '']);
      return { q: `函数 $y=${isLog ? `\\log_{${inner}}x` : `(${inner})^x`}$ 单调递减，求 $a$ 的取值范围`, a: open(fr(-b, k), fr(1 - b, k)), note: '底数在 0 与 1 之间' };
    }),
    quiz('log-base-allowed', '对数底数的取值', INTERVAL, 'set', (d) => {
      const b = d.int(-6, 6);
      return { q: `若 $\\log_{${sum([1, 'a'], [b, ''])}}5$ 有意义，求 $a$ 的取值范围`, a: `${open(-b, 1 - b)}\\cup${above(1 - b)}`, note: '底数为正且不等于 1' };
    }),
    quiz('exp-values', 'a^x 与 1 的大小', INTERVAL, 'set', (d) => {
      const [isSmall, isOver] = [d.is(), d.is()];
      const a = isSmall ? d.pick(['0.5', '0.9', '\\left(\\frac{1}{3}\\right)']) : d.pick(['2', '1.1', '\\pi', 'e']);
      return { q: `$${a}^x${isOver ? '>' : '<'} 1$`, a: isSmall === isOver ? below(0) : above(0), note: '$a^0=1$' };
    }, 16),
    quiz('log-positive', '对数的正负', INTERVAL, 'set', (d) => {
      const [isSmall, isOver] = [d.is(), d.is()];
      const a = isSmall ? d.pick(SMALL) : d.pick(['2', '3', '10', 'e']);
      return { q: `$\\log_{${a}}x${isOver ? '>' : '<'} 0$`, a: isSmall === isOver ? open(0, 1) : above(1), note: '$\\log_a1=0$，且 $x>0$' };
    }, 16),
    quiz('exp-base-allowed', '指数函数底数的取值', INTERVAL, 'set', (d) => {
      const b = d.int(-6, 6);
      return { q: `若 $y=(${sum([1, 'a'], [b, ''])})^x$ 是指数函数，求 $a$ 的取值范围`, a: `${open(-b, 1 - b)}\\cup${above(1 - b)}`, note: '底数为正且不等于 1' };
    }),
  ]),
  group('compare-exp-log', '比较大小', [
    compare('compare-power-big', '同底数的幂（底数大于 1）', '$a>1$ 时 $a^x$ 单调递增', (d) => {
      const [a, m, n] = [d.pick([2, 3, 1.5, 1.2, 5]), d.int(-20, 25) / 10, d.int(-20, 25) / 10];
      return [`${a}^{${m}}`, `${a}^{${n}}`, m - n];
    }),
    compare('compare-power-small', '同底数的幂（底数小于 1）', '$0<a<1$ 时 $a^x$ 单调递减', (d) => {
      const [a, m, n] = [d.pick([0.5, 0.2, 0.7, 0.9, 0.3]), d.int(-20, 25) / 10, d.int(-20, 25) / 10];
      return [`${a}^{${m}}`, `${a}^{${n}}`, n - m];
    }),
    compare('compare-power-base', '同指数的幂', '底数为正时，$p>0$ 则 $x^p$ 单调递增，$p<0$ 则单调递减', (d) => {
      const [p, a, b] = [d.pick([0.5, 2, 3, -0.5, -1, -2, 0.3]), d.int(2, 80) / 10, d.int(2, 80) / 10];
      return [`${a}^{${p}}`, `${b}^{${p}}`, (a - b) * p];
    }),
    compare('compare-log-big', '同底对数（底数大于 1）', '$a>1$ 时 $\\log_ax$ 单调递增', (d) => {
      const [a, x, y] = [d.pick([2, 3, 5, 1.5]), d.int(1, 90) / 10, d.int(1, 90) / 10];
      return [`\\log_{${a}}${x}`, `\\log_{${a}}${y}`, x - y];
    }),
    compare('compare-log-small', '同底对数（底数小于 1）', '$0<a<1$ 时 $\\log_ax$ 单调递减', (d) => {
      const [a, x, y] = [d.pick([0.5, 0.2, 0.9, 0.3]), d.int(1, 90) / 10, d.int(1, 90) / 10];
      return [`\\log_{${a}}${x}`, `\\log_{${a}}${y}`, y - x];
    }),
    compare('compare-with-one', '幂与 1 比较', '$a^0=1$', (d) => {
      const [a, p] = [d.pick([2, 3, 1.1, 0.5, 0.9, 0.2]), d.other(-20, 20) / 10];
      return [`${a}^{${p}}`, '1', (a - 1) * p];
    }),
    compare('compare-log-zero', '对数与 0 比较', '底数与真数在 1 的同侧时对数为正', (d) => {
      const [a, x] = [d.pick([2, 3, 10, 0.5, 0.2]), d.pick([0.1, 0.3, 0.8, 1.2, 2, 5])];
      return [`\\log_{${a}}${x}`, '0', log(x, a)];
    }),
    compare('compare-log-one', '对数与 1 比较', '$\\log_aa=1$', (d) => {
      const [a, x] = [d.pick([2, 3, 5, 0.5, 0.3]), d.pick([0.2, 0.4, 0.8, 1.5, 2.5, 4, 6])];
      return [`\\log_{${a}}${x}`, '1', log(x, a) - 1];
    }),
    quiz('order-three', '三个数排序', '从小到大输入顺序，例如 bac。', 'word', (d) => {
      const low = d.pick<[string, number]>([['\\log_2 0.3', log(0.3, 2)], ['\\log_{0.5}3', log(3, 0.5)], ['\\ln0.5', Math.log(0.5)], ['\\lg0.2', Math.log10(0.2)]]);
      const middle = d.pick<[string, number]>([['0.3^{2}', 0.09], ['2^{-0.5}', 2 ** -0.5], ['0.5^{0.3}', 0.5 ** 0.3], ['\\log_32', log(2, 3)], ['\\ln2', Math.log(2)]]);
      const high = d.pick<[string, number]>([['2^{0.3}', 2 ** 0.3], ['\\log_23', log(3, 2)], ['3^{0.5}', 3 ** 0.5], ['0.5^{-0.2}', 0.5 ** -0.2]]);
      const all = d.shuffled([low, middle, high]);
      const order = [...all].sort((x, y) => x[1] - y[1]).map((item) => 'abc'[all.indexOf(item)]).join('');
      return { q: `$a=${all[0][0]}$，$b=${all[1][0]}$，$c=${all[2][0]}$`, a: [order, [...order].join('<'), [...order].join(',')], note: '分别与 0 和 1 比较' };
    }, 60),
  ]),
  group('exponential-models', '增长与衰减', [
    quiz('doubling', '倍增', NUMBER, 'number', (d) => {
      const [n, t, k] = [d.int(1, 9) * 100, d.int(2, 10), d.int(2, 5)];
      return { q: `某种细胞每 ${t} 小时数量翻一倍，现有 ${n} 个，${t * k} 小时后有多少个？`, a: n * 2 ** k, note: '$N=N_0\\cdot2^{t/T}$' };
    }),
    quiz('half-life', '半衰期', NUMBER, 'number', (d) => {
      const [n, t, k] = [d.int(1, 9), d.int(2, 12), d.int(2, 5)];
      return { q: `某物质的半衰期为 ${t} 天，${n * 2 ** k} 克经过 ${t * k} 天后剩多少克？`, a: n, note: '$N=N_0\\cdot\\left(\\frac{1}{2}\\right)^{t/T}$' };
    }),
    quiz('compound-growth', '按百分率增长', NUMBER, 'number', (d) => {
      const [n, p] = [d.int(1, 9) * 1000, d.pick([10, 20, 50])];
      return { q: `某产品的年产量为 ${n}，每年增长 ${p}%，2 年后的年产量是多少？`, a: decimal(n * (1 + p / 100) ** 2), note: '$N=N_0(1+p)^t$' };
    }, 45),
  ]),
]);
