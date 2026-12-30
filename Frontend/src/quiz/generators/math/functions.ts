import { group, INTERVAL, NUMBER, POINT, quiz, VALUE, yes, YES_NO } from '../quiz';
import { above, below, cube, fr, interval, isSquare, open, poly, root, signed, sum, term, without } from '../tools';

const base = (a: number | string) => (typeof a === 'number' ? `${a}` : `\\left(${a}\\right)`);
const PARITY = 'Type odd, even, or neither.';
const odd = ['odd', 'o'];
const even = ['even', 'e'];
const neither = ['neither', 'n'];
const parityOf = (kind: 'odd' | 'even' | 'neither') => ({ odd, even, neither })[kind];

/** A question about a function from a list, with the answer odd, even, or neither. */
const parity = (name: string, title: string, note: string, rows: [string, 'odd' | 'even' | 'neither'][]) =>
  quiz(name, title, PARITY, 'word', (d) => {
    const [text, kind] = d.pick(rows);
    return { q: `$f(x)=${text}$`, a: parityOf(kind), note };
  }, 20);

const TREND = 'Type up or down.';
const trend = (isUp: boolean) => (isUp ? ['up', 'u', 'increasing'] : ['down', 'd', 'decreasing']);

/** x-3, or x for 0. */
const shift = (value: number) => (value ? `x${signed(value)}` : 'x');

