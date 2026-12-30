import { group, INTERVAL, NUMBER, POINT, quiz, type Generator } from '../quiz';
import { above, below, fr, interval, open, signed, sum, type Dice } from '../tools';

const BASES = [2, 3, 4, 5, 6, 7] as const;
const SIGN = 'Type < or >.';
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

export const logarithms = group('exp-log', 'Exponentials and logarithms', [
  group('log-basics', 'What a logarithm is', [
    quiz('log-value', 'Logarithm of a power', NUMBER, 'number', (d) => {
      const a = d.pick(BASES);
      const n = powerFor(d, a);
      return { q: `$\\log_{${a}}${a ** n}$`, a: n, note: '$\\log_a b=c$ means $a^c=b$' };
    }, 16),
    quiz('log-of-fraction', 'Logarithm of a fraction', NUMBER, 'number', (d) => {
      const a = d.pick(BASES);
      const n = powerFor(d, a);
      return { q: `$\\log_{${a}}\\frac{1}{${a ** n}}$`, a: -n, note: '$\\log_a\\frac{1}{b}=-\\log_a b$' };
    }, 16),
    quiz('log-small-base', 'Base below 1', NUMBER, 'number', (d) => {
      const a = d.pick(BASES);
      const n = powerFor(d, a);
      return { q: `$\\log_{\\frac{1}{${a}}}${a ** n}$`, a: -n, note: '$\\log_{\\frac{1}{a}}b=-\\log_a b$' };
    }, 20),
    quiz('log-of-root', 'Logarithm of a root', NUMBER, 'number', (d) => {
      const [a, n] = [d.pick([2, 3, 5, 7, 10]), d.pick([2, 3, 4])];
      return { q: `$\\log_{${a}}${n === 2 ? `\\sqrt{${a}}` : `\\sqrt[${n}]{${a}}`}$`, a: fr(1, n), note: '$\\sqrt[n]{a}=a^{\\frac{1}{n}}$' };
    }, 16),
    quiz('log-other-power', 'Both are powers of the same number', NUMBER, 'number', (d) => {
      const [a, m, n] = [d.pick([2, 3]), d.int(2, 4), d.int(1, 5)];
      return { q: `$\\log_{${a ** m}}${a ** n}$`, a: fr(n, m), note: '$\\log_{a^m}a^n=\\frac{n}{m}$' };
    }),
    quiz('log-one', 'Logarithm of 1 and of the base', NUMBER, 'number', (d) => {
      const [a, isOne] = [d.pick(['2', '3', '7', '0.5', '\\pi', '\\frac{1}{3}']), d.is()];
      return { q: `$\\log_{${a}}${isOne ? '1' : a}$`, a: isOne ? 0 : 1, note: '$\\log_a1=0$ and $\\log_aa=1$' };
    }, 10),
    quiz('ln-value', 'Natural logarithm', NUMBER, 'number', (d) => {
      const n = d.other(-6, 6);
      const kind = d.int(0, 2);
      const m = d.int(2, 4);
      if (kind === 0) return { q: `$\\ln e^{${n}}$`, a: n, note: '$\\ln e^x=x$' };
      if (kind === 1) return { q: `$\\ln\\frac{1}{e^{${m}}}$`, a: -m, note: '$\\ln\\frac{1}{x}=-\\ln x$' };
      return { q: `$\\ln\\sqrt[${m}]{e}$`.replace('[2]', ''), a: fr(1, m), note: '$\\sqrt[n]{e}=e^{\\frac{1}{n}}$' };
    }, 16),
    quiz('lg-value', 'Logarithm with base 10', NUMBER, 'number', (d) => {
      const n = d.other(-5, 6);
      return { q: `$\\lg ${n > 0 ? 10 ** n : (10 ** n).toFixed(-n)}$`, a: n, note: '$\\lg x=\\log_{10}x$' };
    }, 16),
    quiz('power-of-log', 'A power with a logarithm', NUMBER, 'number', (d) => {
      const [a, b, k] = [d.pick(['2', '3', '5', '10', 'e']), d.int(2, 9), d.int(1, 3)];
      const logText = a === 'e' ? '\\ln' : a === '10' ? '\\lg' : `\\log_{${a}}`;
      return { q: `$${a}^{${k === 1 ? '' : k}${logText} ${b}}$`, a: b ** k, note: '$a^{\\log_ab}=b$ and $a^{k\\log_ab}=b^k$' };
    }, 20),
  ]),
  group('log-laws', 'Laws of logarithms', [
    quiz('log-sum', 'Sum of logarithms', NUMBER, 'number', (d) => {
      const a = d.pick([2, 3, 5, 6, 10]);
      const n = a <= 3 ? d.int(2, 4) : 2;
      const total = a ** n;
      const x = d.pick(Array.from({ length: total - 2 }, (_, place) => place + 2).filter((value) => total % value === 0));
      return { q: `$\\log_{${a}}${x}+\\log_{${a}}${total / x}$`, a: n, note: '$\\log_ax+\\log_ay=\\log_a(xy)$' };
    }),
    quiz('log-difference', 'Difference of logarithms', NUMBER, 'number', (d) => {
      const [a, m] = [d.pick([2, 3, 5, 6]), d.int(2, 7)];
      const n = a <= 3 ? d.int(1, 4) : d.int(1, 2);
      return { q: `$\\log_{${a}}${m * a ** n}-\\log_{${a}}${m}$`, a: n, note: '$\\log_ax-\\log_ay=\\log_a\\frac{x}{y}$' };
    }),
    quiz('log-factor', 'A number before a logarithm', 'Write it as one logarithm, and type its number.', 'number', (d) => {
      const [a, x, n] = [d.pick([2, 3, 5, 7]), d.int(2, 6), d.int(2, 3)];
      return { q: `$${n}\\log_{${a}}${x}=\\log_{${a}}\\square$`, a: x ** n, note: '$n\\log_ax=\\log_ax^n$' };
    }, 20),
    quiz('lg-two-five', 'lg 2 and lg 5', NUMBER, 'number', (d) => {
      const n = d.int(1, 3);
      const texts: [string, string] = d.pick([[`${n === 1 ? '' : n}\\lg2`, `\\lg${5 ** n}`], [`${n === 1 ? '' : n}\\lg5`, `\\lg${2 ** n}`]]);
      return { q: `$${d.shuffled(texts).join('+')}$`, a: n, note: '$\\lg2+\\lg5=1$' };
    }),
    quiz('log-split', 'Write a logarithm with a and b', 'Type it with a and b.', 'value', (d) => {
      const [m, n, k] = [d.int(0, 4), d.int(0, 3), d.int(0, 1)];
      if (m + n < 2) return { q: '$a=\\lg2$, $b=\\lg3$. Write $\\lg6$ with $a$ and $b$', a: 'a+b', note: '$\\lg(xy)=\\lg x+\\lg y$' };
      return { q: `$a=\\lg2$, $b=\\lg3$. Write $\\lg${2 ** m * 3 ** n * 10 ** k}$ with $a$ and $b$`, a: sum([m, 'a'], [n, 'b'], [k, '']), note: 'Factor the number into 2, 3, and 10. $\\lg10=1$' };
    }, 60),
    quiz('log-split-five', 'lg 5 with lg 2', 'Type it with a and b.', 'value', (d) => {
      const [m, n] = [d.int(1, 2), d.int(0, 2)];
      return { q: `$a=\\lg2$, $b=\\lg3$. Write $\\lg${5 ** m * 3 ** n}$ with $a$ and $b$`, a: sum([-m, 'a'], [n, 'b'], [m, '']), note: '$\\lg5=1-\\lg2$' };
    }, 45),
  ]),
  group('base-change', 'Change of base', [
    quiz('base-change-chain', 'Product that cancels', NUMBER, 'number', (d) => {
      const [a, b] = d.shuffled([2, 3, 5, 7]);
      const [m, n] = [d.int(1, 2), d.int(1, 3)];
      return { q: `$\\log_{${a}}${b ** m}\\cdot\\log_{${b}}${a ** n}$`, a: m * n, note: '$\\log_ab\\cdot\\log_ba=1$' };
    }),
    quiz('base-change-three', 'A chain of three', NUMBER, 'number', (d) => {
      const [a, b, c] = d.shuffled([2, 3, 5, 7]);
      const n = d.int(1, 3);
      return { q: `$\\log_{${a}}${b}\\cdot\\log_{${b}}${c}\\cdot\\log_{${c}}${a ** n}$`, a: n, note: '$\\log_ab\\cdot\\log_bc=\\log_ac$' };
    }),
    quiz('base-change-quotient', 'Quotient with the same base', NUMBER, 'number', (d) => {
      const [c, a, m, n] = [d.pick(['\\ln', '\\lg', '\\log_7']), d.pick([2, 3]), d.int(1, 3), d.int(1, 5)];
      return { q: `$\\frac{${c} ${a ** n}}{${c} ${a ** m}}$`, a: fr(n, m), note: '$\\frac{\\log_cb}{\\log_ca}=\\log_ab$' };
    }),
    quiz('base-change-reciprocal', 'One over a logarithm', NUMBER, 'number', (d) => {
      const [x, y] = d.pick([[2, 5], [3, 12], [4, 9], [2, 18], [3, 27], [4, 25], [2, 50], [6, 6]]);
      const total = x * y;
      const a = total === 10 || total === 100 ? 10 : total === 81 ? 3 : 6;
      return { q: `$\\frac{1}{\\log_{${x}}${a}}+\\frac{1}{\\log_{${y}}${a}}$`, a: Math.round(log(total, a)), note: '$\\frac{1}{\\log_xa}=\\log_ax$' };
    }, 45),
  ]),
  group('exp-log-equations', 'Equations', [
    quiz('exp-equation', 'Exponential equation', 'Type x.', 'number', (d) => {
      const a = d.pick([2, 3, 5]);
      const [k, b, n] = [d.int(1, 3), d.int(-4, 4), d.int(-2, a === 2 ? 5 : 3)];
      return { q: `$${a}^{${sum([k, 'x'], [b, ''])}}=${n < 0 ? `\\frac{1}{${a ** -n}}` : a ** n}$`, a: fr(n - b, k), note: 'Write both sides with the same base, and compare the exponents' };
    }),
    quiz('exp-equation-bases', 'Bases that are powers of one number', 'Type x.', 'number', (d) => {
      const [a, m, n, b] = [d.pick([2, 3]), d.int(2, 3), d.int(1, 3), d.other(-4, 4)];
      if (m === n) return { q: `$${a ** m}^{x}=${a}^{x${signed(b)}}$`, a: fr(b, m - 1), note: '$(a^m)^x=a^{mx}$' };
      return { q: `$${a ** m}^{x}=${a ** n}^{x${signed(b)}}$`, a: fr(n * b, m - n), note: '$(a^m)^x=a^{mx}$' };
    }, 45),
    quiz('log-equation', 'Logarithmic equation', 'Type x.', 'number', (d) => {
      const a = d.pick([2, 3, 5]);
      const [k, b, n] = [d.int(1, 3), d.other(-9, 9), d.int(-1, 3)];
      const right = n < 0 ? fr(1, a) : fr(a ** n);
      return { q: `$\\log_{${a}}(${sum([k, 'x'], [b, ''])})=${n}$`, a: right.minus(b).over(k), note: '$\\log_ab=c$ means $a^c=b$' };
    }),
    quiz('log-equation-square', 'With two logarithms and a condition', 'Type all solutions.', 'list', (d) => {
      const [p, a] = [d.int(2, 9), d.pick(['\\ln', '\\lg', '\\log_2'])];
      const q = d.int(1, p - 1);
      // The equation x(x+q-p) = pq has the roots p and -q, and only p is in the domain.
      return { q: `$${a} x+${a}(x${signed(q - p)})=${a} ${p * q}$`, a: p, note: 'Each logarithm needs $>0$, so check the solutions' };
    }, 75),
    quiz('exp-equation-hidden', 'A hidden quadratic', 'Type all solutions.', 'list', (d) => {
      const [a, [m, n]] = [d.pick([2, 3]), d.several(2, 0, 3)];
      return { q: `$${a * a}^x-${a ** m + a ** n}\\cdot${a}^x+${a ** (m + n)}=0$`, a: `${m},\\,${n}`, note: 'Set $t=a^x$ with $t>0$' };
    }, 75),
  ]),
  group('exp-log-inequalities', 'Inequalities', [
    quiz('exp-inequality', 'Exponential, base above 1', INTERVAL, 'set', (d) => {
      const [a, n, b] = [d.pick([2, 3, 5]), d.int(-2, 3), d.int(-4, 4)];
      const r = relation(d, false);
      return { q: `$${a}^{${sum([1, 'x'], [b, ''])}}${r.text} ${n < 0 ? `\\frac{1}{${a ** -n}}` : a ** n}$`, a: r.isAbove ? above(n - b, r.isIn) : below(n - b, r.isIn), note: 'For $a>1$, the exponents have the same order' };
    }),
    quiz('exp-inequality-small', 'Exponential, base below 1', INTERVAL, 'set', (d) => {
      const [a, n, b] = [d.pick([2, 3, 5]), d.int(1, 3), d.int(-4, 4)];
      const r = relation(d, true);
      return { q: `$\\left(\\frac{1}{${a}}\\right)^{${sum([1, 'x'], [b, ''])}}${r.text} \\frac{1}{${a ** n}}$`, a: r.isAbove ? above(n - b, r.isIn) : below(n - b, r.isIn), note: 'For $0<a<1$, the exponents have the opposite order' };
    }),
    quiz('log-ineq-zero', 'Logarithm and 0, base above 1', INTERVAL, 'set', (d) => {
      const [a, b] = [d.pick(['\\log_2', '\\log_3', '\\lg', '\\ln']), d.int(-6, 6)];
      const r = relation(d, false);
      return { q: `$${a}(${sum([1, 'x'], [b, ''])})${r.text} 0$`, a: r.isAbove ? above(1 - b, r.isIn) : interval(-b, 1 - b, false, r.isIn), note: '$0=\\log_a1$, and the number in the logarithm is $>0$' };
    }, 45),
    quiz('log-ineq-zero-small', 'Logarithm and 0, base below 1', INTERVAL, 'set', (d) => {
      const [a, b] = [d.pick(SMALL), d.int(-6, 6)];
      const r = relation(d, true);
      return { q: `$\\log_{${a}}(${sum([1, 'x'], [b, ''])})${r.text} 0$`, a: r.isAbove ? above(1 - b, r.isIn) : interval(-b, 1 - b, false, r.isIn), note: 'For $0<a<1$, the order turns. The number in the logarithm is $>0$' };
    }, 45),
    quiz('log-ineq-number', 'Logarithm and a number', INTERVAL, 'set', (d) => {
      const [a, n, b] = [d.pick([2, 3]), d.int(1, 3), d.int(-6, 6)];
      const r = relation(d, false);
      return { q: `$\\log_{${a}}(${sum([1, 'x'], [b, ''])})${r.text} ${n}$`, a: r.isAbove ? above(a ** n - b, r.isIn) : interval(-b, a ** n - b, false, r.isIn), note: '$n=\\log_aa^n$, and the number in the logarithm is $>0$' };
    }, 45),
    quiz('log-ineq-two', 'Two logarithms', INTERVAL, 'set', (d) => {
      const isSmall = d.is();
      const a = isSmall ? d.pick(SMALL) : d.pick(['2', '3', '5']);
      // log(x + p) and log(q - x), with a solution between -p and q.
      const [low, high] = d.several(2, -7, 7);
      const middle = fr(low + high, 2);
      const r = relation(d, isSmall);
      return {
        q: `$\\log_{${a}}(${sum([1, 'x'], [-low, ''])})${r.text}\\log_{${a}}(${high ? `${high}-x` : '-x'})$`,
        a: r.isAbove ? interval(middle, high, r.isIn, false) : interval(low, middle, false, r.isIn), note: 'Both numbers in the logarithms are $>0$',
      };
    }, 75),
  ]),
  group('exp-log-graphs', 'Graphs and parameters', [
    quiz('exp-fixed-point', 'Fixed point of an exponential', POINT, 'tuple', (d) => {
      const [b, c] = [d.int(-6, 6), d.int(-6, 6)];
      return { q: `Which point is on $y=a^{${sum([1, 'x'], [b, ''])}}${c ? signed(c) : ''}$ for each $a$?`, a: `(${-b},${c + 1})`, note: '$a^0=1$, so set the exponent to 0' };
    }, 20),
    quiz('log-fixed-point', 'Fixed point of a logarithm', POINT, 'tuple', (d) => {
      const [b, c] = [d.int(-6, 6), d.int(-6, 6)];
      return { q: `Which point is on $y=\\log_a(${sum([1, 'x'], [b, ''])})${c ? signed(c) : ''}$ for each $a$?`, a: `(${1 - b},${c})`, note: '$\\log_a1=0$, so set the number in the logarithm to 1' };
    }, 20),
    quiz('exp-parameter-up', 'Parameter of an increasing one', INTERVAL, 'set', (d) => {
      const [k, b, isLog] = [d.int(1, 3), d.int(-5, 5), d.is()];
      const inner = sum([k, 'a'], [b, '']);
      return { q: `$y=${isLog ? `\\log_{${inner}}x` : `(${inner})^x`}$ is increasing. Which values can $a$ have?`, a: above(fr(1 - b, k)), note: 'The base is above 1' };
    }),
    quiz('exp-parameter-down', 'Parameter of a decreasing one', INTERVAL, 'set', (d) => {
      const [k, b, isLog] = [d.int(1, 3), d.int(-5, 5), d.is()];
      const inner = sum([k, 'a'], [b, '']);
      return { q: `$y=${isLog ? `\\log_{${inner}}x` : `(${inner})^x`}$ is decreasing. Which values can $a$ have?`, a: open(fr(-b, k), fr(1 - b, k)), note: 'The base is between 0 and 1' };
    }),
    quiz('log-base-allowed', 'Which bases are allowed', INTERVAL, 'set', (d) => {
      const b = d.int(-6, 6);
      return { q: `For which $a$ is $\\log_{${sum([1, 'a'], [b, ''])}}5$ defined?`, a: `${open(-b, 1 - b)}\\cup${above(1 - b)}`, note: 'A base is positive and not 1' };
    }),
    quiz('exp-values', 'Where a^x is above or below 1', INTERVAL, 'set', (d) => {
      const [isSmall, isOver] = [d.is(), d.is()];
      const a = isSmall ? d.pick(['0.5', '0.9', '\\left(\\frac{1}{3}\\right)']) : d.pick(['2', '1.1', '\\pi', 'e']);
      return { q: `$${a}^x${isOver ? '>' : '<'} 1$`, a: isSmall === isOver ? below(0) : above(0), note: '$a^0=1$' };
    }, 16),
    quiz('log-positive', 'Where a logarithm is positive or negative', INTERVAL, 'set', (d) => {
      const [isSmall, isOver] = [d.is(), d.is()];
      const a = isSmall ? d.pick(SMALL) : d.pick(['2', '3', '10', 'e']);
      return { q: `$\\log_{${a}}x${isOver ? '>' : '<'} 0$`, a: isSmall === isOver ? open(0, 1) : above(1), note: '$\\log_a1=0$, and $x>0$' };
    }, 16),
    quiz('exp-base-allowed', 'When a^x is an exponential function', INTERVAL, 'set', (d) => {
      const b = d.int(-6, 6);
      return { q: `For which $a$ is $y=(${sum([1, 'a'], [b, ''])})^x$ an exponential function?`, a: `${open(-b, 1 - b)}\\cup${above(1 - b)}`, note: 'The base is positive and not 1' };
    }),
  ]),
  group('compare-exp-log', 'Compare sizes', [
    compare('compare-power-big', 'Same base above 1', '$a^x$ goes up for $a>1$', (d) => {
      const [a, m, n] = [d.pick([2, 3, 1.5, 1.2, 5]), d.int(-20, 25) / 10, d.int(-20, 25) / 10];
      return [`${a}^{${m}}`, `${a}^{${n}}`, m - n];
    }),
    compare('compare-power-small', 'Same base below 1', '$a^x$ goes down for $0<a<1$', (d) => {
      const [a, m, n] = [d.pick([0.5, 0.2, 0.7, 0.9, 0.3]), d.int(-20, 25) / 10, d.int(-20, 25) / 10];
      return [`${a}^{${m}}`, `${a}^{${n}}`, n - m];
    }),
    compare('compare-power-base', 'Same exponent', 'For positive bases, $x^p$ goes up for $p>0$, and down for $p<0$', (d) => {
      const [p, a, b] = [d.pick([0.5, 2, 3, -0.5, -1, -2, 0.3]), d.int(2, 80) / 10, d.int(2, 80) / 10];
      return [`${a}^{${p}}`, `${b}^{${p}}`, (a - b) * p];
    }),
    compare('compare-log-big', 'Logarithms with a base above 1', '$\\log_ax$ goes up for $a>1$', (d) => {
      const [a, x, y] = [d.pick([2, 3, 5, 1.5]), d.int(1, 90) / 10, d.int(1, 90) / 10];
      return [`\\log_{${a}}${x}`, `\\log_{${a}}${y}`, x - y];
    }),
    compare('compare-log-small', 'Logarithms with a base below 1', '$\\log_ax$ goes down for $0<a<1$', (d) => {
      const [a, x, y] = [d.pick([0.5, 0.2, 0.9, 0.3]), d.int(1, 90) / 10, d.int(1, 90) / 10];
      return [`\\log_{${a}}${x}`, `\\log_{${a}}${y}`, y - x];
    }),
    compare('compare-with-one', 'A power and 1', '$a^0=1$', (d) => {
      const [a, p] = [d.pick([2, 3, 1.1, 0.5, 0.9, 0.2]), d.other(-20, 20) / 10];
      return [`${a}^{${p}}`, '1', (a - 1) * p];
    }),
    compare('compare-log-zero', 'A logarithm and 0', 'Positive when the base and the number are on the same side of 1', (d) => {
      const [a, x] = [d.pick([2, 3, 10, 0.5, 0.2]), d.pick([0.1, 0.3, 0.8, 1.2, 2, 5])];
      return [`\\log_{${a}}${x}`, '0', log(x, a)];
    }),
    compare('compare-log-one', 'A logarithm and 1', '$\\log_aa=1$', (d) => {
      const [a, x] = [d.pick([2, 3, 5, 0.5, 0.3]), d.pick([0.2, 0.4, 0.8, 1.5, 2.5, 4, 6])];
      return [`\\log_{${a}}${x}`, '1', log(x, a) - 1];
    }),
    quiz('order-three', 'Put three numbers in order', 'Type the order from small to large, as bac.', 'word', (d) => {
      const low = d.pick<[string, number]>([['\\log_2 0.3', log(0.3, 2)], ['\\log_{0.5}3', log(3, 0.5)], ['\\ln0.5', Math.log(0.5)], ['\\lg0.2', Math.log10(0.2)]]);
      const middle = d.pick<[string, number]>([['0.3^{2}', 0.09], ['2^{-0.5}', 2 ** -0.5], ['0.5^{0.3}', 0.5 ** 0.3], ['\\log_32', log(2, 3)], ['\\ln2', Math.log(2)]]);
      const high = d.pick<[string, number]>([['2^{0.3}', 2 ** 0.3], ['\\log_23', log(3, 2)], ['3^{0.5}', 3 ** 0.5], ['0.5^{-0.2}', 0.5 ** -0.2]]);
      const all = d.shuffled([low, middle, high]);
      const order = [...all].sort((x, y) => x[1] - y[1]).map((item) => 'abc'[all.indexOf(item)]).join('');
      return { q: `$a=${all[0][0]}$, $b=${all[1][0]}$, $c=${all[2][0]}$`, a: [order, [...order].join('<'), [...order].join(',')], note: 'Compare each one with 0 and 1' };
    }, 60),
  ]),
  group('exponential-models', 'Growth and decay', [
    quiz('doubling', 'Doubling', NUMBER, 'number', (d) => {
      const [n, t, k] = [d.int(1, 9) * 100, d.int(2, 10), d.int(2, 5)];
      return { q: `${n} cells double every ${t} hours. How many are there after ${t * k} hours?`, a: n * 2 ** k, note: '$N=N_0\\cdot2^{t/T}$' };
    }),
    quiz('half-life', 'Half-life', NUMBER, 'number', (d) => {
      const [n, t, k] = [d.int(1, 9), d.int(2, 12), d.int(2, 5)];
      return { q: `The half-life is ${t} days. How much of ${n * 2 ** k} g is left after ${t * k} days?`, a: n, note: '$N=N_0\\cdot\\left(\\frac{1}{2}\\right)^{t/T}$' };
    }),
    quiz('compound-growth', 'Growth of some percent', NUMBER, 'number', (d) => {
      const [n, p] = [d.int(1, 9) * 1000, d.pick([10, 20, 50])];
      return { q: `${n} grows by ${p}% each year. What is it after 2 years?`, a: decimal(n * (1 + p / 100) ** 2), note: '$N=N_0(1+p)^t$' };
    }, 45),
  ]),
]);
