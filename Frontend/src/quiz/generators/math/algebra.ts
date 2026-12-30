import { group, NUMBER, quiz, VALUE } from '../quiz';
import { bracketed, fr, gcd, isSquare, poly, root, signed, squareParts, sum, surd, term } from '../tools';

/** A factor such as (x+3), or x for 0. */
export const factor = (value: number, letter = 'x') => (value ? `(${letter}${signed(value)})` : letter);

export const algebra = group('algebra', 'Algebra', [
  group('fractions', 'Fractions', [
    quiz('fraction-add', 'Add fractions', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.int(1, 7), d.int(2, 9)), fr(d.int(1, 7), d.int(2, 9))];
      return { q: `$${a}+${b}$`, a: a.plus(b), note: '$\\frac{a}{b}+\\frac{c}{d}=\\frac{ad+bc}{bd}$' };
    }),
    quiz('fraction-subtract', 'Subtract fractions', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.int(1, 7), d.int(2, 9)), fr(d.int(1, 7), d.int(2, 9))];
      return { q: `$${a}-${b}$`, a: a.minus(b), note: '$\\frac{a}{b}-\\frac{c}{d}=\\frac{ad-bc}{bd}$' };
    }),
    quiz('fraction-multiply', 'Multiply fractions', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.other(-9, 9), d.int(2, 9)), fr(d.int(1, 9), d.int(2, 9))];
      return { q: `$${a}\\cdot${b}$`, a: a.times(b), note: '$\\frac{a}{b}\\cdot\\frac{c}{d}=\\frac{ac}{bd}$' };
    }),
    quiz('fraction-divide', 'Divide fractions', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.other(-9, 9), d.int(2, 9)), fr(d.int(1, 9), d.int(2, 9))];
      return { q: `$${a}\\div${b}$`, a: a.over(b), note: '$\\frac{a}{b}\\div\\frac{c}{d}=\\frac{a}{b}\\cdot\\frac{d}{c}$' };
    }),
  ]),
  group('percent', 'Percentages', [
    quiz('percent-of', 'A percentage of a number', NUMBER, 'number', (d) => {
      const [p, n] = [d.int(1, 19) * 5, d.int(1, 20) * 20];
      return { q: `${p}% of ${n}`, a: (p * n) / 100, note: '$p\\%$ of $n$ is $\\frac{p}{100}\\cdot n$' };
    }),
    quiz('percent-change', 'The value after a change', NUMBER, 'number', (d) => {
      const [p, n, up] = [d.int(1, 10) * 5, d.int(1, 20) * 20, d.is()];
      return {
        q: `${n} ${up ? 'increases' : 'decreases'} by ${p}%. What is the new value?`, a: (n * (100 + (up ? p : -p))) / 100,
        note: 'Multiply by $1\\pm\\frac{p}{100}$',
      };
    }),
    quiz('percent-back', 'The value before a change', NUMBER, 'number', (d) => {
      const [p, n, up] = [d.pick([10, 20, 25, 50]), d.int(1, 15) * 20, d.is()];
      const after = (n * (100 + (up ? p : -p))) / 100;
      return {
        q: `After ${up ? 'an increase' : 'a decrease'} of ${p}%, the value is ${after}. What was it before?`, a: n,
        note: 'Divide by $1\\pm\\frac{p}{100}$',
      };
    }, 45),
  ]),
  group('power-rules', 'Rules of powers', [
    quiz('power-product', 'Product of powers', 'Simplify to one power.', 'value', (d) => {
      const [m, n] = [d.other(-6, 9, 1), d.other(-6, 9, 1)];
      return { q: `$x^{${m}}\\cdot x^{${n}}$`, a: `x^{${m + n}}`, note: '$x^m\\cdot x^n=x^{m+n}$' };
    }),
    quiz('power-quotient', 'Quotient of powers', 'Simplify to one power.', 'value', (d) => {
      const [m, n] = [d.other(-6, 9, 1), d.other(-6, 9, 1)];
      return { q: `$\\frac{x^{${m}}}{x^{${n}}}$`, a: `x^{${m - n}}`, note: '$\\frac{x^m}{x^n}=x^{m-n}$' };
    }),
    quiz('power-of-power', 'Power of a power', 'Simplify to one power.', 'value', (d) => {
      const [m, n] = [d.other(-5, 6, 1), d.other(-4, 5, 1)];
      return { q: `$\\left(x^{${m}}\\right)^{${n}}$`, a: `x^{${m * n}}`, note: '$(x^m)^n=x^{mn}$' };
    }),
    quiz('power-of-product', 'Power of a product', 'Simplify.', 'value', (d) => {
      const [a, m, n] = [d.pick([2, 3, -2, -3, 5]), d.int(2, 5), d.int(2, 3)];
      return { q: `$\\left(${a}x^{${m}}\\right)^{${n}}$`, a: `${a ** n}x^{${m * n}}`, note: '$(ab)^n=a^nb^n$' };
    }),
    quiz('power-negative', 'Negative exponents', NUMBER, 'number', (d) => {
      const [a, n] = [d.int(2, 6), d.int(1, 3)];
      return { q: `$${a}^{-${n}}$`, a: fr(1, a ** n), note: '$a^{-n}=\\frac{1}{a^n}$' };
    }),
    quiz('power-negative-frac', 'Negative exponent of a fraction', NUMBER, 'number', (d) => {
      const [a, n] = [fr(d.int(1, 5), d.int(2, 5)), d.int(1, 3)];
      return { q: `$\\left(${a}\\right)^{-${n}}$`, a: fr(a.d ** n, a.n ** n), note: '$\\left(\\frac{a}{b}\\right)^{-n}=\\left(\\frac{b}{a}\\right)^n$' };
    }),
    quiz('power-root', 'Exponents of the form 1/n', NUMBER, 'number', (d) => {
      const n = d.pick([2, 3, 4]);
      const a = d.int(2, n === 2 ? 12 : n === 3 ? 6 : 3);
      return { q: `$${a ** n}^{\\frac{1}{${n}}}$`, a, note: '$a^{\\frac{1}{n}}=\\sqrt[n]{a}$' };
    }),
    quiz('power-fraction', 'Exponents of the form m/n', NUMBER, 'number', (d) => {
      const [n, m] = d.pick([[2, 3], [2, -3], [3, 2], [3, -2], [3, 4], [4, 3], [2, 5]]);
      const a = d.int(2, n === 2 ? 5 : 3);
      return { q: `$${a ** n}^{${fr(m, n)}}$`, a: m > 0 ? a ** m : fr(1, a ** -m), note: '$a^{\\frac{m}{n}}=\\left(\\sqrt[n]{a}\\right)^m$' };
    }),
  ]),
  group('roots', 'Square roots', [
    quiz('root-simplify', 'Simplify a square root', 'Simplify, as 3sqrt(2).', 'number', (d) => {
      const [k, m] = [d.int(2, 9), d.pick([2, 3, 5, 6, 7, 10])];
      return { q: `$\\sqrt{${k * k * m}}$`, a: surd(k, m), note: '$\\sqrt{a^2b}=a\\sqrt{b}$ for $a\\ge0$' };
    }),
    quiz('root-product', 'Product of roots', VALUE, 'value', (d) => {
      const [m, a, b] = [d.pick([2, 3, 5, 6]), d.int(1, 4), d.int(1, 5)];
      return { q: `$\\sqrt{${m * a}}\\cdot\\sqrt{${m * b}}$`, a: root(m * m * a * b), note: '$\\sqrt{a}\\cdot\\sqrt{b}=\\sqrt{ab}$' };
    }),
    quiz('root-sum', 'Add roots of the same kind', VALUE, 'value', (d) => {
      const [m, a, b, s] = [d.pick([2, 3, 5]), d.int(1, 5), d.int(1, 5), d.sign()];
      return { q: `$\\sqrt{${a * a * m}}${s > 0 ? '+' : '-'}\\sqrt{${b * b * m}}$`, a: surd(a + s * b, m), note: '$a\\sqrt{m}+b\\sqrt{m}=(a+b)\\sqrt{m}$' };
    }),
    quiz('root-rationalize', 'A root below a fraction', 'Write it without a root in the denominator.', 'number', (d) => {
      const [a, m] = [d.int(1, 12), d.pick([2, 3, 5, 6, 7, 10])];
      return { q: `$\\frac{${a}}{\\sqrt{${m}}}$`, a: surd(fr(a, m), m), note: '$\\frac{a}{\\sqrt{b}}=\\frac{a\\sqrt{b}}{b}$' };
    }),
    quiz('root-conjugate', 'A sum with a root below a fraction', 'Write it without a root in the denominator.', 'value', (d) => {
      const [a, m] = d.pick([[2, 3], [1, 2], [2, 5], [3, 7], [3, 10], [3, 5], [1, 3], [1, 5]]);
      const s = d.sign();
      const below = a * a - m;
      return {
        q: `$\\frac{1}{${a}${s > 0 ? '+' : '-'}\\sqrt{${m}}}$`,
        a: below === 1 || below === -1 ? sum([below * a, ''], [-s * below, `\\sqrt{${m}}`]) : `\\frac{${sum([Math.sign(below) * a, ''], [-s * Math.sign(below), `\\sqrt{${m}}`])}}{${Math.abs(below)}}`,
        note: 'Multiply by the conjugate: $(a+\\sqrt{b})(a-\\sqrt{b})=a^2-b$',
      };
    }, 45),
  ]),
  group('expand', 'Expand', [
    quiz('expand-number', 'A number times a bracket', 'Expand.', 'expanded', (d) => {
      const [k, a, b] = [d.other(-6, 6, 1), d.int(1, 5), d.other(-9, 9)];
      return { q: `$${k === -1 ? '-' : k}(${sum([a, 'x'], [b, ''])})$`, a: sum([k * a, 'x'], [k * b, '']), note: '$a(b+c)=ab+ac$' };
    }),
    quiz('expand-monic', 'Two brackets', 'Expand.', 'expanded', (d) => {
      const [a, b] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$${factor(a)}${factor(b)}$`, a: poly([1, a + b, a * b]), note: '$(x+a)(x+b)=x^2+(a+b)x+ab$' };
    }),
    quiz('expand-general', 'Two brackets with factors', 'Expand.', 'expanded', (d) => {
      const [a, b, m, n] = [d.int(2, 4), d.other(-6, 6), d.int(1, 4), d.other(-6, 6)];
      return { q: `$(${sum([a, 'x'], [b, ''])})(${sum([m, 'x'], [n, ''])})$`, a: poly([a * m, a * n + b * m, b * n]), note: '$(a+b)(c+d)=ac+ad+bc+bd$' };
    }, 45),
    quiz('square-sum', 'Square of a sum', 'Expand.', 'expanded', (d) => {
      const [k, a] = [d.int(1, 3), d.int(1, 10)];
      return { q: `$(${sum([k, 'x'], [a, ''])})^2$`, a: poly([k * k, 2 * k * a, a * a]), note: '$(a+b)^2=a^2+2ab+b^2$' };
    }),
    quiz('square-difference', 'Square of a difference', 'Expand.', 'expanded', (d) => {
      const [k, a] = [d.int(1, 3), d.int(1, 10)];
      return { q: `$(${sum([k, 'x'], [-a, ''])})^2$`, a: poly([k * k, -2 * k * a, a * a]), note: '$(a-b)^2=a^2-2ab+b^2$' };
    }),
    quiz('sum-times-difference', 'Sum times difference', 'Expand.', 'expanded', (d) => {
      const [k, a] = [d.int(1, 5), d.int(1, 12)];
      return { q: `$(${sum([k, 'x'], [a, ''])})(${sum([k, 'x'], [-a, ''])})$`, a: poly([k * k, 0, -a * a]), note: '$(a+b)(a-b)=a^2-b^2$' };
    }),
    quiz('cube-of-sum', 'Cube of a sum', 'Expand.', 'expanded', (d) => {
      const a = d.other(-4, 4);
      return { q: `$${factor(a)}^3$`, a: poly([1, 3 * a, 3 * a * a, a ** 3]), note: '$(a+b)^3=a^3+3a^2b+3ab^2+b^3$' };
    }, 45),
  ]),
  group('factoring', 'Factor', [
    quiz('factor-common', 'Common factor', 'Factor.', 'factored', (d) => {
      const [k, b] = [d.int(1, 6), d.other(-9, 9)];
      return { q: `$${poly([k, k * b, 0])}$`, a: `${k === 1 ? '' : k}x(x${signed(b)})`, note: '$ab+ac=a(b+c)$' };
    }),
    quiz('factor-monic', 'Quadratic with first factor 1', 'Factor.', 'factored', (d) => {
      const a = d.other(-9, 9);
      const b = d.other(-9, 9, -a, a);
      return { q: `$${poly([1, a + b, a * b])}$`, a: `${factor(a)}${factor(b)}`, note: 'Find two numbers with the product $c$ and the sum $b$' };
    }, 45),
    quiz('factor-general', 'Quadratic with another first factor', 'Factor.', 'factored', (d) => {
      for (;;) {
        const [k, b, c] = [d.int(2, 5), d.other(-7, 7), d.other(-7, 7)];
        if (gcd(k, b) === 1) return { q: `$${poly([k, k * c + b, b * c])}$`, a: `(${sum([k, 'x'], [b, ''])})${factor(c)}`, note: '$(kx+b)(x+c)=kx^2+(kc+b)x+bc$' };
      }
    }, 60),
    quiz('factor-squares', 'Difference of squares', 'Factor.', 'factored', (d) => {
      const [k, a] = [d.int(1, 5), d.int(1, 12)];
      const divisor = gcd(k, a);
      const [m, b] = [k / divisor, a / divisor];
      return { q: `$${poly([m * m, 0, -b * b])}$`, a: `(${sum([m, 'x'], [b, ''])})(${sum([m, 'x'], [-b, ''])})`, note: '$a^2-b^2=(a+b)(a-b)$' };
    }),
    quiz('factor-perfect', 'Perfect square', 'Factor.', 'factored', (d) => {
      const a = d.other(-12, 12);
      return { q: `$${poly([1, 2 * a, a * a])}$`, a: `${factor(a)}^2`, note: '$a^2\\pm2ab+b^2=(a\\pm b)^2$' };
    }),
    quiz('factor-cubes', 'Sum and difference of cubes', 'Factor.', 'factored', (d) => {
      const a = d.other(-5, 5);
      return { q: `$x^3${signed(a ** 3)}$`, a: `${factor(a)}(${poly([1, -a, a * a])})`, note: '$a^3\\pm b^3=(a\\pm b)(a^2\\mp ab+b^2)$' };
    }, 45),
  ]),
  group('linear-equations', 'Linear equations', [
    quiz('linear-add', 'Move a number', 'Type x.', 'number', (d) => {
      const [x, b] = [d.int(-20, 20), d.other(-20, 20)];
      return { q: `$x${signed(b)}=${x + b}$`, a: x };
    }, 16),
    quiz('linear-divide', 'Divide by the factor', 'Type x.', 'number', (d) => {
      const [x, k] = [fr(d.other(-9, 9), d.pick([1, 1, 2, 3])), d.other(-9, 9, 1, -1)];
      const right = x.times(k);
      return { q: `$${k}x=${right}$`, a: x };
    }, 20),
    quiz('linear-two-steps', 'Two steps', 'Type x.', 'number', (d) => {
      const [x, k, b] = [d.int(-9, 9), d.other(-9, 9, 1), d.other(-15, 15)];
      return { q: `$${sum([k, 'x'], [b, ''])}=${k * x + b}$`, a: x };
    }),
    quiz('linear-both-sides', 'x on both sides', 'Type x.', 'number', (d) => {
      const [x, k, b] = [d.int(-9, 9), d.other(-9, 9), d.other(-15, 15)];
      const m = d.other(-9, 9, k);
      return { q: `$${sum([k, 'x'], [b, ''])}=${sum([m, 'x'], [(k - m) * x + b, ''])}$`, a: x };
    }, 45),
    quiz('linear-system', 'Two equations', 'Type x, y.', 'tuple', (d) => {
      const [x, y, a, b] = [d.int(-6, 6), d.int(-6, 6), d.int(1, 4), d.other(-4, 4)];
      for (;;) {
        const [m, n] = [d.int(1, 4), d.other(-4, 4)];
        if (a * n - b * m) return { q: `$${sum([a, 'x'], [b, 'y'])}=${a * x + b * y}$ and $${sum([m, 'x'], [n, 'y'])}=${m * x + n * y}$`, a: `(${x},${y})` };
      }
    }, 90),
  ]),
  group('quadratic-equations', 'Quadratic equations', [
    quiz('quadratic-square', 'x squared equals a number', 'Type all solutions.', 'list', (d) => {
      const n = d.is() ? d.int(1, 12) ** 2 : d.pick([2, 3, 5, 6, 7, 8, 12, 18, 20]);
      return { q: `$x^2=${n}$`, a: `\\pm${root(n)}`, note: '$x^2=a$ gives $x=\\pm\\sqrt{a}$ for $a>0$' };
    }, 20),
    quiz('quadratic-no-constant', 'Without a constant', 'Type all solutions.', 'list', (d) => {
      const [k, r] = [d.int(1, 5), fr(d.other(-9, 9), d.pick([1, 1, 2]))];
      const a = k * r.d;
      return { q: `$${poly([a, -k * r.n, 0])}=0$`, a: `0,\\,${r}`, note: 'Take $x$ out: $x(ax+b)=0$. Do not divide by $x$, or $x=0$ is lost' };
    }),
    quiz('quadratic-factor', 'Solve by factoring', 'Type all solutions.', 'list', (d) => {
      const a = d.other(-9, 9);
      const b = d.other(-9, 9, a);
      return { q: `$${poly([1, -a - b, a * b])}=0$`, a: `${Math.min(a, b)},\\,${Math.max(a, b)}`, note: '$(x-p)(x-q)=0$ gives $x=p$ or $x=q$' };
    }, 45),
    quiz('quadratic-formula', 'The quadratic formula', 'Type all solutions. You can use ±.', 'list', (d) => {
      for (;;) {
        const [a, b, c] = [d.pick([1, 1, 2, 3]), d.other(-8, 8), d.other(-6, 6)];
        const D = b * b - 4 * a * c;
        if (D <= 0 || isSquare(D)) continue;
        const [k, m] = squareParts(D);
        const common = gcd(gcd(b, k), 2 * a);
        const [top, factorOfRoot, below] = [-b / common, k / common, (2 * a) / common];
        const text = `${top}\\pm${term(factorOfRoot, `\\sqrt{${m}}`)}`;
        return { q: `$${poly([a, b, c])}=0$`, a: below === 1 ? text : `\\frac{${text}}{${below}}`, note: '$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$' };
      }
    }, 90),
    quiz('discriminant', 'The discriminant', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.other(-4, 5), d.int(-9, 9), d.other(-6, 6)];
      return { q: `The discriminant of $${poly([a, b, c])}$`, a: b * b - 4 * a * c, note: '$\\Delta=b^2-4ac$' };
    }),
    quiz('solution-count', 'The number of real solutions', 'Type 0, 1, or 2.', 'number', (d) => {
      const a = d.pick([1, 1, 2]);
      const same = d.is(0.3);
      const r = d.other(-5, 5);
      const [b, c] = same ? [-2 * a * r, a * r * r] : [d.int(-7, 7), d.other(-6, 9)];
      return { q: `$${poly([a, b, c])}=0$`, a: Math.sign(b * b - 4 * a * c) + 1, note: '$\\Delta>0$: two, $\\Delta=0$: one, $\\Delta<0$: none' };
    }),
    quiz('vieta-sum', 'Sum of the roots', NUMBER, 'number', (d) => {
      const [a, p, c] = [d.int(1, 5), d.other(5, 12) * d.sign(), -d.int(1, 9)];
      return { q: `The sum of the roots of $${poly([a, p, c])}=0$`, a: fr(-p, a), note: '$x_1+x_2=-\\frac{b}{a}$' };
    }, 20),
    quiz('vieta-product', 'Product of the roots', NUMBER, 'number', (d) => {
      const [a, p, c] = [d.int(1, 5), d.other(-12, 12), -d.int(1, 9)];
      return { q: `The product of the roots of $${poly([a, p, c])}=0$`, a: fr(c, a), note: '$x_1x_2=\\frac{c}{a}$' };
    }, 20),
    quiz('vieta-squares', 'Sum of the squares of the roots', NUMBER, 'number', (d) => {
      const [p, c] = [d.other(-7, 7), -d.int(1, 9)];
      return { q: `$x_1$ and $x_2$ are the roots of $${poly([1, p, c])}=0$. Find $x_1^2+x_2^2$`, a: p * p - 2 * c, note: '$x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2$' };
    }, 45),
    quiz('complete-square', 'Complete the square', 'Write it as (x+a)^2+b.', 'value', (d) => {
      const [a, b] = [d.other(-7, 7), d.other(-15, 15)];
      return { q: `$${poly([1, 2 * a, a * a + b])}$`, a: `${factor(a)}^2${signed(b)}`, note: '$x^2+bx=\\left(x+\\frac{b}{2}\\right)^2-\\frac{b^2}{4}$' };
    }, 45),
  ]),
  group('algebraic-fractions', 'Fractions with x', [
    quiz('cancel-factor', 'Cancel a common factor', 'Simplify.', 'value', (d) => {
      const a = d.other(-7, 7);
      const b = d.other(-7, 7, a);
      return { q: `$\\frac{${poly([1, a + b, a * b])}}{x${signed(a)}}$`, a: `x${signed(b)}`, note: 'Factor first, then cancel' };
    }, 45),
    quiz('cancel-squares', 'Cancel a difference of squares', 'Simplify.', 'value', (d) => {
      const a = d.other(-9, 9);
      return { q: `$\\frac{x^2-${a * a}}{x${signed(a)}}$`, a: `x${signed(-a)}`, note: '$a^2-b^2=(a+b)(a-b)$' };
    }),
    quiz('zero-of-fraction', 'When a fraction is zero', 'Type x.', 'number', (d) => {
      const a = d.other(-9, 9);
      return { q: `$\\frac{x^2-${a * a}}{x${signed(a)}}=0$`, a, note: 'The top is zero and the bottom is not zero' };
    }),
  ]),
  group('order-of-operations', 'Order of operations', [
    quiz('minus-square', 'A minus sign and a square', NUMBER, 'number', (d) => {
      const [a, inside] = [d.int(2, 12), d.is()];
      return { q: inside ? `$(-${a})^2$` : `$-${a}^2$`, a: inside ? a * a : -a * a, note: '$-a^2=-(a^2)$, and $(-a)^2=a^2$' };
    }, 12),
    quiz('mixed-operations', 'Mixed operations', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.int(-9, 9), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${a}-${bracketed(b)}\\cdot${bracketed(c)}$`, a: a - b * c, note: 'A product comes before a sum' };
    }, 20),
  ]),
]);