export const functions = group('functions', 'Functions', [
  group('function-values', 'Values', [
    quiz('function-value', 'Put a number into a function', NUMBER, 'number', (d) => {
      const [a, b, c, x] = [d.other(-3, 3), d.int(-6, 6), d.int(-9, 9), d.int(-4, 4)];
      return { q: `$f(x)=${poly([a, b, c])}$. Find $f(${x})$`, a: a * x * x + b * x + c, note: 'Put brackets around a negative number' };
    }),
    quiz('function-inner', 'f of an expression is given', NUMBER, 'number', (d) => {
      const [k, b, m, n, t] = [d.int(2, 4), d.other(-5, 5), d.other(-3, 3), d.other(-5, 5), d.int(-4, 5)];
      return { q: `$f(${sum([k, 'x'], [b, ''])})=${sum([m, 'x'], [n, ''])}$. Find $f(${k * t + b})$`, a: m * t + n, note: 'First find the $x$ that makes the inside equal to the number' };
    }, 45),
    quiz('function-composed', 'f of g', NUMBER, 'number', (d) => {
      const [a, b, m, n, x] = [d.other(-3, 3), d.int(-5, 5), d.other(-3, 3), d.int(-5, 5), d.int(-3, 3)];
      return { q: `$f(x)=${poly([a, 0, b])}$, $g(x)=${sum([m, 'x'], [n, ''])}$. Find $f(g(${x}))$`, a: a * (m * x + n) ** 2 + b, note: 'Work from the inside: first $g$, then $f$' };
    }, 45),
    quiz('function-from-inner', 'Find f(x) from f(x+a)', 'Type f(x).', 'value', (d) => {
      const [a, m, n] = [d.other(-6, 6), d.other(-4, 4), d.int(-9, 9)];
      return { q: `$f(${shift(a)})=${sum([m, 'x'], [n, ''])}$. Find $f(x)$`, a: sum([m, 'x'], [n - m * a, '']), note: 'Set $t=x+a$, so $x=t-a$' };
    }, 45),
    quiz('piecewise-value', 'A function in pieces', NUMBER, 'number', (d) => {
      const [c, a, b, m, n] = [d.int(-3, 3), d.other(-3, 3), d.int(-6, 6), d.other(-3, 3), d.int(-6, 6)];
      const x = c + d.int(-3, 3);
      return { q: `$f(x)=${sum([a, 'x'], [b, ''])}$ for $x<${c}$, and $f(x)=${poly([m, 0, n])}$ for $x\\ge${c}$. Find $f(${x})$`, a: x < c ? a * x + b : m * x * x + n };
    }),
  ]),
  group('domains', 'Domain', [
    quiz('domain-root', 'A root', INTERVAL, 'set', (d) => {
      const [k, x] = [d.int(1, 4), d.int(-8, 8)];
      return { q: `The domain of $\\sqrt{${sum([k, 'x'], [-k * x, ''])}}$`, a: above(x, true), note: 'Below a square root: $\\ge0$' };
    }, 20),
    quiz('domain-root-turned', 'A root with a negative factor', INTERVAL, 'set', (d) => {
      const [k, x] = [d.int(1, 4), d.other(-8, 8)];
      return { q: `The domain of $\\sqrt{${sum([-k, 'x'], [k * x, ''])}}$`, a: below(x, true), note: 'Below a square root: $\\ge0$. A negative factor turns the sign' };
    }, 25),
    quiz('domain-fraction', 'A fraction', INTERVAL, 'set', (d) => {
      const [k, x] = [d.int(1, 4), d.int(-8, 8)];
      return { q: `The domain of $\\frac{${d.int(1, 9)}}{${sum([k, 'x'], [-k * x, ''])}}$`, a: without(x), note: 'The bottom is not zero' };
    }, 20),
    quiz('domain-cancel', 'A fraction that can be simplified', INTERVAL, 'set', (d) => {
      const a = d.other(-7, 7);
      return { q: `The domain of $\\frac{x^2-${a * a}}{${shift(-a)}}$`, a: without(a), note: 'Find the domain before you cancel' };
    }, 20),
    quiz('domain-two-zeros', 'A quadratic below', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      return { q: `The domain of $\\frac{1}{${poly([1, -p - q, p * q])}}$`, a: without(p, q), note: 'The bottom is not zero' };
    }, 45),
    quiz('domain-root-below', 'A root below a fraction', INTERVAL, 'set', (d) => {
      const x = d.int(-9, 9);
      return { q: `The domain of $\\frac{1}{\\sqrt{${shift(-x)}}}$`, a: above(x), note: 'A square root below: $>0$, because it is also not zero' };
    }, 20),
    quiz('domain-root-over', 'A root above a fraction', INTERVAL, 'set', (d) => {
      const x = d.int(-7, 4);
      const hole = x + d.int(1, 5);
      return { q: `The domain of $\\frac{\\sqrt{${shift(-x)}}}{${shift(-hole)}}$`, a: `${interval(x, hole, true, false)}\\cup${above(hole)}`, note: 'Both: the root needs $\\ge0$, and the bottom is not zero' };
    }, 45),
    quiz('domain-root-plus', 'A fraction plus a root', INTERVAL, 'set', (d) => {
      const hole = d.other(-6, 6);
      const x = hole + d.int(1, 4);
      return { q: `The domain of $\\frac{1}{${shift(-hole)}}+\\sqrt{${x || ''}-x}$`, a: `${below(hole)}\\cup${interval(hole, x, false, true)}`, note: 'The domain has only what both parts allow' };
    }, 45),
    quiz('domain-root-quadratic', 'A quadratic below a root', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -6, 6);
      const isUp = d.is();
      return { q: `The domain of $\\sqrt{${isUp ? poly([1, -p - q, p * q]) : poly([-1, p + q, -p * q])}}$`, a: isUp ? `${below(p, true)}\\cup${above(q, true)}` : interval(p, q, true, true), note: 'Solve the quadratic inequality $\\ge0$' };
    }, 60),
    quiz('domain-cube-root', 'A cube root below a fraction', INTERVAL, 'set', (d) => {
      const x = d.int(-9, 9);
      return { q: `The domain of $\\frac{1}{${cube(shift(-x))}}$`, a: without(x), note: 'A cube root takes negative numbers too' };
    }, 20),
    quiz('domain-log', 'A logarithm', INTERVAL, 'set', (d) => {
      const [k, x] = [d.pick([1, 2, 3, -1, -2]), d.other(-8, 8)];
      return { q: `The domain of $\\${d.pick(['ln', 'lg'])}(${sum([k, 'x'], [-k * x, ''])})$`, a: k > 0 ? above(x) : below(x), note: 'In a logarithm: $>0$' };
    }, 20),
    quiz('domain-log-below', 'A logarithm below a fraction', INTERVAL, 'set', (d) => {
      const x = d.int(-8, 8);
      return { q: `The domain of $\\frac{1}{\\lg(${shift(-x)})}$`, a: `${open(x, x + 1)}\\cup${above(x + 1)}`, note: 'The logarithm needs $>0$, and it is zero at 1' };
    }, 30),
    quiz('domain-log-absolute', 'A logarithm of an absolute value below', INTERVAL, 'set', (d) => {
      const x = d.int(-8, 8);
      return { q: `The domain of $\\frac{1}{\\lg|${shift(-x)}|}$`, a: without(x - 1, x, x + 1), note: '$|x-a|$ is neither 0 nor 1' };
    }, 45),
    quiz('domain-root-log', 'A root plus a logarithm', INTERVAL, 'set', (d) => {
      const [a, b] = d.several(2, -7, 7);
      return { q: `The domain of $\\sqrt{${shift(-a)}}+\\lg(${b || ''}-x)$`, a: interval(a, b, true, false), note: 'The root needs $\\ge0$, and the logarithm needs $>0$' };
    }, 30),
  ]),
  group('domain-composite', 'Domain of f(g(x))', [
    quiz('domain-shifted', 'f(x+a)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 8);
      const [a, isIn] = [d.other(-6, 6), d.is()];
      return { q: `The domain of $f(x)$ is $${interval(p, q, isIn, isIn)}$. Find the domain of $f(${shift(a)})$`, a: interval(p - a, q - a, isIn, isIn), note: 'The inside must be in the domain of $f$' };
    }),
    quiz('domain-stretched', 'f(kx)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -9, 9);
      const [k, isIn] = [d.int(2, 5), d.is()];
      return { q: `The domain of $f(x)$ is $${interval(p, q, isIn, isIn)}$. Find the domain of $f(${k}x)$`, a: interval(fr(p, k), fr(q, k), isIn, isIn), note: 'The inside must be in the domain of $f$' };
    }),
    quiz('domain-linear-inside', 'f(kx+b)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 8);
      const [k, b, isIn] = [d.int(2, 4), d.other(-5, 5), d.is()];
      return { q: `The domain of $f(x)$ is $${interval(p, q, isIn, isIn)}$. Find the domain of $f(${sum([k, 'x'], [b, ''])})$`, a: interval(fr(p - b, k), fr(q - b, k), isIn, isIn), note: 'The inside must be in the domain of $f$' };
    }, 45),
    quiz('domain-square-inside', 'f(x^2-c)', INTERVAL, 'set', (d) => {
      const [m, n] = d.several(2, 0, 4);
      const c = d.int(1, 6);
      return { q: `The domain of $f(x)$ is $${open(m * m - c, n * n - c)}$. Find the domain of $f(x^2-${c})$`, a: m ? `${open(-n, -m)}\\cup${open(m, n)}` : `${open(-n, 0)}\\cup${open(0, n)}`, note: 'Solve $p<x^2-c<q$, which has a negative part too' };
    }, 60),
    quiz('domain-back', 'From f(x+a) back to f(x)', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 8);
      const [k, b] = [d.int(1, 3), d.other(-6, 6)];
      return { q: `The domain of $f(${sum([k, 'x'], [b, ''])})$ is $${interval(p, q, true, true)}$. Find the domain of $f(x)$`, a: interval(k * p + b, k * q + b, true, true), note: 'The values of the inside are the domain of $f$' };
    }, 45),
  ]),
  group('ranges', 'Range', [
    quiz('range-square', 'x^2+c', INTERVAL, 'set', (d) => {
      const [k, c] = [d.other(-4, 4), d.int(-9, 9)];
      return { q: `The range of $${poly([k, 0, c])}$`, a: k > 0 ? above(c, true) : below(c, true), note: '$x^2\\ge0$' };
    }, 20),
    quiz('range-absolute', '|x|+c', INTERVAL, 'set', (d) => {
      const [k, c] = [d.sign(), d.int(-9, 9)];
      return { q: `The range of $${k < 0 ? '-' : ''}|${shift(d.int(-5, 5))}|${c ? signed(c) : ''}$`, a: k > 0 ? above(c, true) : below(c, true), note: '$|x|\\ge0$' };
    }, 20),
    quiz('range-vertex', 'A quadratic', INTERVAL, 'set', (d) => {
      const [k, h, c] = [d.pick([1, 1, 2, -1, -2]), d.other(-5, 5), d.int(-9, 9)];
      return { q: `The range of $${poly([k, -2 * k * h, k * h * h + c])}$`, a: k > 0 ? above(c, true) : below(c, true), note: 'The vertex is at $x=-\\frac{b}{2a}$' };
    }, 60),
    quiz('range-quadratic-interval', 'A quadratic on an interval', INTERVAL, 'set', (d) => {
      const [h, c] = [d.int(-3, 3), d.int(-6, 6)];
      const [left, right] = [d.int(0, 4), d.int(1, 4)];
      return { q: `The range of $${poly([1, -2 * h, h * h + c])}$ on $${interval(h - left, h + right, true, true)}$`, a: interval(c, c + Math.max(left, right) ** 2, true, true), note: 'Compare the vertex and both ends' };
    }, 75),
    quiz('range-one-over', 'One over x^2+c', INTERVAL, 'set', (d) => {
      const [k, c, isSquared] = [d.int(1, 6), d.int(1, 9), d.is()];
      return { q: `The range of $\\frac{${k}}{${isSquared ? 'x^2' : '|x|'}+${c}}$`, a: interval(0, fr(k, c), false, true), note: 'The bottom is at least $c$, and the quotient never gets to 0' };
    }),
    quiz('range-exponential', 'a^x+c', INTERVAL, 'set', (d) => {
      const [a, c, k] = [d.pick<number | string>([2, 3, 5, '\\frac{1}{2}']), d.int(-9, 9), d.sign()];
      return { q: `The range of $${k < 0 ? '-' : ''}${base(a)}^x${c ? signed(c) : ''}$`, a: k > 0 ? above(c) : below(c), note: '$a^x>0$, and it never is 0' };
    }, 20),
    quiz('range-root', 'A root plus c', INTERVAL, 'set', (d) => {
      const [c, k] = [d.int(-9, 9), d.sign()];
      return { q: `The range of $${k < 0 ? '-' : ''}\\sqrt{${shift(d.int(-6, 6))}}${c ? signed(c) : ''}$`, a: k > 0 ? above(c, true) : below(c, true), note: '$\\sqrt{x}\\ge0$' };
    }, 20),
  ]),
  group('inverse-functions', 'Inverse functions', [
    quiz('inverse-linear', 'Of a linear function', 'Type y = ...', 'value', (d) => {
      const [k, b] = [d.other(-6, 6, 1), d.other(-9, 9)];
      return { q: `The inverse of $y=${sum([k, 'x'], [b, ''])}$`, a: k === -1 ? `y=-x${signed(b)}` : `y=${k < 0 ? '-' : ''}\\frac{x${signed(-b)}}{${Math.abs(k)}}`, note: 'Solve for $x$, then exchange $x$ and $y$' };
    }),
    quiz('inverse-cubic', 'Of a cubic function', 'Type y = ... You can use cbrt().', 'value', (d) => {
      const b = d.other(-9, 9);
      return { q: `The inverse of $y=x^3${signed(b)}$`, a: `y=${cube(`x${signed(-b)}`)}`, note: 'Solve for $x$, then exchange $x$ and $y$' };
    }),
    quiz('inverse-fraction', 'Of a quotient', 'Type y = ...', 'value', (d) => {
      for (;;) {
        const [a, b, c, e] = [d.int(-4, 4), d.other(-5, 5), d.int(1, 4), d.other(-5, 5)];
        if (a * e - b * c) return { q: `The inverse of $y=\\frac{${sum([a, 'x'], [b, ''])}}{${sum([c, 'x'], [e, ''])}}$`, a: `y=\\frac{${sum([-e, 'x'], [b, ''])}}{${sum([c, 'x'], [-a, ''])}}`, note: '$y=\\frac{ax+b}{cx+d}$ has the inverse $y=\\frac{-dx+b}{cx-a}$' };
      }
    }, 90),
    quiz('inverse-exponential', 'Of an exponential function', 'Type y = ..., as log_2(x).', 'value', (d) => {
      const [a, b] = [d.pick(['e', '2', '3', '5', '10']), d.int(-5, 5)];
      const inner = b ? `x${signed(-b)}` : 'x';
      return { q: `The inverse of $y=${a}^x${b ? signed(b) : ''}$`, a: a === 'e' ? `y=\\ln(${inner})` : `y=\\log_{${a}}(${inner})`, note: '$y=a^x$ and $y=\\log_a x$ are inverse to each other' };
    }),
    quiz('inverse-logarithm', 'Of a logarithm', 'Type y = ...', 'value', (d) => {
      const [a, b] = [d.pick(['e', '2', '3', '10']), d.int(-5, 5)];
      return { q: `The inverse of $y=${a === 'e' ? '\\ln' : `\\log_{${a}}`}(${shift(b)})$`, a: `y=${a}^x${b ? signed(-b) : ''}`, note: '$y=\\log_a x$ and $y=a^x$ are inverse to each other' };
    }),
    quiz('inverse-value', 'A value of the inverse', NUMBER, 'number', (d) => {
      const [k, b, x] = [d.other(-5, 5), d.int(-9, 9), d.int(-6, 6)];
      return { q: `$f(x)=${sum([k, 'x'], [b, ''])}$. Find $f^{-1}(${k * x + b})$`, a: x, note: '$f^{-1}(c)$ is the $x$ with $f(x)=c$' };
    }),
    quiz('inverse-point', 'A point of the inverse', POINT, 'tuple', (d) => {
      const [a, b] = [d.int(-9, 9), d.int(-9, 9)];
      return { q: `The graph of $f$ has the point $(${a},${b})$. Which point is then on the graph of $f^{-1}$?`, a: `(${b},${a})`, note: 'The graphs mirror each other at $y=x$' };
    }, 16),
  ]),
  group('parity', 'Odd and even functions', [
    parity('parity-powers', 'Powers', 'Odd powers are odd and even powers are even. A constant is even', [
      ['x^2', 'even'], ['x^3', 'odd'], ['x', 'odd'], ['x^4', 'even'], ['x^{-1}', 'odd'], ['x^{-2}', 'even'], ['5', 'even'], ['-x', 'odd'], ['3x^5', 'odd'],
    ]),
    parity('parity-sums', 'Sums of powers', 'All terms odd: odd. All terms even: even. Both kinds: neither', [
      ['x^3+x', 'odd'], ['x^2+1', 'even'], ['x^2+x', 'neither'], ['x^3+1', 'neither'], ['x^4-3x^2', 'even'], ['x-\\frac{1}{x}', 'odd'],
      ['(x+1)^2', 'neither'], ['x^5-2x^3', 'odd'], ['2x+1', 'neither'], ['x^2-2x+1', 'neither'],
    ]),
    parity('parity-trig', 'Trigonometric functions', '$\\cos$ is even. $\\sin$ and $\\tan$ are odd', [
      ['\\sin x', 'odd'], ['\\cos x', 'even'], ['\\tan x', 'odd'], ['\\sin 2x', 'odd'], ['\\cos 3x', 'even'], ['\\sin x+1', 'neither'],
      ['\\cos x+1', 'even'], ['\\sin x+\\cos x', 'neither'], ['\\sin^2 x', 'even'], ['\\tan 3x', 'odd'],
    ]),
    parity('parity-products', 'Products', 'Odd times odd is even. Odd times even is odd', [
      ['x\\sin x', 'even'], ['x\\cos x', 'odd'], ['x^2\\sin x', 'odd'], ['x^2\\cos x', 'even'], ['\\sin x\\cos x', 'odd'], ['x|x|', 'odd'], ['x^3\\tan x', 'even'],
    ]),
    parity('parity-exponential', 'Exponentials, logarithms, and absolute values', 'Compare $f(-x)$ with $f(x)$, and look at the domain', [
      ['2^x', 'neither'], ['2^x+2^{-x}', 'even'], ['2^x-2^{-x}', 'odd'], ['\\ln x', 'neither'], ['\\ln|x|', 'even'], ['|x|', 'even'],
      ['|x+1|', 'neither'], ['e^{|x|}', 'even'], ['\\ln(x^2+1)', 'even'], ['\\sqrt{x}', 'neither'],
    ]),
    quiz('odd-value', 'A value of an odd function', NUMBER, 'number', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$f$ is odd and $f(${x})=${y}$. Find $f(${-x})$`, a: -y, note: 'Odd: $f(-x)=-f(x)$' };
    }, 12),
    quiz('even-value', 'A value of an even function', NUMBER, 'number', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$f$ is even and $f(${x})=${y}$. Find $f(${-x})$`, a: y, note: 'Even: $f(-x)=f(x)$' };
    }, 12),
    quiz('odd-plus-constant', 'An odd function plus a number', NUMBER, 'number', (d) => {
      const [a, b, c, x] = [d.pick(['ax^3+bx', 'ax^5+bx^3', 'a\\sin x+bx']), d.other(-9, 9), d.other(-9, 9), d.int(1, 5)];
      return { q: `$f(x)=${a}${signed(c)}$ and $f(${x})=${b}$. Find $f(${-x})$`, a: 2 * c - b, note: 'If $f(x)-c$ is odd, then $f(x)+f(-x)=2c$' };
    }, 45),
    quiz('parity-parameter', 'A parameter that makes it even', 'Type a.', 'number', (d) => {
      const [m, c] = [d.other(-9, 9), d.int(-9, 9)];
      return { q: `$f(x)=x^2+(a${signed(m)})x${c ? signed(c) : ''}$ is even. Find $a$`, a: -m, note: 'An even function has no odd powers' };
    }, 20),
  ]),
  group('monotonicity', 'Increasing and decreasing', [
    quiz('trend-linear', 'Linear functions', TREND, 'word', (d) => {
      const [k, b] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$y=${d.is() ? sum([k, 'x'], [b, '']) : `${b}${signed(k)}x`}$`.replace(/([+-])1x/, '$1x'), a: trend(k > 0), note: 'Up for a positive slope' };
    }, 12),
    quiz('trend-exponential', 'Exponential functions', TREND, 'word', (d) => {
      const [text, isUp] = d.pick<[string, boolean]>([
        ['2^x', true], ['3^x', true], ['\\left(\\frac{1}{2}\\right)^x', false], ['2^{-x}', false], ['0.9^x', false], ['1.1^x', true],
        ['-2^x', false], ['\\left(\\frac{1}{3}\\right)^{-x}', true], ['e^{-x}', false], ['-0.5^x', true], ['\\pi^x', true],
      ]);
      return { q: `$y=${text}$`, a: trend(isUp), note: '$a^x$ goes up for $a>1$, and down for $0<a<1$' };
    }, 12),
    quiz('trend-logarithm', 'Logarithms', TREND, 'word', (d) => {
      const [text, isUp] = d.pick<[string, boolean]>([
        ['\\ln x', true], ['\\lg x', true], ['\\log_2 x', true], ['\\log_{0.5}x', false], ['\\log_{\\frac{1}{3}}x', false], ['-\\ln x', false],
        ['-\\log_{0.2}x', true], ['\\log_{1.5}x', true], ['\\log_{0.9}x', false],
      ]);
      return { q: `$y=${text}$ for $x>0$`, a: trend(isUp), note: '$\\log_a x$ goes up for $a>1$, and down for $0<a<1$' };
    }, 12),
    quiz('trend-power', 'Powers for x > 0', TREND, 'word', (d) => {
      const p = fr(d.other(-5, 5), d.int(1, 3));
      return { q: `$y=x^{${p}}$ for $x>0$`, a: trend(p.n > 0), note: 'For $x>0$, $x^p$ goes up for $p>0$, and down for $p<0$' };
    }, 12),
    quiz('trend-negative-side', 'Powers for x < 0', TREND, 'word', (d) => {
      const [text, isUp] = d.pick<[string, boolean]>([
        ['x^2', false], ['x^3', true], ['\\frac{1}{x}', false], ['x^4', false], ['|x|', false], ['-x^2', true], ['\\frac{1}{x^2}', true], ['-\\frac{1}{x}', true], ['-|x|', true],
      ]);
      return { q: `$y=${text}$ for $x<0$`, a: trend(isUp), note: 'An even function has the other direction on the left side, and an odd one the same' };
    }, 16),
    quiz('increasing-quadratic', 'Where a quadratic goes up or down', INTERVAL, 'set', (d) => {
      const [k, h, isUp, c] = [d.pick([1, 1, 2, -1, -2]), d.int(-6, 6), d.is(), d.int(-9, 9)];
      const isRight = k > 0 === isUp;
      return { q: `Where is $${poly([k, -2 * k * h, c])}$ ${isUp ? 'increasing' : 'decreasing'}? Type the largest interval with its end`, a: isRight ? above(h, true) : below(h, true), note: 'It turns at $x=-\\frac{b}{2a}$' };
    }, 45),
    quiz('increasing-absolute', 'Where |x-a| goes up or down', INTERVAL, 'set', (d) => {
      const [h, isUp] = [d.int(-9, 9), d.is()];
      return { q: `Where is $|${shift(-h)}|$ ${isUp ? 'increasing' : 'decreasing'}? Type the largest interval with its end`, a: isUp ? above(h, true) : below(h, true), note: 'It turns at $x=a$' };
    }, 20),
    quiz('increasing-parameter', 'A parameter in a quadratic', INTERVAL, 'set', (d) => {
      const h = d.int(-6, 6);
      return { q: `$x^2-2ax+1$ is increasing on $${above(h, true)}$. Which values can $a$ have?`, a: below(h, true), note: 'The vertex $x=a$ is not to the right of the start' };
    }, 45),
    quiz('monotone-order', 'Solve f(x) < f(a)', INTERVAL, 'set', (d) => {
      const [m, a, isUp] = [d.other(-6, 6), d.int(-6, 6), d.is()];
      return { q: `$f$ is ${isUp ? 'increasing' : 'decreasing'} on $\\mathbb{R}$. Solve $f(${shift(m)})<f(${a})$`, a: isUp ? below(a - m) : above(a - m), note: 'An increasing function keeps the order, and a decreasing one turns it' };
    }),
  ]),
  group('power-functions', 'Power functions', [
    quiz('power-domain', 'Domain', INTERVAL, 'set', (d) => {
      const [text, domain] = d.pick([
        ['x^{\\frac{1}{2}}', above(0, true)], ['x^{\\frac{3}{2}}', above(0, true)], ['x^{-\\frac{1}{2}}', above(0)], ['x^{\\frac{1}{3}}', '\\mathbb{R}'], ['x^{\\frac{2}{3}}', '\\mathbb{R}'],
        ['x^{-1}', without(0)], ['x^{-2}', without(0)], ['x^{-\\frac{1}{3}}', without(0)], ['x^{3}', '\\mathbb{R}'], ['x^{\\frac{3}{4}}', above(0, true)], ['x^{-\\frac{3}{2}}', above(0)],
      ]);
      return { q: `The domain of $${text}$`, a: domain, note: '$x^{\\frac{m}{n}}=\\sqrt[n]{x^m}$: an even root needs $\\ge0$, and a negative power needs $\\ne0$' };
    }, 20),
    quiz('power-parity', 'Odd or even', PARITY, 'word', (d) => {
      const [n, isNegative] = [d.pick([1, 3, 5, 2, 4]), d.is(0.3)];
      const p = fr((isNegative ? -1 : 1) * d.int(1, 5), n);
      const kind = p.d % 2 === 0 ? 'neither' : p.n % 2 ? 'odd' : 'even';
      return { q: `$y=x^{${p}}$`, a: parityOf(kind), note: '$x^{\\frac{m}{n}}$ in lowest terms: $n$ even is neither, else $m$ says odd or even' };
    }, 20),
    quiz('power-find', 'Find the exponent from a point', 'Type the exponent.', 'number', (d) => {
      const [a, p] = d.pick<[number, [number, number]]>([[2, [3, 1]], [4, [1, 2]], [2, [-2, 1]], [8, [1, 3]], [9, [1, 2]], [3, [-1, 1]], [4, [3, 2]], [8, [2, 3]], [16, [1, 4]], [9, [-1, 2]], [2, [5, 1]]]);
      const value = a ** (p[0] / p[1]);
      const text = value >= 1 ? `${Math.round(value)}` : `\\frac{1}{${Math.round(1 / value)}}`;
      return { q: `$y=x^k$ has the point $\\left(${a},${text}\\right)$. Find $k$`, a: fr(...p), note: 'Write both numbers as powers of the same base' };
    }, 45),
    quiz('power-point', 'The point that all power functions have', POINT, 'tuple', (d) => {
      const [a, b] = [d.int(-6, 6), d.int(-6, 6)];
      return { q: `Which point is on $y=(${shift(-a)})^k${b ? signed(b) : ''}$ for each $k$?`, a: `(${a + 1},${b + 1})`, note: '$y=x^k$ always has the point $(1,1)$' };
    }),
  ]),
  group('same-functions', 'The same function', [
    quiz('same-function-domain', 'Do f and g have the same domain', YES_NO, 'word', (d) => {
      const [f, g, isSame] = d.pick<[string, string, boolean]>([
        ['x', '\\frac{x^2}{x}', false], ['x', '(\\sqrt{x})^2', false], ['x', '\\sqrt[3]{x^3}', true], ['|x|', '\\sqrt{x^2}', true], ['\\ln x^2', '2\\ln x', false],
        ['x+1', '\\frac{x^2-1}{x-1}', false], ['1', 'x^0', false], ['1', '\\sin^2x+\\cos^2x', true], ['x', '\\ln e^x', true], ['x', 'e^{\\ln x}', false],
      ]);
      return { q: `$f(x)=${f}$, $g(x)=${g}$`, a: yes(isSame), note: 'Two functions with other domains are never the same' };
    }, 20),
    quiz('same-function', 'Is it the same function', YES_NO, 'word', (d) => {
      const [f, g, isSame] = d.pick<[string, string, boolean]>([
        ['x', '\\sqrt{x^2}', false], ['|x|', '\\sqrt{x^2}', true], ['x', '\\sqrt[3]{x^3}', true], ['x', '(\\sqrt{x})^2', false], ['x', '(\\sqrt[3]{x})^3', true],
        ['x^2-1', '\\frac{x^4-1}{x^2+1}', true], ['x-1', '\\frac{x^2-1}{x+1}', false], ['x', '\\frac{x^3+x}{x^2+1}', true], ['x', '\\lg 10^x', true], ['x', '10^{\\lg x}', false],
        ['x^2', 't^2', true], ['x', '|x|', false],
      ]);
      const letter = g === 't^2' ? 't' : 'x';
      return { q: `Is $f(x)=${f}$ the same function as $g(${letter})=${g}$?`, a: yes(isSame), note: 'It needs the same domain and the same rule' };
    }, 25),
  ]),
  group('quadratic-functions', 'Quadratic functions', [
    quiz('vertex-x', 'Axis of symmetry', 'Type x.', 'number', (d) => {
      const [a, b, c] = [d.other(-4, 4), d.other(-9, 9), d.int(-9, 9)];
      return { q: `The axis of symmetry of $y=${poly([a, b, c])}$`, a: fr(-b, 2 * a), note: '$x=-\\frac{b}{2a}$' };
    }, 20),
    quiz('vertex-form', 'Vertex from (x-h)^2+k', POINT, 'tuple', (d) => {
      const [a, h, k] = [d.other(-4, 4), d.other(-9, 9), d.other(-9, 9)];
      return { q: `The vertex of $y=${term(a, `(${shift(-h)})^2`)}${signed(k)}$`, a: `(${h},${k})`, note: '$y=a(x-h)^2+k$ has the vertex $(h,k)$' };
    }, 16),
    quiz('vertex', 'Vertex from ax^2+bx+c', POINT, 'tuple', (d) => {
      const [a, h, k] = [d.pick([1, 1, 2, -1, -2]), d.other(-5, 5), d.int(-9, 9)];
      return { q: `The vertex of $y=${poly([a, -2 * a * h, a * h * h + k])}$`, a: `(${h},${k})`, note: '$x=-\\frac{b}{2a}$, then put it in' };
    }, 60),
    quiz('quadratic-extreme', 'Largest or smallest value', VALUE, 'number', (d) => {
      const [a, h, k] = [d.pick([1, 1, 2, -1, -2]), d.other(-5, 5), d.int(-9, 9)];
      return { q: `The ${a > 0 ? 'smallest' : 'largest'} value of $${poly([a, -2 * a * h, a * h * h + k])}$`, a: k, note: '$\\frac{4ac-b^2}{4a}$' };
    }, 60),
    quiz('graph-shift', 'Shift a graph', 'Type y = ...', 'value', (d) => {
      const [across, up] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `Move $y=x^2$ by ${Math.abs(across)} to the ${across > 0 ? 'right' : 'left'} and by ${Math.abs(up)} ${up > 0 ? 'up' : 'down'}`, a: `y=(${shift(-across)})^2${signed(up)}`, note: 'To the right by $h$: write $x-h$' };
    }),
    quiz('graph-distance', 'Distance between the zeros', VALUE, 'value', (d) => {
      for (;;) {
        const [b, c] = [d.int(-7, 7), d.int(-9, 4)];
        const D = b * b - 4 * c;
        if (c && D > 0 && (isSquare(D) || d.is(0.4))) return { q: `The distance between the zeros of $y=${poly([1, b, c])}$`, a: root(D), note: '$|x_1-x_2|=\\frac{\\sqrt{\\Delta}}{|a|}$' };
      }
    }, 60),
  ]),
]);
