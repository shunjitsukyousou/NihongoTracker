import { group, INTERVAL, NUMBER, quiz, VALUE } from '../quiz';
import { fr, interval, piTimes, root, rootOf, signed, sum, surd, term, TRIPLES, type Dice } from '../tools';
import { degrees } from './geometry';

type Name = 'sin' | 'cos' | 'tan';
const NAMES: Name[] = ['sin', 'cos', 'tan'];
const DEGREES = 'Type the angle in degrees.';
const RADIANS = 'Type the angle in radians, as 2pi/3.';

/** The exact values for the multiples of 30 and 45 degrees, or null where tan has none. */
export function exact(name: Name, angle: number): string | null {
  const turned = ((angle % 360) + 360) % 360;
  if (name === 'cos') return exact('sin', turned + 90);
  if (name === 'tan') {
    if (turned % 180 === 90) return null;
    const [value, isMinus] = [turned % 180, turned % 180 > 90];
    const text = { 0: '0', 30: '\\frac{\\sqrt{3}}{3}', 45: '1', 60: '\\sqrt{3}' }[isMinus ? 180 - value : value];
    return `${isMinus ? '-' : ''}${text}`;
  }
  const near = turned % 180 > 90 ? 180 - (turned % 180) : turned % 180;
  const text = { 0: '0', 30: '\\frac{1}{2}', 45: '\\frac{\\sqrt{2}}{2}', 60: '\\frac{\\sqrt{3}}{2}', 90: '1' }[near];
  return `${turned > 180 ? '-' : ''}${text}`;
}

const ALL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const quadrantOf = (angle: number) => Math.floor((((angle % 360) + 360) % 360) / 90) + 1;
const inRadians = (angle: number) => piTimes(angle, 180);
const written = (d: Dice, angle: number) => (d.is() ? `${angle}^\\circ` : inRadians(angle));

const special = (name: string, title: string, fn: Name, angles: number[], note: string) =>
  quiz(name, title, VALUE, 'value', (d) => {
    for (;;) {
      const angle = d.pick(angles);
      const value = exact(fn, angle);
      if (value !== null) return { q: `$\\${fn}${angle < 0 ? `\\left(${written(d, angle)}\\right)` : ` ${written(d, angle)}`}$`, a: value, note };
    }
  }, 16);

const FIRST = [0, 30, 45, 60, 90];
const LATER = ALL.filter((angle) => angle > 90);

/** Signs of sin, cos, and tan in a quadrant. */
const signOf = (name: Name, quadrant: number) => {
  if (name === 'sin') return quadrant <= 2 ? 1 : -1;
  if (name === 'cos') return quadrant === 1 || quadrant === 4 ? 1 : -1;
  return quadrant % 2 ? 1 : -1;
};

/** An angle in a quadrant with a sine and a cosine that are fractions. */
function anyAngle(d: Dice, quadrants = [1, 2, 3, 4]) {
  const [m, n, r] = d.pick(TRIPLES);
  const [s, c] = d.is() ? [m, n] : [n, m];
  const quadrant = d.pick(quadrants);
  return { quadrant, r, s: s * signOf('sin', quadrant), c: c * signOf('cos', quadrant) };
}
const IN = ['', 'first', 'second', 'third', 'fourth'];
const inQuadrant = (quadrant: number) => `$\\alpha$ is in the ${IN[quadrant]} quadrant`;

/** One rule such as sin(180° - a) = sin a, with an answer in sin, cos, or tan of the letter. */
const reduction = (name: string, title: string, turn: string, results: [Name, string][], note: string) =>
  quiz(name, title, 'Type it as sin, cos, or tan of the letter.', 'value', (d) => {
    const [[fn, result], letter] = [d.pick(results), d.pick(['a', 'b', 'x', 'y'])];
    return { q: `$\\${fn}\\left(${turn}${letter}\\right)$`, a: `${result} ${letter}`, note };
  }, 16);

const s = '\\sin';
const c = '\\cos';
const t = '\\tan';

