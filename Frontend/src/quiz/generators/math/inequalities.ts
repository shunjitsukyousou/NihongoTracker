import { group, INTERVAL, quiz, yes } from '../quiz';
import { above, below, fr, interval, poly, signed, sum, type Dice, type Fraction } from '../tools';
import { factor } from './algebra';

const SIGNS = [['>', false, true], ['<', false, false], ['\\ge', true, true], ['\\le', true, false]] as const;
const sign = (d: Dice) => {
  const [text, isIn, isAbove] = d.pick(SIGNS);
  return { text, isIn, isAbove };
};

/** What is outside or between two roots. */
const between = (p: number | Fraction, q: number | Fraction, isIn: boolean) => interval(p, q, isIn, isIn);
const outside = (p: number | Fraction, q: number | Fraction, isIn: boolean) => `${below(p, isIn)}\\cup${above(q, isIn)}`;

const QUADRATIC = 'With a positive first factor: $>0$ is outside the roots, and $<0$ is between them';

/** A question about a statement that holds always or not. */
const law = (name: string, title: string, note: string, rows: [string, string, boolean][]) =>
  quiz(name, title, 'Is it always true? Type yes or no.', 'word', (d) => {
    const [given, text, isTrue] = d.pick(rows);
    return { q: `If $${given}$, then $${text}$`, a: yes(isTrue), note };
  }, 20);

