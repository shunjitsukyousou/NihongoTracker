import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, isSquare, piTimes, poly, root, signed, sum, surd, type Dice, type Real } from '../tools';

const COMPLEX = 'Type it as a+bi.';
type Pair = [number, number];
export const complexText = (re: Real, im: Real) => sum([re, ''], [im, 'i']);
const z = ([re, im]: Pair) => complexText(re, im);
const times = ([a, b]: Pair, [c, e]: Pair): Pair => [a * c - b * e, a * e + b * c];
const any = (d: Dice, size = 6): Pair => [d.other(-size, size), d.other(-size, size)];
const power = (base: Pair, n: number) => Array.from({ length: n }).reduce<Pair>((result) => times(result, base), [1, 0]);
const quotient = (top: Pair, below: Pair) => {
  const square = below[0] ** 2 + below[1] ** 2;
  const [re, im] = times(top, [below[0], -below[1]]);
  return complexText(fr(re, square), fr(im, square));
};
/** |z - a - bi| for a point. */
const awayFrom = (re: number, im: number) => `|z${re ? signed(-re) : ''}${im ? signed(-im) : ''}i|`.replace(/([+-])1i/, '$1i');

/** The root of a number plus a whole number. */
const rootPlus = (square: number, more: number) => (isSquare(square) ? Math.sqrt(square) + more : `${root(square)}${signed(more)}`);