export const trigonometry = group('trigonometry', 'Trigonometry', [
  group('angles', 'Angles', [
    quiz('degrees-to-radians', 'Degrees to radians', RADIANS, 'value', (d) => {
      const angle = d.pick([...ALL.slice(1), 15, 75, 20, 36, 72, 105, -30, -45, -60, -90, 360]);
      return { q: `$${angle}^\\circ$`, a: inRadians(angle), note: 'Multiply by $\\frac{\\pi}{180}$' };
    }, 16),
    quiz('radians-to-degrees', 'Radians to degrees', DEGREES, 'number', (d) => {
      const angle = d.pick([...ALL.slice(1), 15, 75, 20, 36, 72, 105, -30, -45, -60, -90, 360]);
      return { q: `$${inRadians(angle)}$`, a: degrees(angle), note: 'Multiply by $\\frac{180}{\\pi}$' };
    }, 16),
    quiz('coterminal-degrees', 'The same direction, in degrees', 'Type the angle from 0 to 360 degrees.', 'number', (d) => {
      const angle = d.int(1, 23) * 15;
      return { q: `$${angle + 360 * d.pick([-3, -2, -1, 1, 2, 3, 5])}^\\circ$`, a: degrees(angle), note: 'Add or subtract $360^\\circ$' };
    }, 20),
    quiz('coterminal-radians', 'The same direction, in radians', 'Type the angle from 0 to 2pi.', 'value', (d) => {
      const below = d.pick([2, 3, 4, 6]);
      const top = d.int(1, 2 * below - 1);
      return { q: `$${piTimes(top + 2 * below * d.pick([-2, -1, 1, 2, 3]), below)}$`, a: piTimes(top, below), note: 'Add or subtract $2\\pi$' };
    }, 25),
    quiz('angle-quadrant', 'The quadrant of an angle', 'Type 1, 2, 3, or 4.', 'number', (d) => {
      const angle = 90 * d.int(-9, 9) + d.pick([10, 30, 45, 60, 80]);
      return { q: `$${angle % 15 === 0 ? written(d, angle) : `${angle}^\\circ`}$`, a: quadrantOf(angle), note: 'First bring the angle between $0^\\circ$ and $360^\\circ$' };
    }, 20),
    quiz('radian-quadrant', 'The quadrant of 1, 2, 3, ... radians', 'Type 1, 2, 3, or 4.', 'number', (d) => {
      const angle = d.other(-6, 7);
      return { q: `An angle of ${angle} rad`, a: quadrantOf((angle * 180) / Math.PI), note: '$1$ rad is about $57.3^\\circ$' };
    }, 20),
    quiz('arc-length', 'Length of an arc', 'Type the length, with pi.', 'value', (d) => {
      const [r, angle] = [d.int(1, 12), d.pick([30, 45, 60, 90, 120, 135, 150, 180, 240, 270])];
      return { q: `Radius ${r}, angle $${written(d, angle)}$`, a: piTimes(r * angle, 180), note: '$l=\\alpha r$ with $\\alpha$ in radians' };
    }),
    quiz('sector-area', 'Area of a sector', 'Type the area, with pi.', 'value', (d) => {
      const [r, angle] = [d.int(1, 12), d.pick([30, 45, 60, 90, 120, 135, 150, 180, 240, 270])];
      return { q: `Radius ${r}, angle $${written(d, angle)}$`, a: piTimes(r * r * angle, 360), note: '$S=\\frac{1}{2}\\alpha r^2=\\frac{1}{2}lr$ with $\\alpha$ in radians' };
    }),
    quiz('sector-angle', 'Angle from arc and radius', 'Type the angle in radians.', 'number', (d) => {
      const [r, l] = [d.int(1, 10), d.int(1, 20)];
      return { q: `A sector has the radius ${r} and the arc length ${l}. Find its angle`, a: fr(l, r), note: '$\\alpha=\\frac{l}{r}$' };
    }, 16),
  ]),
  group('trig-values', 'Exact values', [
    special('sin-first', 'Sine from 0° to 90°', 'sin', FIRST, '$\\sin$: $0,\\frac{1}{2},\\frac{\\sqrt{2}}{2},\\frac{\\sqrt{3}}{2},1$ for $0^\\circ,30^\\circ,45^\\circ,60^\\circ,90^\\circ$'),
    special('cos-first', 'Cosine from 0° to 90°', 'cos', FIRST, '$\\cos$: $1,\\frac{\\sqrt{3}}{2},\\frac{\\sqrt{2}}{2},\\frac{1}{2},0$ for $0^\\circ,30^\\circ,45^\\circ,60^\\circ,90^\\circ$'),
    special('tan-first', 'Tangent from 0° to 60°', 'tan', FIRST, '$\\tan$: $0,\\frac{\\sqrt{3}}{3},1,\\sqrt{3}$ for $0^\\circ,30^\\circ,45^\\circ,60^\\circ$'),
    special('sin-any', 'Sine above 90°', 'sin', LATER, 'Take the angle to the x-axis, then the sign of the quadrant. $\\sin>0$ in 1 and 2'),
    special('cos-any', 'Cosine above 90°', 'cos', LATER, 'Take the angle to the x-axis, then the sign of the quadrant. $\\cos>0$ in 1 and 4'),
    special('tan-any', 'Tangent above 90°', 'tan', LATER, 'Take the angle to the x-axis, then the sign of the quadrant. $\\tan>0$ in 1 and 3'),
    special('sin-negative', 'Sine of a negative angle', 'sin', ALL.slice(1).map((angle) => -angle), '$\\sin(-\\alpha)=-\\sin\\alpha$'),
    special('cos-negative', 'Cosine of a negative angle', 'cos', ALL.slice(1).map((angle) => -angle), '$\\cos(-\\alpha)=\\cos\\alpha$'),
    special('sin-large', 'Sine above 360°', 'sin', ALL.map((angle) => angle + 360), '$\\sin(\\alpha+2\\pi)=\\sin\\alpha$'),
    special('cos-large', 'Cosine above 360°', 'cos', ALL.map((angle) => angle + 360), '$\\cos(\\alpha+2\\pi)=\\cos\\alpha$'),
    quiz('trig-expression', 'Two values together', VALUE, 'value', (d) => {
      const [f, g] = [d.pick<Name>(['sin', 'cos']), d.pick(NAMES)];
      const [x, y] = [d.pick([30, 45, 60]), d.pick([30, 45, 60])];
      const text = `\\${f} ${x}^\\circ\\cdot\\${g} ${y}^\\circ`;
      return { q: `$${text}$`, a: productOf(exact(f, x)!, exact(g, y)!) };
    }),
    quiz('angle-from-value', 'Angle from the value', 'Type the angle from 0 to 180 degrees.', 'number', (d) => {
      const angle = d.pick([0, 30, 45, 60, 120, 135, 150, 180]);
      const fn = angle === 0 || angle === 180 ? 'cos' : d.pick<Name>(['cos', 'tan']);
      return { q: `$\\${fn}\\alpha=${exact(fn, angle)}$ and $0^\\circ\\le\\alpha\\le180^\\circ$`, a: degrees(angle) };
    }, 20),
  ]),
  group('trig-signs', 'Signs', [
    quiz('trig-sign', 'Sign of a value', 'Type + or -.', 'word', (d) => {
      const [fn, angle] = [d.pick(NAMES), 90 * d.int(0, 3) + d.pick([10, 20, 40, 50, 70, 80])];
      return { q: `$\\${fn} ${angle}^\\circ$`, a: signOf(fn, quadrantOf(angle)) > 0 ? ['+', 'positive'] : ['-', 'negative'], note: 'Positive: all in 1, $\\sin$ in 2, $\\tan$ in 3, $\\cos$ in 4' };
    }, 10),
    quiz('trig-sign-radians', 'Sign for 1, 2, 3, ... radians', 'Type + or -.', 'word', (d) => {
      const [fn, angle] = [d.pick(NAMES), d.int(1, 7)];
      return { q: `$\\${fn} ${angle}$`, a: signOf(fn, quadrantOf((angle * 180) / Math.PI)) > 0 ? ['+', 'positive'] : ['-', 'negative'], note: '$\\frac{\\pi}{2}\\approx1.57$, $\\pi\\approx3.14$, $\\frac{3\\pi}{2}\\approx4.71$, $2\\pi\\approx6.28$' };
    }, 16),
    quiz('quadrant-from-signs', 'Quadrant from two signs', 'Type 1, 2, 3, or 4.', 'number', (d) => {
      const quadrant = d.int(1, 4);
      const [f, g] = d.shuffled(NAMES);
      const text = (fn: Name) => `\\${fn}\\alpha${signOf(fn, quadrant) > 0 ? '>' : '<'}0`;
      return { q: `$${text(f)}$ and $${text(g)}$`, a: quadrant, note: 'Positive: all in 1, $\\sin$ in 2, $\\tan$ in 3, $\\cos$ in 4' };
    }, 16),
  ]),
  group('trig-definition', 'Definition', [
    ...NAMES.map((fn) =>
      quiz(`${fn}-from-point`, `${{ sin: 'Sine', cos: 'Cosine', tan: 'Tangent' }[fn]} from a point`, VALUE, 'value', (d) => {
        const [m, n] = d.pick<[number, number]>([[3, 4], [4, 3], [5, 12], [8, 15], [1, 2], [2, 1], [1, 1], [1, 3], [6, 8]]);
        const [x, y, square] = [m * d.sign(), n * d.sign(), m * m + n * n];
        const value = fn === 'tan' ? fr(y, x) : surd(fr(fn === 'sin' ? y : x, square), square);
        return { q: `The angle $\\alpha$ goes through $(${x},${y})$. Find $\\${fn}\\alpha$`, a: value, note: `$\\${fn}\\alpha=${{ sin: '\\frac{y}{r}', cos: '\\frac{x}{r}', tan: '\\frac{y}{x}' }[fn]}$${fn === 'tan' ? '' : ' with $r=\\sqrt{x^2+y^2}$'}` };
      }, 30)),
    ...NAMES.map((fn) =>
      quiz(`${fn}-in-triangle`, `${{ sin: 'Sine', cos: 'Cosine', tan: 'Tangent' }[fn]} in a right triangle`, VALUE, 'number', (d) => {
        const [m, n, r] = d.pick(TRIPLES);
        const [a, b] = d.is() ? [m, n] : [n, m];
        return { q: `A triangle has a right angle at $C$, with $BC=${a}$, $AC=${b}$, $AB=${r}$. Find $\\${fn} A$`, a: { sin: fr(a, r), cos: fr(b, r), tan: fr(a, b) }[fn], note: { sin: 'Opposite side over hypotenuse', cos: 'Adjacent side over hypotenuse', tan: 'Opposite side over adjacent side' }[fn] };
      }, 20)),
    quiz('point-from-tangent', 'A coordinate from the tangent', NUMBER, 'number', (d) => {
      const [x, k] = [d.other(-6, 6), fr(d.other(-5, 5), d.int(1, 3))];
      return { q: `$(${x},y)$ is on the ray of $\\alpha$, and $\\tan\\alpha=${k}$. Find $y$`, a: k.times(x), note: '$\\tan\\alpha=\\frac{y}{x}$' };
    }, 20),
  ]),
  group('trig-one-angle', 'From one value to the others', [
    quiz('cos-from-sin', 'Cosine from sine', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$, and ${inQuadrant(a.quadrant)}. Find $\\cos\\alpha$`, a: fr(a.c, a.r), note: '$\\cos\\alpha=\\pm\\sqrt{1-\\sin^2\\alpha}$, with the sign of the quadrant' };
    }, 45),
    quiz('sin-from-cos', 'Sine from cosine', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\cos\\alpha=${fr(a.c, a.r)}$, and ${inQuadrant(a.quadrant)}. Find $\\sin\\alpha$`, a: fr(a.s, a.r), note: '$\\sin\\alpha=\\pm\\sqrt{1-\\cos^2\\alpha}$, with the sign of the quadrant' };
    }, 45),
    quiz('tan-from-sin', 'Tangent from sine', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$, and ${inQuadrant(a.quadrant)}. Find $\\tan\\alpha$`, a: fr(a.s, a.c), note: 'First $\\cos\\alpha$, then $\\tan\\alpha=\\frac{\\sin\\alpha}{\\cos\\alpha}$' };
    }, 45),
    quiz('sin-from-tan', 'Sine from tangent', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\tan\\alpha=${fr(a.s, a.c)}$, and ${inQuadrant(a.quadrant)}. Find $\\sin\\alpha$`, a: fr(a.s, a.r), note: '$|\\cos\\alpha|=\\frac{1}{\\sqrt{1+\\tan^2\\alpha}}$, then the sign of the quadrant' };
    }, 60),
    quiz('cos-both-signs', 'Without a quadrant', 'Type all values.', 'list', (d) => {
      const a = anyAngle(d, [1]);
      const isSin = d.is();
      return { q: `$\\${isSin ? 'sin' : 'cos'}\\alpha=${fr(isSin ? a.s : a.c, a.r)}$. Find $\\${isSin ? 'cos' : 'sin'}\\alpha$`, a: `\\pm${fr(isSin ? a.c : a.s, a.r)}`, note: 'Without the quadrant, both signs are possible' };
    }, 45),
    quiz('pythagorean-identity', 'sin² + cos²', NUMBER, 'number', (d) => {
      const [k, angle, m] = [d.int(1, 6), d.int(1, 89), d.int(-5, 5)];
      const kText = k === 1 ? '' : k;
      return { q: `$${kText}\\sin^2${angle}^\\circ+${kText}\\cos^2${angle}^\\circ${m ? signed(m) : ''}$`, a: k + m, note: '$\\sin^2\\alpha+\\cos^2\\alpha=1$' };
    }, 12),
    quiz('sin-plus-cos', 'From sin a + cos a', 'Type the value of sin a cos a.', 'number', (d) => {
      const a = anyAngle(d);
      return { q: `$\\sin\\alpha+\\cos\\alpha=${fr(a.s + a.c, a.r)}$`, a: fr(a.s * a.c, a.r * a.r), note: '$(\\sin\\alpha+\\cos\\alpha)^2=1+2\\sin\\alpha\\cos\\alpha$' };
    }, 60),
  ]),
  group('trig-quotients', 'With a known tangent', [
    quiz('homogeneous-value', 'Quotient of sums', NUMBER, 'number', (d) => {
      for (;;) {
        const [k, a, b, m, n] = [fr(d.other(-4, 4), d.int(1, 3)), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3), d.other(-3, 3)];
        const below = k.times(m).plus(n);
        if (below.n && a * n !== b * m) return { q: `$\\tan\\alpha=${k}$. Find $\\frac{${sum([a, '\\sin\\alpha'], [b, '\\cos\\alpha'])}}{${sum([m, '\\sin\\alpha'], [n, '\\cos\\alpha'])}}$`, a: k.times(a).plus(b).over(below), note: 'Divide above and below by $\\cos\\alpha$' };
      }
    }, 60),
    quiz('homogeneous-product', 'sin a cos a', NUMBER, 'number', (d) => {
      const k = fr(d.other(-4, 4), d.int(1, 3));
      return { q: `$\\tan\\alpha=${k}$. Find $\\sin\\alpha\\cos\\alpha$`, a: k.over(k.times(k).plus(1)), note: '$\\sin\\alpha\\cos\\alpha=\\frac{\\tan\\alpha}{1+\\tan^2\\alpha}$' };
    }, 45),
    quiz('homogeneous-squares', 'Squares of sine and cosine', NUMBER, 'number', (d) => {
      const [k, isSin] = [fr(d.other(-4, 4), d.int(1, 3)), d.is()];
      const below = k.times(k).plus(1);
      return { q: `$\\tan\\alpha=${k}$. Find $\\${isSin ? 'sin' : 'cos'}^2\\alpha$`, a: (isSin ? k.times(k) : fr(1)).over(below), note: '$\\sin^2\\alpha=\\frac{\\tan^2\\alpha}{1+\\tan^2\\alpha}$ and $\\cos^2\\alpha=\\frac{1}{1+\\tan^2\\alpha}$' };
    }, 45),
    quiz('homogeneous-back', 'Find the tangent', 'Type tan a.', 'number', (d) => {
      for (;;) {
        const [k, a, b, m, n] = [fr(d.other(-4, 4), d.int(1, 2)), d.other(-3, 3), d.other(-3, 3), d.int(1, 3), d.other(-3, 3)];
        const below = k.times(m).plus(n);
        const value = below.n ? k.times(a).plus(b).over(below) : null;
        if (value && a * n !== b * m) return { q: `$\\frac{${sum([a, '\\sin\\alpha'], [b, '\\cos\\alpha'])}}{${sum([m, '\\sin\\alpha'], [n, '\\cos\\alpha'])}}=${value}$. Find $\\tan\\alpha$`, a: k, note: 'Divide above and below by $\\cos\\alpha$, then solve for $\\tan\\alpha$' };
      }
    }, 75),
  ]),
  group('trig-reductions', 'Reduction formulas', [
    reduction('reduce-negative', '-a', '-', [['sin', `-${s}`], ['cos', `${c}`], ['tan', `-${t}`]], 'Only $\\cos$ is even'),
    reduction('reduce-pi-minus', 'π - a', '\\pi-', [['sin', `${s}`], ['cos', `-${c}`], ['tan', `-${t}`]], 'The second quadrant: only $\\sin$ stays positive'),
    reduction('reduce-pi-plus', 'π + a', '\\pi+', [['sin', `-${s}`], ['cos', `-${c}`], ['tan', `${t}`]], 'The third quadrant: only $\\tan$ stays positive'),
    reduction('reduce-two-pi-minus', '2π - a', '2\\pi-', [['sin', `-${s}`], ['cos', `${c}`], ['tan', `-${t}`]], 'The fourth quadrant: only $\\cos$ stays positive'),
    reduction('reduce-half-minus', 'π/2 - a', '\\frac{\\pi}{2}-', [['sin', `${c}`], ['cos', `${s}`]], 'A half of $\\pi$ exchanges $\\sin$ and $\\cos$'),
    reduction('reduce-half-plus', 'π/2 + a', '\\frac{\\pi}{2}+', [['sin', `${c}`], ['cos', `-${s}`]], 'Exchange $\\sin$ and $\\cos$, with the sign of the second quadrant'),
    reduction('reduce-three-halves', '3π/2 - a', '\\frac{3\\pi}{2}-', [['sin', `-${c}`], ['cos', `-${s}`]], 'Exchange $\\sin$ and $\\cos$, with the sign of the third quadrant'),
    quiz('reduce-given', 'With a known value', NUMBER, 'number', (d) => {
      const [fn, value] = [d.pick(NAMES), fr(d.other(-4, 4), d.int(5, 7))];
      const [turn, quadrant] = d.pick<[string, number]>([['\\pi-\\alpha', 2], ['\\pi+\\alpha', 3], ['2\\pi-\\alpha', 4], ['-\\alpha', 4]]);
      return { q: `$\\${fn}\\alpha=${value}$. Find $\\${fn}(${turn})$`, a: value.times(signOf(fn, quadrant)), note: 'Read $\\alpha$ as a small angle, and take the sign of the quadrant' };
    }, 20),
  ]),
  group('angle-sums', 'Sums and differences', [
    quiz('sum-special', 'Values at 15° and 75°', VALUE, 'value', (d) => {
      const [fn, angle] = [d.pick(NAMES), d.pick([15, 75, 105, 165])];
      const sinText = angle === 15 || angle === 165 ? '\\frac{\\sqrt{6}-\\sqrt{2}}{4}' : '\\frac{\\sqrt{6}+\\sqrt{2}}{4}';
      const cosText = { 15: '\\frac{\\sqrt{6}+\\sqrt{2}}{4}', 75: '\\frac{\\sqrt{6}-\\sqrt{2}}{4}', 105: '\\frac{\\sqrt{2}-\\sqrt{6}}{4}', 165: '-\\frac{\\sqrt{6}+\\sqrt{2}}{4}' }[angle]!;
      const tanText = { 15: '2-\\sqrt{3}', 75: '2+\\sqrt{3}', 105: '-2-\\sqrt{3}', 165: '-2+\\sqrt{3}' }[angle]!;
      return { q: `$\\${fn} ${angle}^\\circ$`, a: { sin: sinText, cos: cosText, tan: tanText }[fn], note: 'Split the angle: $75^\\circ=45^\\circ+30^\\circ$, $15^\\circ=45^\\circ-30^\\circ$' };
    }, 60),
    quiz('sin-sum-back', 'Read a sum as one sine', VALUE, 'value', (d) => {
      const [total, x, isMinus] = [d.pick([30, 45, 60, 90, 120, 135, 150]), d.int(1, 8) * 5 + 1, d.is()];
      const y = isMinus ? x - total : total - x;
      const [a, b] = isMinus ? [total + x, x] : [x, y];
      return { q: `$\\sin ${a}^\\circ\\cos ${b}^\\circ${isMinus ? '-' : '+'}\\cos ${a}^\\circ\\sin ${b}^\\circ$`, a: exact('sin', total)!, note: '$\\sin(\\alpha\\pm\\beta)=\\sin\\alpha\\cos\\beta\\pm\\cos\\alpha\\sin\\beta$' };
    }, 20),
    quiz('cos-sum-back', 'Read a sum as one cosine', VALUE, 'value', (d) => {
      const [total, x, isMinus] = [d.pick([30, 45, 60, 90, 120, 135, 150]), d.int(1, 5) * 5 + 1, d.is()];
      const [a, b] = isMinus ? [total + x, x] : [x, total - x];
      return { q: `$\\cos ${a}^\\circ\\cos ${b}^\\circ${isMinus ? '+' : '-'}\\sin ${a}^\\circ\\sin ${b}^\\circ$`, a: exact('cos', total)!, note: '$\\cos(\\alpha\\pm\\beta)=\\cos\\alpha\\cos\\beta\\mp\\sin\\alpha\\sin\\beta$. The sign turns' };
    }, 20),
    quiz('tan-sum', 'Tangent of a sum', NUMBER, 'number', (d) => {
      for (;;) {
        const [a, b, isMinus] = [fr(d.other(-4, 4), d.int(1, 3)), fr(d.other(-4, 4), d.int(1, 3)), d.is()];
        const below = fr(1).minus(a.times(b).times(isMinus ? -1 : 1));
        if (below.n) return { q: `$\\tan\\alpha=${a}$, $\\tan\\beta=${b}$. Find $\\tan(\\alpha${isMinus ? '-' : '+'}\\beta)$`, a: (isMinus ? a.minus(b) : a.plus(b)).over(below), note: '$\\tan(\\alpha\\pm\\beta)=\\frac{\\tan\\alpha\\pm\\tan\\beta}{1\\mp\\tan\\alpha\\tan\\beta}$' };
      }
    }, 45),
    quiz('sin-sum-given', 'Sine of a sum with 45°', VALUE, 'value', (d) => {
      const [a, isMinus] = [anyAngle(d), d.is()];
      return { q: `$\\sin\\alpha=${fr(a.s, a.r)}$, and ${inQuadrant(a.quadrant)}. Find $\\sin\\left(\\alpha${isMinus ? '-' : '+'}\\frac{\\pi}{4}\\right)$`, a: surd(fr(a.s + (isMinus ? -a.c : a.c), 2 * a.r), 2), note: '$\\sin(\\alpha\\pm\\beta)=\\sin\\alpha\\cos\\beta\\pm\\cos\\alpha\\sin\\beta$' };
    }, 90),
    quiz('cos-sum-given', 'Cosine of a sum with 60°', VALUE, 'value', (d) => {
      const [a, isMinus] = [anyAngle(d), d.is()];
      return { q: `$\\cos\\alpha=${fr(a.c, a.r)}$, and ${inQuadrant(a.quadrant)}. Find $\\cos\\left(\\alpha${isMinus ? '-' : '+'}\\frac{\\pi}{3}\\right)$`, a: `\\frac{${sum([a.c, ''], [isMinus ? a.s : -a.s, '\\sqrt{3}'])}}{${2 * a.r}}`, note: '$\\cos(\\alpha\\pm\\beta)=\\cos\\alpha\\cos\\beta\\mp\\sin\\alpha\\sin\\beta$' };
    }, 90),
    quiz('one-wave', 'a sin x + b cos x as one wave', 'Type the largest value.', 'value', (d) => {
      const [a, b] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${sum([a, '\\sin x'], [b, '\\cos x'])}$`, a: root(a * a + b * b), note: '$a\\sin x+b\\cos x=\\sqrt{a^2+b^2}\\,\\sin(x+\\varphi)$' };
    }, 20),
  ]),
  group('double-angles', 'Double angles', [
    quiz('cos-double-from-sin', 'cos 2a from sin a', NUMBER, 'number', (d) => {
      const [n, m] = d.pick([[1, 3], [2, 3], [3, 5], [4, 5], [1, 4], [3, 4], [5, 13], [12, 13], [1, 2], [2, 5]]);
      const value = fr(n * d.sign(), m);
      return { q: `$\\sin\\alpha=${value}$. Find $\\cos2\\alpha$`, a: fr(1).minus(value.times(value).times(2)), note: '$\\cos2\\alpha=1-2\\sin^2\\alpha$' };
    }),
    quiz('cos-double-from-cos', 'cos 2a from cos a', NUMBER, 'number', (d) => {
      const [n, m] = d.pick([[1, 3], [2, 3], [3, 5], [4, 5], [1, 4], [3, 4], [5, 13], [12, 13], [1, 2], [2, 5]]);
      const value = fr(n * d.sign(), m);
      return { q: `$\\cos\\alpha=${value}$. Find $\\cos2\\alpha$`, a: value.times(value).times(2).minus(1), note: '$\\cos2\\alpha=2\\cos^2\\alpha-1$' };
    }),
    quiz('sin-double', 'sin 2a', NUMBER, 'number', (d) => {
      const a = anyAngle(d);
      const isSin = d.is();
      return { q: `$\\${isSin ? 'sin' : 'cos'}\\alpha=${fr(isSin ? a.s : a.c, a.r)}$, and ${inQuadrant(a.quadrant)}. Find $\\sin2\\alpha$`, a: fr(2 * a.s * a.c, a.r * a.r), note: '$\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$' };
    }, 60),
    quiz('tan-double', 'tan 2a', NUMBER, 'number', (d) => {
      for (;;) {
        const k = fr(d.other(-5, 5), d.int(1, 4));
        if (Math.abs(k.n) !== k.d) return { q: `$\\tan\\alpha=${k}$. Find $\\tan2\\alpha$`, a: k.times(2).over(fr(1).minus(k.times(k))), note: '$\\tan2\\alpha=\\frac{2\\tan\\alpha}{1-\\tan^2\\alpha}$' };
      }
    }, 45),
    quiz('double-value', 'Use the formula backward', VALUE, 'value', (d) => {
      const [text, fn, angle] = d.pick<[string, Name, number]>([
        ['2\\sin15^\\circ\\cos15^\\circ', 'sin', 30], ['2\\sin75^\\circ\\cos75^\\circ', 'sin', 150], ['1-2\\sin^2 15^\\circ', 'cos', 30], ['2\\cos^2 15^\\circ-1', 'cos', 30],
        ['\\cos^2 15^\\circ-\\sin^2 15^\\circ', 'cos', 30], ['2\\cos^2 75^\\circ-1', 'cos', 150], ['1-2\\sin^2\\frac{\\pi}{8}', 'cos', 45], ['2\\sin\\frac{\\pi}{8}\\cos\\frac{\\pi}{8}', 'sin', 45],
        ['\\cos^2\\frac{\\pi}{12}-\\sin^2\\frac{\\pi}{12}', 'cos', 30], ['2\\cos^2\\frac{\\pi}{8}-1', 'cos', 45], ['\\cos^2\\frac{3\\pi}{8}-\\sin^2\\frac{3\\pi}{8}', 'cos', 135],
      ]);
      return { q: `$${text}$`, a: exact(fn, angle)!, note: '$\\sin2\\alpha=2\\sin\\alpha\\cos\\alpha$ and $\\cos2\\alpha=\\cos^2\\alpha-\\sin^2\\alpha=2\\cos^2\\alpha-1=1-2\\sin^2\\alpha$' };
    }, 25),
    ...(['sin', 'cos', 'tan'] as const).map((fn) =>
      quiz(`${fn}-half`, `${fn}(a/2) from cos a`, VALUE, 'value', (d) => {
        const a = anyAngle(d);
        // The half of the angle is in the first or the second quadrant.
        const half = a.quadrant <= 2 ? 1 : 2;
        const [top, below] = { sin: [a.r - a.c, 2 * a.r], cos: [a.r + a.c, 2 * a.r], tan: [a.r - a.c, a.r + a.c] }[fn];
        const value = rootOf(fr(top, below));
        return {
          q: `$\\cos\\alpha=${fr(a.c, a.r)}$ and $${piTimes(a.quadrant - 1, 2)}<\\alpha<${piTimes(a.quadrant, 2)}$. Find $\\${fn}\\frac{\\alpha}{2}$`,
          a: signOf(fn, half) > 0 ? value : `-${value}`,
          note: { sin: '$\\sin\\frac{\\alpha}{2}=\\pm\\sqrt{\\frac{1-\\cos\\alpha}{2}}$', cos: '$\\cos\\frac{\\alpha}{2}=\\pm\\sqrt{\\frac{1+\\cos\\alpha}{2}}$', tan: '$\\tan\\frac{\\alpha}{2}=\\pm\\sqrt{\\frac{1-\\cos\\alpha}{1+\\cos\\alpha}}$' }[fn],
        };
      }, 75)),
  ]),
  group('trig-graphs', 'Graphs', [
    quiz('period-sin', 'Period of sine and cosine', 'Type the smallest period, with pi.', 'value', (d) => {
      const w = fr(d.other(-6, 6), d.pick([1, 1, 2, 3]));
      return { q: `$y=${term(d.other(-4, 4), `\\${d.pick(['sin', 'cos'])}`)}\\left(${term(w, 'x')}${d.pick(['', '+\\frac{\\pi}{3}', '-\\frac{\\pi}{4}'])}\\right)$`, a: piTimes(2 * w.d, Math.abs(w.n)), note: '$T=\\frac{2\\pi}{|\\omega|}$' };
    }, 16),
    quiz('period-tan', 'Period of the tangent', 'Type the smallest period, with pi.', 'value', (d) => {
      const w = fr(d.other(-6, 6), d.pick([1, 1, 2, 3]));
      return { q: `$y=\\tan\\left(${term(w, 'x')}${d.pick(['', '+\\frac{\\pi}{3}', '-\\frac{\\pi}{4}'])}\\right)$`, a: piTimes(w.d, Math.abs(w.n)), note: '$T=\\frac{\\pi}{|\\omega|}$' };
    }, 16),
    quiz('period-other', 'Period after a change', 'Type the smallest period, with pi.', 'value', (d) => {
      const [text, top, below] = d.pick<[string, number, number]>([['|\\sin x|', 1, 1], ['|\\cos x|', 1, 1], ['\\sin^2x', 1, 1], ['\\cos^2x', 1, 1], ['\\sin x\\cos x', 1, 1], ['|\\sin2x|', 1, 2], ['|\\tan x|', 1, 1], ['\\cos|x|', 2, 1], ['\\sin2x\\cos2x', 1, 2], ['\\cos^22x', 1, 2], ['\\sin x+\\cos x', 2, 1]]);
      return { q: `$y=${text}$`, a: piTimes(top, below), note: 'Squares, products, and $|\\ |$ can halve the period' };
    }, 20),
    quiz('omega-from-period', 'Factor from the period', 'Type the positive ω.', 'number', (d) => {
      const [w, isTan] = [fr(d.int(1, 6), d.pick([1, 1, 2, 3])), d.is(0.3)];
      return { q: `$y=\\${isTan ? 'tan' : 'sin'}(\\omega x)$ has the smallest period $${piTimes((isTan ? 1 : 2) * w.d, w.n)}$`, a: w, note: '$\\omega=\\frac{2\\pi}{T}$, and for $\\tan$ it is $\\frac{\\pi}{T}$' };
    }, 20),
    quiz('trig-maximum', 'Largest and smallest value', NUMBER, 'number', (d) => {
      const [a, b, isMax] = [d.other(-6, 6), d.int(-6, 6), d.is()];
      return { q: `The ${isMax ? 'largest' : 'smallest'} value of $${term(a, `\\${d.pick(['sin', 'cos'])} ${d.pick(['x', '2x', '3x'])}`)}${b ? signed(b) : ''}$`, a: b + (isMax ? 1 : -1) * Math.abs(a), note: '$|A|+b$ and $-|A|+b$' };
    }, 16),
    quiz('trig-range', 'Range', INTERVAL, 'set', (d) => {
      const [a, b] = [d.other(-6, 6), d.int(-6, 6)];
      return { q: `The range of $${term(a, `\\${d.pick(['sin', 'cos'])} x`)}${b ? signed(b) : ''}$`, a: interval(b - Math.abs(a), b + Math.abs(a), true, true), note: '$-1\\le\\sin x\\le1$' };
    }, 20),
    quiz('trig-monotone', 'Up or down on an interval', 'Type up or down.', 'word', (d) => {
      const [fn, isMinus, quarter] = [d.pick<Name>(['sin', 'cos']), d.is(0.3), d.int(-2, 3)];
      // The slope of sin has the sign of cos, and the slope of cos the one of -sin.
      const place = (((quarter % 4) + 4) % 4) + 1;
      const isUp = (fn === 'sin' ? signOf('cos', place) > 0 : signOf('sin', place) < 0) !== isMinus;
      return { q: `$y=${isMinus ? '-' : ''}\\${fn} x$ on $${interval(piTimes(quarter, 2), piTimes(quarter + 1, 2), true, true)}$`, a: isUp ? ['up', 'u', 'increasing'] : ['down', 'd', 'decreasing'], note: '$\\sin$ goes up on $\\left[-\\frac{\\pi}{2},\\frac{\\pi}{2}\\right]$, and $\\cos$ goes down on $[0,\\pi]$' };
    }, 16),
    quiz('trig-axis', 'Axis of symmetry', 'Type the smallest positive x.', 'value', (d) => {
      const [w, fn] = [d.int(1, 4), d.pick<Name>(['sin', 'cos'])];
      return { q: `An axis of symmetry of $y=\\${fn} ${w === 1 ? '' : w}x$`, a: fn === 'sin' ? piTimes(1, 2 * w) : piTimes(1, w), note: '$\\sin$ has axes at $\\frac{\\pi}{2}+k\\pi$, and $\\cos$ at $k\\pi$' };
    }, 20),
    quiz('trig-shift', 'Shift of a wave', 'Type how far it moves to the left.', 'value', (d) => {
      const [w, n, m] = [d.int(1, 4), d.int(1, 3), d.pick([3, 4, 6])];
      return { q: `From $y=\\sin ${w === 1 ? '' : w}x$ to $y=\\sin\\left(${w === 1 ? '' : w}x+${piTimes(n, m)}\\right)$`, a: piTimes(n, m * w), note: '$\\omega x+\\varphi=\\omega\\left(x+\\frac{\\varphi}{\\omega}\\right)$' };
    }, 25),
    quiz('tan-domain', 'Where the tangent has no value', 'Type the smallest positive x.', 'value', (d) => {
      const w = d.int(1, 6);
      return { q: `$y=\\tan ${w === 1 ? '' : w}x$`, a: piTimes(1, 2 * w), note: 'The inside is not $\\frac{\\pi}{2}+k\\pi$' };
    }, 16),
  ]),
  group('triangles-trig', 'Triangles', [
    quiz('law-of-sines', 'Law of sines', 'Type b.', 'value', (d) => {
      const [A, B] = d.shuffled([30, 45, 60]);
      const a = d.int(1, 10);
      const [top, below] = [exact('sin', B)!, exact('sin', A)!];
      const squares: Record<string, number> = { '\\frac{1}{2}': 1, '\\frac{\\sqrt{2}}{2}': 2, '\\frac{\\sqrt{3}}{2}': 3 };
      return { q: `In a triangle, $A=${A}^\\circ$, $B=${B}^\\circ$, $a=${a}$. Find $b$`, a: surd(fr(a, squares[below]), squares[top] * squares[below]), note: '$\\frac{a}{\\sin A}=\\frac{b}{\\sin B}$' };
    }, 60),
    quiz('law-of-cosines-side', 'Law of cosines, a side', 'Type c.', 'value', (d) => {
      const [a, b, C] = [d.int(1, 8), d.int(1, 8), d.pick([60, 120])];
      return { q: `In a triangle, $a=${a}$, $b=${b}$, $C=${C}^\\circ$. Find $c$`, a: root(a * a + b * b - (C === 60 ? 1 : -1) * a * b), note: '$c^2=a^2+b^2-2ab\\cos C$' };
    }, 60),
    quiz('law-of-cosines-angle', 'Law of cosines, an angle', 'Type cos C.', 'number', (d) => {
      const [a, b] = [d.int(2, 8), d.int(2, 8)];
      const c = d.int(Math.abs(a - b) + 1, a + b - 1);
      return { q: `A triangle has the sides $a=${a}$, $b=${b}$, $c=${c}$. Find $\\cos C$`, a: fr(a * a + b * b - c * c, 2 * a * b), note: '$\\cos C=\\frac{a^2+b^2-c^2}{2ab}$' };
    }, 60),
    quiz('triangle-area', 'Area from two sides and the angle', VALUE, 'value', (d) => {
      const [a, b, C] = [d.int(1, 10), d.int(1, 10), d.pick([30, 45, 60, 90, 120, 135, 150])];
      const square = { 30: 1, 150: 1, 45: 2, 135: 2, 60: 3, 120: 3, 90: 4 }[C]!;
      return { q: `$a=${a}$, $b=${b}$, $C=${C}^\\circ$`, a: surd(fr(a * b, 4), square), note: '$S=\\frac{1}{2}ab\\sin C$' };
    }),
  ]),
]);

/** The product of two of the exact values of the first quadrant. */
function productOf(a: string, b: string) {
  const parts = (text: string): [number, number, number] => {
    const inner = /sqrt\{(\d)\}/.exec(text);
    const below = /\}\{(\d)\}$/.exec(text);
    return [inner || text === '1' || text.includes('frac{1}') ? 1 : 0, inner ? Number(inner[1]) : 1, below ? Number(below[1]) : 1];
  };
  const [[k, m, p], [l, n, q]] = [parts(a), parts(b)];
  return surd(fr(k * l, p * q), m * n);
}