export const inequalities = group('inequalities', 'Inequalities', [
  group('linear-inequalities', 'Linear inequalities', [
    quiz('linear-inequality', 'With a positive factor', INTERVAL, 'set', (d) => {
      const [k, x, b, s] = [d.int(1, 6), d.int(-8, 8), d.other(-9, 9), sign(d)];
      return { q: `$${sum([k, 'x'], [b, ''])}${s.text} ${k * x + b}$`, a: s.isAbove ? above(x, s.isIn) : below(x, s.isIn) };
    }),
    quiz('linear-inequality-flip', 'With a negative factor', INTERVAL, 'set', (d) => {
      const [k, x, b, s] = [-d.int(1, 6), d.int(-8, 8), d.other(-9, 9), sign(d)];
      return { q: `$${sum([k, 'x'], [b, ''])}${s.text} ${k * x + b}$`, a: s.isAbove ? below(x, s.isIn) : above(x, s.isIn), note: 'A division by a negative number turns the sign' };
    }),
    quiz('double-inequality', 'Two inequalities at once', INTERVAL, 'set', (d) => {
      const [k, b] = [d.int(1, 4), d.other(-7, 7)];
      const [p, q] = d.several(2, -7, 7);
      const [pIn, qIn] = [d.is(), d.is()];
      return { q: `$${k * p + b}${pIn ? '\\le' : '<'} ${sum([k, 'x'], [b, ''])}${qIn ? '\\le' : '<'} ${k * q + b}$`, a: interval(p, q, pIn, qIn), note: 'Do the same to all three parts' };
    }, 45),
  ]),
  group('quadratic-inequalities', 'Quadratic inequalities', [
    quiz('quadratic-less', 'Product below zero', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -8, 8);
      const isIn = d.is();
      return { q: `$${factor(-p)}${factor(-q)}${isIn ? '\\le' : '<'} 0$`, a: between(p, q, isIn), note: '$(x-p)(x-q)<0$ with $p<q$ gives $p<x<q$' };
    }, 20),
    quiz('quadratic-greater', 'Product above zero', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -8, 8);
      const isIn = d.is();
      return { q: `$${factor(-p)}${factor(-q)}${isIn ? '\\ge' : '>'} 0$`, a: outside(p, q, isIn), note: '$(x-p)(x-q)>0$ with $p<q$ gives $x<p$ or $x>q$' };
    }, 20),
    quiz('quadratic-ineq-factor', 'Factor first', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -8, 8);
      const s = sign(d);
      return { q: `$${poly([1, -p - q, p * q])}${s.text} 0$`, a: s.isAbove ? outside(p, q, s.isIn) : between(p, q, s.isIn), note: QUADRATIC };
    }, 45),
    quiz('quadratic-ineq-lead', 'With another first factor', INTERVAL, 'set', (d) => {
      for (;;) {
        const [k, m, q] = [d.int(2, 3), d.other(-9, 9), d.other(-5, 5)];
        const p = fr(m, k);
        if (p.d === 1) continue;
        const s = sign(d);
        const [low, high] = p.value < q ? [p, q] : [q, p];
        return { q: `$${poly([k, -k * q - m, m * q])}${s.text} 0$`, a: s.isAbove ? outside(low, high, s.isIn) : between(low, high, s.isIn), note: QUADRATIC };
      }
    }, 75),
    quiz('quadratic-ineq-negative', 'With a negative first factor', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -6, 6);
      const [k, s] = [d.int(1, 3), sign(d)];
      return { q: `$${k === 1 ? '-' : -k}${factor(-p)}${factor(-q)}${s.text} 0$`, a: s.isAbove ? between(p, q, s.isIn) : outside(p, q, s.isIn), note: 'Multiply by $-1$ first, and turn the sign' };
    }),
    quiz('quadratic-ineq-common', 'Without a constant', INTERVAL, 'set', (d) => {
      const [k, r, s] = [d.int(1, 4), d.other(-8, 8), sign(d)];
      const [low, high] = [Math.min(0, r), Math.max(0, r)];
      return { q: `$${poly([k, -k * r, 0])}${s.text} 0$`, a: s.isAbove ? outside(low, high, s.isIn) : between(low, high, s.isIn), note: 'Take $x$ out: one root is 0' };
    }),
    quiz('square-inequality', 'x squared and a number', INTERVAL, 'set', (d) => {
      const [n, s] = [d.int(1, 10), sign(d)];
      return { q: `$x^2${s.text} ${n * n}$`, a: s.isAbove ? outside(-n, n, s.isIn) : between(-n, n, s.isIn), note: '$x^2<a^2$ gives $-a<x<a$, and $x^2>a^2$ gives $x<-a$ or $x>a$' };
    }, 20),
    quiz('quadratic-ineq-no-root', 'Without real roots', 'Type R or none.', 'set', (d) => {
      const [a, b, s] = [d.int(-4, 4), d.int(1, 6), sign(d)];
      return { q: `$${poly([1, 2 * a, a * a + b])}${s.text} 0$`, a: s.isAbove ? '\\mathbb{R}' : '\\varnothing', note: 'If $\\Delta<0$ and $a>0$, the quadratic is always positive' };
    }),
  ]),
  group('rational-inequalities', 'Inequalities with fractions', [
    quiz('fraction-sign', 'Quotient and zero, strict', INTERVAL, 'set', (d) => {
      const p = d.int(-7, 7);
      const q = d.other(-7, 7, p);
      const isAbove = d.is();
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      return { q: `$\\frac{x${p ? signed(-p) : ''}}{x${signed(-q)}}${isAbove ? '>' : '<'} 0$`, a: isAbove ? outside(low, high, false) : between(low, high, false), note: 'A quotient has the sign of the product' };
    }),
    quiz('fraction-sign-equal', 'Quotient and zero, with equal', INTERVAL, 'set', (d) => {
      const p = d.int(-7, 7);
      const q = d.other(-7, 7, p);
      const isAbove = d.is();
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      return {
        q: `$\\frac{x${p ? signed(-p) : ''}}{x${signed(-q)}}${isAbove ? '\\ge' : '\\le'} 0$`,
        a: isAbove ? `${below(low, low === p)}\\cup${above(high, high === p)}` : interval(low, high, low === p, high === p),
        note: 'The zero of the bottom is never in the solution',
      };
    }),
    quiz('fraction-sign-turned', 'With -x below', INTERVAL, 'set', (d) => {
      const [p, q, isAbove] = [d.other(-7, 7), d.other(-7, 7), d.is()];
      if (p === q) return { q: `$\\frac{x${signed(-p)}}{${p}-x}<0$`, a: `${below(p)}\\cup${above(p)}`, note: 'The quotient is $-1$ where it exists' };
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      return { q: `$\\frac{x${signed(-p)}}{${q}-x}${isAbove ? '>' : '<'} 0$`, a: isAbove ? between(low, high, false) : outside(low, high, false), note: 'Turn $q-x$ into $-(x-q)$, and turn the sign' };
    }),
    quiz('fraction-constant', 'A number above', INTERVAL, 'set', (d) => {
      const [c, q, isAbove] = [d.other(-5, 5), d.other(-8, 8), d.is()];
      return { q: `$\\frac{${c}}{x${signed(-q)}}${isAbove ? '>' : '<'} 0$`, a: c > 0 === isAbove ? above(q) : below(q), note: 'Only the sign of the bottom can change' };
    }, 20),
    quiz('fraction-and-one', 'Quotient and a number', INTERVAL, 'set', (d) => {
      const [q, k, isAbove, isIn] = [d.other(-6, 6), d.int(1, 3), d.is(), d.is()];
      const p = d.other(-8, 8, q);
      // (kx + x - p - kq) / (x - q) compared with k is (x - p) / (x - q) compared with 0.
      const top = sum([k + 1, 'x'], [-p - k * q, '']);
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      const has = (value: number) => isIn && value === p;
      return {
        q: `$\\frac{${top}}{x${signed(-q)}}${isAbove ? (isIn ? '\\ge' : '>') : isIn ? '\\le' : '<'} ${k}$`,
        a: isAbove ? `${below(low, has(low))}\\cup${above(high, has(high))}` : interval(low, high, has(low), has(high)),
        note: 'Bring all to one side. Do not multiply by a bottom with an unknown sign',
      };
    }, 90),
  ]),
  group('absolute-inequalities', 'Absolute value', [
    quiz('absolute-equation', 'Equation', 'Type all solutions.', 'list', (d) => {
      const [a, b] = [d.other(-9, 9), d.int(1, 9)];
      return { q: `$|x${signed(-a)}|=${b}$`, a: `${a - b},\\,${a + b}`, note: '$|x-a|=b$ gives $x=a\\pm b$' };
    }),
    quiz('absolute-less', 'Smaller than a number', INTERVAL, 'set', (d) => {
      const [a, b, isIn] = [d.other(-9, 9), d.int(1, 9), d.is()];
      return { q: `$|x${signed(-a)}|${isIn ? '\\le' : '<'} ${b}$`, a: between(a - b, a + b, isIn), note: '$|x-a|<b$ gives $a-b<x<a+b$' };
    }),
    quiz('absolute-greater', 'Larger than a number', INTERVAL, 'set', (d) => {
      const [a, b, isIn] = [d.other(-9, 9), d.int(1, 9), d.is()];
      return { q: `$|x${signed(-a)}|${isIn ? '\\ge' : '>'} ${b}$`, a: outside(a - b, a + b, isIn), note: '$|x-a|>b$ gives $x<a-b$ or $x>a+b$' };
    }),
  ]),
  group('inequality-laws', 'Laws of inequalities', [
    law('inequality-add', 'Add or subtract', 'Adding the same number keeps the sign. Inequalities of the same direction can be added, not subtracted', [
      ['a>b', 'a+c>b+c', true], ['a>b', 'a-c>b-c', true], ['a>b', 'c-a>c-b', false], ['a>b', '-a>-b', false],
      ['a>b,\\ c>d', 'a+c>b+d', true], ['a>b,\\ c>d', 'a-c>b-d', false], ['a<b', '-a>-b', true], ['a>b,\\ c>d', 'a-d>b-c', true],
    ]),
    law('inequality-multiply', 'Multiply', 'A positive factor keeps the sign, a negative one turns it, and zero gives equal sides', [
      ['a>b,\\ c>0', 'ac>bc', true], ['a>b,\\ c<0', 'ac>bc', false], ['a>b,\\ c<0', 'ac<bc', true], ['a>b', 'ac>bc', false],
      ['a>b', 'ac^2>bc^2', false], ['a>b', 'ac^2\\ge bc^2', true], ['ac^2>bc^2', 'a>b', true], ['a>b>0,\\ c>d>0', 'ac>bd', true], ['a>b,\\ c>d', 'ac>bd', false],
    ]),
    law('inequality-square', 'Square and root', 'Squares keep the order only for numbers that are not negative. Cubes always keep it', [
      ['a>b', 'a^2>b^2', false], ['a>b>0', 'a^2>b^2', true], ['a<b<0', 'a^2>b^2', true], ['a>b', 'a^3>b^3', true],
      ['a>b>0', '\\sqrt{a}>\\sqrt{b}', true], ['a>|b|', 'a^2>b^2', true], ['a^2>b^2', 'a>b', false], ['a<b<0', '|a|<|b|', false],
    ]),
    law('inequality-reciprocal', 'Reciprocal', 'For two numbers with the same sign, the reciprocal turns the order', [
      ['a>b', '\\frac{1}{a}<\\frac{1}{b}', false], ['a>b>0', '\\frac{1}{a}<\\frac{1}{b}', true], ['a<b<0', '\\frac{1}{a}>\\frac{1}{b}', true],
      ['a>0>b', '\\frac{1}{a}>\\frac{1}{b}', true], ['a<b<0', '\\frac{1}{a}<\\frac{1}{b}', false], ['a>b>0', '\\frac{b}{a}<1', true],
    ]),
    law('inequality-power', 'Powers and logarithms', 'A base above 1 keeps the order, and a base between 0 and 1 turns it', [
      ['a>b', '2^a>2^b', true], ['a>b', '\\left(\\frac{1}{2}\\right)^a<\\left(\\frac{1}{2}\\right)^b', true], ['a>b', '\\left(\\frac{1}{3}\\right)^a>\\left(\\frac{1}{3}\\right)^b', false],
      ['a>b>0', '\\ln a>\\ln b', true], ['a>b', '\\ln a>\\ln b', false], ['a>b>0', '\\log_{0.5}a>\\log_{0.5}b', false],
    ]),
    quiz('mean-inequality-min', 'Smallest value of x + a/x', 'Type the value.', 'value', (d) => {
      const [k, a] = [d.int(1, 4), d.int(1, 5)];
      return { q: `The smallest value of $${k === 1 ? '' : k}x+\\frac{${k * a * a}}{x}$ for $x>0$`, a: 2 * k * a, note: '$a+b\\ge2\\sqrt{ab}$ for positive numbers, with equality for $a=b$' };
    }, 45),
    quiz('mean-inequality-max', 'Largest product with a fixed sum', 'Type the value.', 'value', (d) => {
      const s = d.int(2, 20);
      return { q: `$x>0$, $y>0$, and $x+y=${s}$. The largest value of $xy$`, a: fr(s * s, 4), note: '$xy\\le\\left(\\frac{x+y}{2}\\right)^2$' };
    }),
  ]),
]);