export const complex = group('complex-numbers', 'Complex numbers', [
  group('complex-arithmetic', 'Arithmetic', [
    quiz('complex-add', 'Sum and difference', COMPLEX, 'value', (d) => {
      const [a, b, isMinus] = [any(d, 9), any(d, 9), d.is()];
      return { q: `$(${z(a)})${isMinus ? '-' : '+'}(${z(b)})$`, a: z(isMinus ? [a[0] - b[0], a[1] - b[1]] : [a[0] + b[0], a[1] + b[1]]), note: 'Real parts and imaginary parts apart' };
    }, 16),
    quiz('complex-times-i', 'Times i', COMPLEX, 'value', (d) => {
      const [a, isMinus] = [any(d, 9), d.is()];
      return { q: `$${isMinus ? '-' : ''}i(${z(a)})$`, a: z(times(a, [0, isMinus ? -1 : 1])), note: '$i(a+bi)=-b+ai$' };
    }, 16),
    quiz('complex-multiply', 'Product', COMPLEX, 'value', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `$(${z(a)})(${z(b)})$`, a: z(times(a, b)), note: '$(a+bi)(c+di)=(ac-bd)+(ad+bc)i$' };
    }, 45),
    quiz('complex-square', 'Square', COMPLEX, 'value', (d) => {
      const a = any(d, 7);
      return { q: `$(${z(a)})^2$`, a: z(times(a, a)), note: '$(a+bi)^2=a^2-b^2+2abi$' };
    }),
    quiz('complex-real-part', 'Real part of a product', NUMBER, 'number', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `The real part of $(${z(a)})(${z(b)})$`, a: times(a, b)[0], note: '$ac-bd$' };
    }, 20),
    quiz('complex-imaginary-part', 'Imaginary part of a product', NUMBER, 'number', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `The imaginary part of $(${z(a)})(${z(b)})$`, a: times(a, b)[1], note: '$ad+bc$, without the $i$' };
    }, 20),
  ]),
  group('complex-conjugates', 'Conjugate and modulus', [
    quiz('complex-conjugate', 'Conjugate', COMPLEX, 'value', (d) => {
      const a = any(d, 9);
      return { q: `The conjugate of $${d.is() ? z(a) : `${sum([a[1], 'i'], [a[0], ''])}`}$`, a: complexText(a[0], -a[1]), note: 'Only the imaginary part changes its sign' };
    }, 12),
    quiz('complex-with-conjugate', 'A number times its conjugate', NUMBER, 'number', (d) => {
      const a = any(d, 9);
      return { q: `$(${z(a)})(${complexText(a[0], -a[1])})$`, a: a[0] ** 2 + a[1] ** 2, note: '$z\\bar{z}=|z|^2=a^2+b^2$' };
    }, 16),
    quiz('complex-modulus', 'Modulus', VALUE, 'value', (d) => {
      const a = any(d, 9);
      return { q: `$|${z(a)}|$`, a: root(a[0] ** 2 + a[1] ** 2), note: '$|a+bi|=\\sqrt{a^2+b^2}$' };
    }, 20),
    quiz('complex-modulus-product', 'Modulus of a product or quotient', VALUE, 'value', (d) => {
      const [a, b, isQuotient] = [any(d, 5), any(d, 5), d.is()];
      const [m, n] = [a[0] ** 2 + a[1] ** 2, b[0] ** 2 + b[1] ** 2];
      return { q: isQuotient ? `$\\left|\\frac{${z(a)}}{${z(b)}}\\right|$` : `$|(${z(a)})(${z(b)})|$`, a: isQuotient ? surd(fr(1, n), m * n) : root(m * n), note: '$|zw|=|z||w|$ and $\\left|\\frac{z}{w}\\right|=\\frac{|z|}{|w|}$' };
    }, 45),
  ]),
  group('complex-division', 'Division', [
    quiz('complex-divide-i', 'Divide by i', COMPLEX, 'value', (d) => {
      const a = any(d, 9);
      return { q: `$\\frac{${z(a)}}{i}$`, a: z(times(a, [0, -1])), note: '$\\frac{1}{i}=-i$' };
    }, 20),
    quiz('complex-reciprocal', 'One over a number', COMPLEX, 'value', (d) => {
      const a = any(d, 5);
      return { q: `$\\frac{1}{${z(a)}}$`, a: quotient([1, 0], a), note: '$\\frac{1}{z}=\\frac{\\bar{z}}{|z|^2}$' };
    }),
    quiz('complex-divide', 'Quotient', COMPLEX, 'value', (d) => {
      const [a, b] = [any(d, 5), any(d, 3)];
      return { q: `$\\frac{${z(a)}}{${z(b)}}$`, a: quotient(a, b), note: 'Multiply above and below by the conjugate of the bottom' };
    }, 60),
    quiz('complex-one-plus-i', 'The quotients of 1+i and 1-i', COMPLEX, 'value', (d) => {
      const [text, result] = d.pick([['\\frac{1+i}{1-i}', 'i'], ['\\frac{1-i}{1+i}', '-i'], ['\\frac{2}{1+i}', '1-i'], ['\\frac{2}{1-i}', '1+i'], ['\\frac{2i}{1+i}', '1+i'], ['\\frac{2i}{1-i}', '-1+i'], ['\\frac{1}{i}', '-i']]);
      return { q: `$${text}$`, a: result, note: '$\\frac{1+i}{1-i}=i$ and $(1+i)(1-i)=2$' };
    }, 16),
  ]),
  group('complex-powers', 'Powers', [
    quiz('power-of-i', 'Powers of i', 'Type 1, i, -1, or -i.', 'value', (d) => {
      const n = d.int(3, 2030);
      return { q: `$i^{${n}}$`, a: ['1', 'i', '-1', '-i'][n % 4], note: 'The remainder of the exponent by 4 decides: $i,-1,-i,1$' };
    }, 16),
    quiz('sum-powers-of-i', 'Sum of powers of i', COMPLEX, 'value', (d) => {
      const n = d.int(5, 2030);
      return { q: `$i+i^2+i^3+\\cdots+i^{${n}}$`, a: ['0', 'i', '-1+i', '-1'][n % 4], note: 'Four powers in a row have the sum 0' };
    }),
    quiz('one-plus-i-square', 'Squares of 1+i and 1-i', COMPLEX, 'value', (d) => {
      const [k, s] = [d.int(1, 5), d.sign()];
      return { q: `$(${complexText(k, k * s)})^2$`, a: complexText(0, 2 * k * k * s), note: '$(1+i)^2=2i$ and $(1-i)^2=-2i$' };
    }, 12),
    quiz('one-plus-i-power', 'Higher powers of 1+i and 1-i', COMPLEX, 'value', (d) => {
      const [n, s] = [d.int(3, 12), d.sign()];
      return { q: `$(1${s > 0 ? '+' : '-'}i)^{${n}}$`, a: z(power([1, s], n)), note: '$(1\\pm i)^{2m}=(\\pm2i)^m$' };
    }, 30),
    quiz('cube-roots-of-one', 'Cube roots of 1', NUMBER, 'number', (d) => {
      const n = d.int(4, 2030);
      return n % 3 === 2 || d.is(0.2)
        ? { q: `$z^3=1$ and $z\\ne1$. Find $1+z+z^2+\\cdots+z^{${n - (n % 3) + 2}}$`, a: 0, note: '$1+z+z^2=0$, so each three terms give 0' }
        : { q: `$z^3=1$ and $z\\ne1$. Find $1+z+z^2+\\cdots+z^{${n - (n % 3)}}$`, a: 1, note: '$1+z+z^2=0$, so only the last term $z^{3m}=1$ is left' };
    }),
  ]),
  group('complex-conditions', 'Real and imaginary', [
    quiz('real-condition', 'When a number is real', 'Type all values of x.', 'list', (d) => {
      const [p, q] = d.several(2, -6, 6);
      return { q: `$${sum([1, 'x'], [d.other(-9, 9), ''])}+(${poly([1, -p - q, p * q])})i$ is real`, a: `${p},\\,${q}`, note: 'The imaginary part is 0' };
    }, 45),
    quiz('imaginary-condition', 'When a number is purely imaginary', 'Type x.', 'number', (d) => {
      const [p, q, r] = d.shuffled(d.several(3, -5, 5));
      return { q: `$(${poly([1, -p - q, p * q])})+(${poly([1, -q - r, q * r])})i$ is purely imaginary`, a: p, note: 'The real part is 0, and the imaginary part is not 0' };
    }, 60),
    quiz('product-imaginary', 'A product that is purely imaginary', 'Type a.', 'number', (d) => {
      const [m, n] = any(d, 5);
      return { q: `$(a+i)(${complexText(m, n)})$ is purely imaginary`, a: fr(n, m), note: 'Set $ac-bd=0$' };
    }),
    quiz('equal-complex', 'Two equal numbers', 'Type x, y.', 'tuple', (d) => {
      const [x, y, k] = [d.int(-6, 6), d.int(-6, 6), d.other(-4, 4)];
      return { q: `$(x+y)+(x${k > 0 ? '-' : '+'}${Math.abs(k) === 1 ? '' : Math.abs(k)}y)i=${complexText(x + y, x - k * y)}$`, a: `(${x},${y})`, note: 'Both the real parts and the imaginary parts are equal' };
    }, 60),
  ]),
  group('complex-equations', 'Equations', [
    quiz('complex-linear', 'Solve for z', COMPLEX, 'value', (d) => {
      const [w, a, b] = [any(d, 4), any(d, 3), any(d, 5)];
      const right = times(w, a);
      return { q: `$(${z(a)})z${b[0] > 0 ? '+' : '-'}${Math.abs(b[0])}=${complexText(right[0] + b[0], right[1])}$`, a: z(w), note: 'Move the number, then divide' };
    }, 90),
    quiz('complex-shifted', 'z with a shift', COMPLEX, 'value', (d) => {
      const [w, a, m] = [any(d, 4), any(d, 3), d.other(-4, 4)];
      const right = times([w[0], w[1] + m], a);
      return { q: `$(z${m > 0 ? '+' : '-'}${Math.abs(m) === 1 ? '' : Math.abs(m)}i)(${z(a)})=${z(right)}$`, a: z(w), note: 'Divide first, then move the shift' };
    }, 90),
    quiz('conjugate-equation', 'With z and its conjugate', COMPLEX, 'value', (d) => {
      const [w, k] = [any(d, 6), d.int(2, 4)];
      return { q: `$${k}z+\\bar{z}=${complexText((k + 1) * w[0], (k - 1) * w[1])}$`, a: z(w), note: 'Set $z=a+bi$, and compare both parts' };
    }, 60),
    quiz('complex-quadratic', 'Quadratic equation without real roots', 'Type both solutions. You can use ±.', 'list', (d) => {
      const [a, b] = [d.other(-5, 5), d.int(1, 5)];
      return { q: `$${poly([1, -2 * a, a * a + b * b], 'z')}=0$`, a: `${a}\\pm ${b === 1 ? '' : b}i`, note: '$z=\\frac{-b\\pm i\\sqrt{4ac-b^2}}{2a}$' };
    }, 60),
    quiz('complex-root-pair', 'The other root', COMPLEX, 'value', (d) => {
      const a = any(d, 7);
      return { q: `$${z(a)}$ is a root of a quadratic equation with real numbers. Find the other root`, a: complexText(a[0], -a[1]), note: 'The roots are conjugate' };
    }, 12),
    quiz('complex-root-factors', 'Factors from a root', 'Type p.', 'number', (d) => {
      const [a, b] = any(d, 6);
      const isSum = d.is();
      return isSum
        ? { q: `$${complexText(a, b)}$ is a root of $x^2+px+q=0$ with real $p$ and $q$. Find $p$`, a: -2 * a, note: '$z+\\bar{z}=2a=-p$' }
        : { q: `$${complexText(a, b)}$ is a root of $x^2+qx+p=0$ with real $p$ and $q$. Find $p$`, a: a * a + b * b, note: '$z\\bar{z}=a^2+b^2=p$' };
    }),
  ]),
  group('complex-plane', 'The complex plane', [
    quiz('complex-quadrant', 'Quadrant of a number', 'Type 1, 2, 3, or 4.', 'number', (d) => {
      const [a, isTurned] = [any(d, 9), d.is()];
      const [re, im] = isTurned ? times(a, [0, 1]) : a;
      return { q: `$${isTurned ? `i(${z(a)})` : z(a)}$`, a: re > 0 ? (im > 0 ? 1 : 4) : im > 0 ? 2 : 3, note: '$a+bi$ is the point $(a,b)$' };
    }, 16),
    quiz('complex-argument', 'Argument', 'Type the angle in degrees, from 0 to 360.', 'number', (d) => {
      const [text, angle] = d.pick<[string, number]>([['1+i', 45], ['-1+i', 135], ['-1-i', 225], ['1-i', 315], ['1+\\sqrt{3}i', 60], ['-1+\\sqrt{3}i', 120], ['\\sqrt{3}+i', 30], ['-\\sqrt{3}+i', 150], ['\\sqrt{3}-i', 330], ['-1-\\sqrt{3}i', 240], ['i', 90], ['-i', 270], ['-1', 180]]);
      const k = d.int(1, 3);
      return { q: `$${k === 1 ? text : `${k}(${text})`}$`, a: [`${angle}^\\circ`, angle, piTimes(angle, 180)], note: '$\\tan\\theta=\\frac{b}{a}$, with the quadrant of the point' };
    }, 20),
    quiz('complex-distance', 'Distance between two numbers', VALUE, 'value', (d) => {
      const [a, b] = [any(d), any(d)];
      return { q: `The distance between $${z(a)}$ and $${z(b)}$`, a: root((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2), note: '$|z-w|$' };
    }, 45),
    ...(['largest', 'smallest'] as const).map((which) =>
      quiz(`circle-${which}`, `${which === 'largest' ? 'Largest' : 'Smallest'} distance to a circle`, VALUE, 'value', (d) => {
        const [r, a] = [d.int(1, 2), [d.pick([2, 3, 4, -2, -3, -4]), d.pick([2, 3, 4, -2, -3, -4])] as Pair];
        return { q: `$|z|=${r}$. The ${which} value of $${awayFrom(...a)}$`, a: rootPlus(a[0] ** 2 + a[1] ** 2, which === 'largest' ? r : -r), note: `The distance of the centers ${which === 'largest' ? 'plus' : 'minus'} the radius` };
      }, 45)),
    quiz('disk-inside', 'Smallest distance to a disk', VALUE, 'value', (d) => {
      const [r, a] = [d.int(2, 4), any(d, 4)];
      const square = a[0] ** 2 + a[1] ** 2;
      return { q: `$|z|\\le${r}$. The smallest value of $${awayFrom(...a)}$`, a: square <= r * r ? 0 : rootPlus(square, -r), note: 'If the point is in the disk, the distance is 0' };
    }, 45),
    quiz('complex-circle', 'Radius of |z-w| = r', NUMBER, 'number', (d) => {
      const [a, r] = [any(d), d.int(1, 9)];
      return { q: `The radius of the circle $${awayFrom(...a)}=${r}$`, a: r, note: '$|z-w|=r$ is the circle around $w$ with the radius $r$' };
    }, 10),
    quiz('complex-circle-center', 'Center of |z-w| = r', COMPLEX, 'value', (d) => {
      const [a, r] = [any(d), d.int(1, 9)];
      return { q: `The center of the circle $${awayFrom(...a)}=${r}$`, a: z(a), note: '$|z-w|=r$ is the circle around $w$ with the radius $r$' };
    }, 16),
    quiz('complex-on-line', 'A root on a line', 'Type all values of m.', 'list', (d) => {
      const [k, isSum] = [d.int(1, 6), d.is()];
      return { q: `The point of $z$ is on the line $x${isSum ? '+' : '-'}y=0$, $z$ is not real, and $z$ is a root of $x^2+mx+${2 * k * k}=0$ with real $m$`, a: `\\pm${2 * k}`, note: '$z=t\\pm ti$ gives $z\\bar{z}=2t^2$ and $m=-2t$' };
    }, 90),
    quiz('complex-is-real', 'Real, imaginary, or neither', YES_NO, 'word', (d) => {
      const [text, isTrue] = d.pick<[string, boolean]>([
        ['z+\\bar{z}\\text{ is real}', true], ['z\\bar{z}\\text{ is real}', true], ['z^2\\ge0', false], ['|z|^2=z^2', false], ['|z|=|\\bar{z}|', true],
        ['\\text{If }z=\\bar{z}\\text{, then }z\\text{ is real}', true], ['\\text{If }z^2<0\\text{, then }z\\text{ is purely imaginary}', true], ['\\overline{zw}=\\bar{z}\\,\\bar{w}', true], ['|z+w|=|z|+|w|', false],
      ]);
      return { q: `Is it true for all complex numbers? $${text}$`, a: yes(isTrue), note: '$z\\bar{z}=|z|^2$, and $z+\\bar{z}=2a$' };
    }, 20),
  ]),
]);
