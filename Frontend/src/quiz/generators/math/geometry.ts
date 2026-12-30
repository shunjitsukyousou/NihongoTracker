import { group, INTERVAL, NUMBER, POINT, quiz, VALUE, yes, YES_NO } from '../quiz';
import { below, fr, gcd, INF, interval, isSquare, open, root, rootOf, signed, sum, surd, TRIPLES, type Dice, type Fraction } from '../tools';

const LINE = 'Type the equation.';
const DEGREES = 'Type the angle in degrees.';
export const degrees = (value: number) => [`${value}^\\circ`, value];

/** A line ax+by+c=0 with whole numbers in lowest terms, and with a positive start. */
export function line(a: number, b: number, c: number) {
  const divisor = gcd(gcd(a, b), c) * (a < 0 || (!a && b < 0) ? -1 : 1);
  return `${sum([a / divisor, 'x'], [b / divisor, 'y'], [c / divisor, ''])}=0`;
}

/** (x-2)^2, or x^2 for 0. */
const squared = (letter: string, middle: number) => (middle ? `(${letter}${signed(-middle)})^2` : `${letter}^2`);
export const circle = (x: number, y: number, square: number | Fraction) => `${squared('x', x)}+${squared('y', y)}=${square}`;
const generalCircle = (x: number, y: number, square: number) =>
  `${sum([1, 'x^2'], [1, 'y^2'], [-2 * x, 'x'], [-2 * y, 'y'], [x * x + y * y - square, ''])}=0`;

const place = (d: Dice, size = 6): [number, number] => [d.int(-size, size), d.int(-size, size)];
/** Two points with other values of x and of y. */
function twoPoints(d: Dice, size = 6) {
  const [x1, y1] = place(d, size);
  return { x1, y1, x2: d.pick([1, 2, 3, 4, 5, -1, -2, -3, -4].map((step) => x1 + step)), y2: y1 + d.other(-6, 6) };
}
const SLOPES = [['\\sqrt{3}', 60], ['\\frac{\\sqrt{3}}{3}', 30], ['1', 45], ['-1', 135], ['-\\sqrt{3}', 120], ['-\\frac{\\sqrt{3}}{3}', 150]] as const;

const mirror = (name: string, title: string, about: string, make: (x: number, y: number) => [number, number], note: string) =>
  quiz(name, title, POINT, 'tuple', (d) => {
    const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
    const [a, b] = make(x, y);
    return { q: `Mirror $(${x},${y})$ ${about}`, a: `(${a},${b})`, note };
  }, 16);

export const geometry = group('analytic-geometry', 'Points, lines, and circles', [
  group('quadrants', 'Quadrants and axes', [
    quiz('point-quadrant', 'The quadrant of a point', 'Type 1, 2, 3, or 4.', 'number', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$(${x},${y})$`, a: x > 0 ? (y > 0 ? 1 : 4) : y > 0 ? 2 : 3, note: '1: $(+,+)$, 2: $(-,+)$, 3: $(-,-)$, 4: $(+,-)$' };
    }, 12),
    quiz('point-quadrant-roots', 'With roots and pi', 'Type the quadrant: 1, 2, 3, or 4.', 'number', (d) => {
      const positive = ['\\pi-3', '\\sqrt{2}-1', 'a^2+1', '\\sqrt{5}-2', '2^{-1}'];
      const negative = ['3-\\pi', '1-\\sqrt{3}', '-a^2-1', '2-\\sqrt{5}', '-|a|-1'];
      const [isRight, isUp] = [d.is(), d.is()];
      return { q: `$(${d.pick(isRight ? positive : negative)},\\;${d.pick(isUp ? positive : negative)})$`, a: isRight ? (isUp ? 1 : 4) : isUp ? 2 : 3, note: 'Estimate: $\\sqrt{2}\\approx1.41$, $\\sqrt{3}\\approx1.73$, $\\sqrt{5}\\approx2.24$, and $a^2\\ge0$' };
    }, 25),
    quiz('point-quadrant-scaled', 'After a change of sign', 'Type the quadrant: 1, 2, 3, or 4.', 'number', (d) => {
      const [from, a, b] = [d.int(1, 4), d.pick([2, 3, -1, -2, -3]), d.pick([2, 3, -1, -2, -3])];
      const isRight = (from === 1 || from === 4) === a > 0;
      const isUp = from <= 2 === b > 0;
      return { q: `$(x,y)$ is in quadrant ${from}. Where is $(${sum([a, 'x'])},${sum([b, 'y'])})$?`, a: isRight ? (isUp ? 1 : 4) : isUp ? 2 : 3, note: 'A negative factor changes the sign' };
    }, 20),
    quiz('point-on-axis', 'A point on an axis', POINT, 'tuple', (d) => {
      const [p, k, s, isOnY] = [d.other(-5, 5), d.pick([2, 3, -2, 4]), d.other(-5, 5), d.is()];
      const start = `$A(a${signed(-p)},\\,${sum([k, 'a'], [s, ''])})$ is on the ${isOnY ? 'y' : 'x'}-axis. Find $A$`;
      return { q: start, a: isOnY ? `(0,${k * p + s})` : `(${fr(-s, k).minus(p)},0)`, note: 'On the x-axis $y=0$, and on the y-axis $x=0$' };
    }, 45),
    quiz('distance-to-axis', 'Distance to an axis', NUMBER, 'number', (d) => {
      const [x, y, isX] = [d.other(-9, 9), d.other(-9, 9), d.is()];
      return { q: `The distance of $(${x},${y})$ to the ${isX ? 'x' : 'y'}-axis`, a: Math.abs(isX ? y : x), note: 'To the x-axis it is $|y|$, and to the y-axis $|x|$' };
    }, 12),
  ]),
  group('point-mirrors', 'Mirror a point', [
    mirror('mirror-x', 'At the x-axis', 'at the x-axis', (x, y) => [x, -y], '$(x,y)\\to(x,-y)$'),
    mirror('mirror-y', 'At the y-axis', 'at the y-axis', (x, y) => [-x, y], '$(x,y)\\to(-x,y)$'),
    mirror('mirror-origin', 'At the origin', 'at the origin', (x, y) => [-x, -y], '$(x,y)\\to(-x,-y)$'),
    mirror('mirror-diagonal', 'At the line y = x', 'at the line $y=x$', (x, y) => [y, x], '$(x,y)\\to(y,x)$'),
    mirror('mirror-other-diagonal', 'At the line y = -x', 'at the line $y=-x$', (x, y) => [-y, -x], '$(x,y)\\to(-y,-x)$'),
    quiz('mirror-point', 'At another point', POINT, 'tuple', (d) => {
      const [[x, y], [a, b]] = [place(d), place(d)];
      return { q: `Mirror $(${x},${y})$ at the point $(${a},${b})$`, a: `(${2 * a - x},${2 * b - y})`, note: '$(x,y)\\to(2a-x,2b-y)$' };
    }),
    quiz('mirror-vertical', 'At a line x = a', POINT, 'tuple', (d) => {
      const [[x, y], a, isVertical] = [place(d), d.other(-6, 6), d.is()];
      return { q: `Mirror $(${x},${y})$ at the line $${isVertical ? 'x' : 'y'}=${a}$`, a: isVertical ? `(${2 * a - x},${y})` : `(${x},${2 * a - y})`, note: 'At $x=a$: $(x,y)\\to(2a-x,y)$' };
    }),
  ]),
  group('distance-midpoint', 'Distance and midpoint', [
    quiz('distance', 'Distance between two points', VALUE, 'value', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d);
      return { q: `$(${x1},${y1})$ and $(${x2},${y2})$`, a: root((x1 - x2) ** 2 + (y1 - y2) ** 2), note: '$\\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}$' };
    }, 45),
    quiz('distance-origin', 'Distance to the origin', VALUE, 'value', (d) => {
      const [x, y] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$(${x},${y})$`, a: root(x * x + y * y), note: '$\\sqrt{x^2+y^2}$' };
    }),
    quiz('distance-letters', 'Points with letters', VALUE, 'value', (d) => {
      const [m, n] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `The distance between $(a,b)$ and $(a${signed(m)},\\,b${signed(n)})$`, a: root(m * m + n * n), note: 'The letters cancel' };
    }),
    quiz('distance-parameter', 'Find a coordinate from a distance', 'Type all values of a.', 'list', (d) => {
      const [m, n, r] = d.pick(TRIPLES.slice(0, 2));
      const [x, y, s] = [d.int(-6, 6), d.int(-6, 6), d.sign()];
      return { q: `$A(${x},${y})$, $B(a,${y + s * n})$, and $|AB|=${r}$`, a: `${x - m},\\,${x + m}`, note: 'Square both sides. There are two values' };
    }, 60),
    quiz('midpoint', 'Midpoint', POINT, 'tuple', (d) => {
      const [[x1, y1], [x2, y2]] = [place(d, 9), place(d, 9)];
      return { q: `The midpoint of $(${x1},${y1})$ and $(${x2},${y2})$`, a: `\\left(${fr(x1 + x2, 2)},${fr(y1 + y2, 2)}\\right)`, note: '$\\left(\\frac{x_1+x_2}{2},\\frac{y_1+y_2}{2}\\right)$' };
    }),
    quiz('midpoint-other-end', 'The other end of a segment', POINT, 'tuple', (d) => {
      const [[x, y], [a, b]] = [place(d), place(d)];
      return { q: `$M(${a},${b})$ is the midpoint of $AB$, and $A(${x},${y})$. Find $B$`, a: `(${2 * a - x},${2 * b - y})`, note: '$B=2M-A$' };
    }),
  ]),
  group('slopes', 'Slope and angle', [
    quiz('slope-points', 'Slope from two points', NUMBER, 'number', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d);
      return { q: `The slope through $(${x1},${y1})$ and $(${x2},${y2})$`, a: fr(y2 - y1, x2 - x1), note: '$k=\\frac{y_2-y_1}{x_2-x_1}$' };
    }),
    quiz('slope-general', 'Slope from ax+by+c=0', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.other(-7, 7), d.other(-7, 7), d.other(-9, 9)];
      return { q: `The slope of $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$`, a: fr(-a, b), note: '$k=-\\frac{a}{b}$' };
    }, 16),
    quiz('slope-from-angle', 'Slope from the angle', VALUE, 'value', (d) => {
      const [slope, angle] = d.pick([...SLOPES, ['0', 0]] as const);
      return { q: `A line has the angle $${angle}^\\circ$ with the x-axis. Find its slope`, a: slope, note: '$k=\\tan\\alpha$' };
    }, 16),
    quiz('angle-from-slope', 'Angle from the slope', DEGREES, 'number', (d) => {
      const [slope, angle] = d.pick([...SLOPES, ['0', 0]] as const);
      return { q: `A line has the slope $${slope}$. Find its angle with the x-axis`, a: degrees(angle), note: '$k=\\tan\\alpha$ with $0^\\circ\\le\\alpha<180^\\circ$' };
    }, 16),
    quiz('angle-from-equation', 'Angle from the equation', DEGREES, 'number', (d) => {
      const [slope, angle] = d.pick(SLOPES);
      const front = slope === '1' ? '' : slope === '-1' ? '-' : slope;
      return { q: `The angle of $y=${front}x${signed(d.other(-9, 9))}$ with the x-axis`, a: degrees(angle), note: 'Read the slope, then $k=\\tan\\alpha$' };
    }, 16),
    quiz('slope-parameter', 'Three points on one line', 'Type a.', 'number', (d) => {
      const [[x, y], k, m, n] = [place(d, 4), d.other(-3, 3), d.other(-4, 4), d.int(5, 7)];
      return { q: `$(${x},${y})$, $(${x + m},${y + k * m})$, and $(${x + n},a)$ are on one line`, a: y + k * n, note: 'The slopes are equal' };
    }, 60),
  ]),
  group('line-equations', 'Equation of a line', [
    quiz('line-point-slope', 'From a point and the slope', LINE, 'value', (d) => {
      const [[x, y], k] = [place(d), fr(d.other(-5, 5), d.int(1, 3))];
      return { q: `The line through $(${x},${y})$ with the slope $${k}$`, a: line(k.n, -k.d, k.d * y - k.n * x), note: '$y-y_0=k(x-x_0)$' };
    }, 45),
    quiz('line-two-points', 'From two points', LINE, 'value', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d);
      return { q: `The line through $(${x1},${y1})$ and $(${x2},${y2})$`, a: line(y2 - y1, x1 - x2, (x2 - x1) * y1 - (y2 - y1) * x1), note: '$k=\\frac{y_2-y_1}{x_2-x_1}$, then $y-y_1=k(x-x_1)$' };
    }, 75),
    quiz('line-slope-intercept', 'From the slope and the y-intercept', LINE, 'value', (d) => {
      const [k, b] = [fr(d.other(-5, 5), d.int(1, 3)), d.other(-9, 9)];
      return { q: `The line with the slope $${k}$ and the y-intercept $${b}$`, a: `y=${sum([k, 'x'], [b, ''])}`, note: '$y=kx+b$' };
    }, 20),
    quiz('line-intercepts', 'From both intercepts', LINE, 'value', (d) => {
      const [a, b] = [d.other(-7, 7), d.other(-7, 7)];
      return { q: `The line with the x-intercept $${a}$ and the y-intercept $${b}$`, a: line(b, a, -a * b), note: '$\\frac{x}{a}+\\frac{y}{b}=1$' };
    }, 45),
    quiz('line-angle-point', 'From an angle and a point', LINE, 'value', (d) => {
      const [[x, y], k] = [place(d), d.sign()];
      return { q: `The line through $(${x},${y})$ with the angle $${k > 0 ? 45 : 135}^\\circ$ to the x-axis`, a: line(k, -1, y - k * x), note: '$k=\\tan\\alpha$' };
    }, 45),
    quiz('line-parallel', 'Parallel through a point', LINE, 'value', (d) => {
      const [[x, y], a, b, c] = [place(d), d.int(1, 4), d.other(-4, 4), d.other(-9, 9)];
      return { q: `The line through $(${x},${y})$ parallel to $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$`, a: line(a, b, -a * x - b * y), note: 'Keep $ax+by$ and change only the number' };
    }, 45),
    quiz('line-perpendicular', 'Perpendicular through a point', LINE, 'value', (d) => {
      const [[x, y], a, b, c] = [place(d), d.int(1, 4), d.other(-4, 4), d.other(-9, 9)];
      return { q: `The line through $(${x},${y})$ perpendicular to $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$`, a: line(b, -a, a * y - b * x), note: '$ax+by+c=0$ is perpendicular to $bx-ay+m=0$' };
    }, 60),
    quiz('line-bisector', 'Perpendicular bisector', LINE, 'value', (d) => {
      const { x1, y1, x2, y2 } = twoPoints(d, 5);
      return { q: `The perpendicular bisector of $(${x1},${y1})$ and $(${x2},${y2})$`, a: line(2 * (x2 - x1), 2 * (y2 - y1), x1 ** 2 + y1 ** 2 - x2 ** 2 - y2 ** 2), note: 'Through the midpoint, with the slope $-\\frac{1}{k}$' };
    }, 100),
    quiz('intercept-x', 'x-intercept', 'Type x.', 'number', (d) => {
      const [a, b, c] = [d.other(-6, 6), d.other(-6, 6), d.other(-12, 12)];
      return { q: `Where does $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ cross the x-axis?`, a: fr(-c, a), note: 'Set $y=0$' };
    }, 20),
    quiz('intercept-y', 'y-intercept', 'Type y.', 'number', (d) => {
      const [a, b, c] = [d.other(-6, 6), d.other(-6, 6), d.other(-12, 12)];
      return { q: `Where does $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ cross the y-axis?`, a: fr(-c, b), note: 'Set $x=0$' };
    }, 20),
  ]),
  group('line-relations', 'Two lines', [
    quiz('lines-intersection', 'Intersection', POINT, 'tuple', (d) => {
      const [[x, y], a, b] = [place(d), d.int(1, 3), d.other(-3, 3)];
      for (;;) {
        const [m, n] = [d.int(1, 3), d.other(-3, 3)];
        if (a * n - b * m) return { q: `$${sum([a, 'x'], [b, 'y'], [-a * x - b * y, ''])}=0$ and $${sum([m, 'x'], [n, 'y'], [-m * x - n * y, ''])}=0$`, a: `(${x},${y})` };
      }
    }, 90),
    quiz('lines-concurrent', 'Three lines through one point', 'Type a.', 'number', (d) => {
      const [x, y, a, b] = [d.other(-4, 4), d.other(-6, 6), d.other(-5, 5), d.pick([1, -1, 2, -2])];
      return { q: `$x+y=${x + y}$, $x-y=${x - y}$, and $ax${signed(b)}y=${a * x + b * y}$ meet in one point`.replace(/([+-])1y/, '$1y'), a, note: 'Find the point of the first two lines, and put it into the third' };
    }, 75),
    quiz('perpendicular-slope', 'Slope of a perpendicular line', NUMBER, 'number', (d) => {
      const k = fr(d.other(-7, 7), d.int(1, 5));
      return { q: `A line has the slope $${k}$. Find the slope of a perpendicular line`, a: fr(-1).over(k), note: '$k_1k_2=-1$' };
    }, 12),
    quiz('parallel-parameter', 'Parameter for parallel lines', 'Type a.', 'number', (d) => {
      const [b, m, n] = [d.other(-4, 4), d.other(-5, 5), d.other(-4, 4)];
      return { q: `$ax${signed(b)}y+${d.int(11, 19)}=0$ is parallel to $${sum([m, 'x'], [n, 'y'], [1, ''])}=0$`.replace(/([+-])1y/, '$1y'), a: fr(m * b, n), note: '$\\frac{a_1}{a_2}=\\frac{b_1}{b_2}\\ne\\frac{c_1}{c_2}$' };
    }),
    quiz('perpendicular-parameter', 'Parameter for perpendicular lines', 'Type a.', 'number', (d) => {
      const [b, m, n] = [d.other(-4, 4), d.other(-5, 5), d.other(-4, 4)];
      return { q: `$ax${signed(b)}y+${d.int(1, 9)}=0$ is perpendicular to $${sum([m, 'x'], [n, 'y'], [1, ''])}=0$`.replace(/([+-])1y/, '$1y'), a: fr(-b * n, m), note: '$a_1a_2+b_1b_2=0$' };
    }),
    quiz('lines-relation', 'Parallel, perpendicular, or neither', 'Type parallel, perpendicular, or neither.', 'word', (d) => {
      const [a, b, c, kind] = [d.int(1, 5), d.other(-5, 5), d.other(-9, 9), d.int(0, 2)];
      const k = d.pick([1, 2, -1]);
      const [m, n] = kind === 0 ? [a * k, b * k] : kind === 1 ? [b * k, -a * k] : [a, -b];
      const isParallel = a * n === b * m;
      const isPerpendicular = a * m + b * n === 0;
      return {
        q: `$${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ and $${sum([m, 'x'], [n, 'y'], [d.int(20, 29), ''])}=0$`,
        a: isParallel ? ['parallel', 'par'] : isPerpendicular ? ['perpendicular', 'perp'] : ['neither', 'n'], note: 'Parallel: $a_1b_2=a_2b_1$. Perpendicular: $a_1a_2+b_1b_2=0$',
      };
    }, 25),
    quiz('point-line-distance', 'Distance from a point to a line', VALUE, 'value', (d) => {
      const [[x, y], [a, b], c] = [place(d), d.pick([[3, 4], [4, -3], [1, 1], [1, -1], [5, 12], [1, 2], [2, -1], [1, -3]]), d.other(-9, 9)];
      const [top, square] = [Math.abs(a * x + b * y + c), a * a + b * b];
      return { q: `$(${x},${y})$ and $${sum([a, 'x'], [b, 'y'], [c, ''])}=0$`, a: isSquare(square) ? fr(top, Math.sqrt(square)) : surd(fr(top, square), square), note: '$\\frac{|ax_0+by_0+c|}{\\sqrt{a^2+b^2}}$' };
    }, 60),
    quiz('parallel-distance', 'Distance between parallel lines', VALUE, 'value', (d) => {
      const [[a, b], c] = [d.pick([[3, 4], [4, -3], [1, 1], [1, -1], [5, 12], [1, 2]]), d.other(-9, 9)];
      const other = d.other(-9, 9, c);
      const [top, square] = [Math.abs(c - other), a * a + b * b];
      return { q: `$${sum([a, 'x'], [b, 'y'], [c, ''])}=0$ and $${sum([a, 'x'], [b, 'y'], [other, ''])}=0$`, a: isSquare(square) ? fr(top, Math.sqrt(square)) : surd(fr(top, square), square), note: '$\\frac{|c_1-c_2|}{\\sqrt{a^2+b^2}}$' };
    }, 45),
  ]),
  group('circles', 'Circles', [
    quiz('circle-center', 'Center from the equation', POINT, 'tuple', (d) => {
      const [x, y] = [d.other(-9, 9), d.int(-9, 9)];
      return { q: `$${circle(x, y, d.int(1, 30))}$`, a: `(${x},${y})`, note: '$(x-a)^2+(y-b)^2=r^2$ has the center $(a,b)$' };
    }, 16),
    quiz('circle-radius', 'Radius from the equation', VALUE, 'value', (d) => {
      const square = d.is() ? d.int(1, 10) ** 2 : d.int(2, 40);
      return { q: `$${circle(d.int(-9, 9), d.int(-9, 9), square)}$`, a: root(square), note: 'The right side is $r^2$' };
    }, 16),
    quiz('circle-write', 'Equation from center and radius', LINE, 'value', (d) => {
      const [[x, y], r] = [place(d), d.int(1, 9)];
      return { q: `Center $(${x},${y})$, radius ${r}`, a: circle(x, y, r * r), note: '$(x-a)^2+(y-b)^2=r^2$' };
    }, 45),
    quiz('circle-through', 'Equation from center and a point', LINE, 'value', (d) => {
      const [[x, y], m, n] = [place(d, 5), d.int(-4, 4), d.other(-4, 4)];
      return { q: `Center $(${x},${y})$, through $(${x + m},${y + n})$`, a: circle(x, y, m * m + n * n), note: '$r^2$ is the square of the distance' };
    }, 60),
    quiz('circle-diameter', 'Equation from a diameter', LINE, 'value', (d) => {
      const [[x, y], m, n] = [place(d, 4), d.int(-4, 4), d.other(-4, 4)];
      return { q: `The circle with a diameter from $(${x - m},${y - n})$ to $(${x + m},${y + n})$`, a: circle(x, y, m * m + n * n), note: 'The center is the midpoint' };
    }, 75),
    quiz('circle-general-center', 'Center from the general form', POINT, 'tuple', (d) => {
      const [x, y] = [d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${generalCircle(x, y, d.int(1, 20))}$`, a: `(${x},${y})`, note: '$x^2+y^2+Dx+Ey+F=0$ has the center $\\left(-\\frac{D}{2},-\\frac{E}{2}\\right)$' };
    }),
    quiz('circle-general-radius', 'Radius from the general form', VALUE, 'value', (d) => {
      const [x, y, square] = [d.int(-5, 5), d.other(-5, 5), d.is() ? d.int(1, 6) ** 2 : d.int(2, 20)];
      return { q: `$${generalCircle(x, y, square)}$`, a: root(square), note: '$r=\\frac{1}{2}\\sqrt{D^2+E^2-4F}$' };
    }, 60),
    quiz('circle-exists', 'Is it a circle', YES_NO, 'word', (d) => {
      const [x, y, square] = [d.int(-4, 4), d.other(-4, 4), d.pick([-6, -3, -1, 0, 1, 2, 4, 7])];
      return { q: `Is $${generalCircle(x, y, square)}$ a circle?`, a: yes(square > 0), note: 'It needs $D^2+E^2-4F>0$' };
    }, 45),
    quiz('circle-parameter', 'When it is a circle', INTERVAL, 'set', (d) => {
      const [x, y] = [d.other(-5, 5), d.int(-5, 5)];
      return { q: `$${sum([1, 'x^2'], [1, 'y^2'], [-2 * x, 'x'], [-2 * y, 'y'], [1, 'm'])}=0$ is a circle. Which values can $m$ have?`, a: below(x * x + y * y), note: 'It needs $D^2+E^2-4F>0$' };
    }, 45),
    quiz('point-in-circle', 'A point and a circle', 'Type in, on, or out.', 'word', (d) => {
      const [[x, y], m, n] = [place(d, 5), d.int(-4, 4), d.other(-4, 4)];
      const difference = d.pick([-2, -1, 0, 0, 1, 3]);
      const square = Math.max(1, m * m + n * n + difference);
      const text = m * m + n * n < square ? ['in', 'inside'] : m * m + n * n > square ? ['out', 'outside'] : ['on'];
      return { q: `Where is $(${x + m},${y + n})$ for $${circle(x, y, square)}$?`, a: text, note: 'Compare the square of the distance with $r^2$' };
    }),
    quiz('line-circle', 'A line and a circle', 'Type the number of common points.', 'number', (d) => {
      const [[a, b, r], c] = [d.pick([[3, 4, 5], [4, -3, 5]]), d.int(1, 4)];
      const far = d.pick([-1, 0, 0, 1]);
      return { q: `$${sum([a, 'x'], [b, 'y'], [r * (c + far) * d.sign(), ''])}=0$ and $x^2+y^2=${c * c}$`, a: 1 - far, note: 'Compare the distance of the center to the line with $r$' };
    }, 45),
    quiz('chord-length', 'Length of a chord', VALUE, 'value', (d) => {
      const [distance, half] = [d.int(1, 4), d.int(1, 5)];
      return { q: `The chord that $${d.is() ? 'x' : 'y'}=${distance * d.sign()}$ cuts from $x^2+y^2=${distance ** 2 + half ** 2}$`, a: 2 * half, note: '$2\\sqrt{r^2-d^2}$' };
    }),
    quiz('tangent-at-point', 'Tangent at a point of the circle', LINE, 'value', (d) => {
      const [m, n, r] = d.pick(TRIPLES.slice(0, 2));
      const [x, y] = [m * d.sign(), n * d.sign()];
      return { q: `The tangent of $x^2+y^2=${r * r}$ at $(${x},${y})$`, a: line(x, y, -r * r), note: '$x_0x+y_0y=r^2$' };
    }, 45),
  ]),
]);

/** (x^2)/a + (y^2)/b = 1, or with a minus. */
const over = (letter: string, square: number) => (square === 1 ? `${letter}^2` : `\\frac{${letter}^2}{${square}}`);
const ellipse = (x: number, y: number) => `${over('x', x)}+${over('y', y)}=1`;
const hyperbola = (real: number, imaginary: number, isX: boolean) =>
  isX ? `${over('x', real)}-${over('y', imaginary)}=1` : `${over('y', real)}-${over('x', imaginary)}=1`;

/** The squares of the half axes and of c, with the long axis on x or y. */
function anyEllipse(d: Dice) {
  const [a2, b2] = d.pick([[25, 9], [25, 16], [9, 4], [9, 5], [16, 7], [16, 12], [4, 3], [4, 1], [12, 3], [8, 4], [10, 6], [20, 4], [6, 2], [9, 8], [36, 20], [49, 24]]);
  const isX = d.is();
  return { a2, b2, c2: a2 - b2, isX, text: isX ? ellipse(a2, b2) : ellipse(b2, a2) };
}
function anyHyperbola(d: Dice) {
  const [a2, b2] = d.pick([[9, 16], [16, 9], [4, 5], [1, 3], [3, 1], [4, 12], [25, 16], [9, 3], [16, 7], [4, 9], [1, 1], [5, 4], [8, 8], [25, 144]]);
  const isX = d.is(0.6);
  return { a2, b2, c2: a2 + b2, isX, text: hyperbola(a2, b2, isX) };
}
/** Both points on the axis at this distance. */
const onAxis = (distance: string, isX: boolean) => (isX ? `(\\pm${distance},0)` : `(0,\\pm${distance})`);
const POINTS = 'Type both points. You can use ±, as (±3,0).';
const TWO_FOCI = '$F_1$ and $F_2$ are the foci of';

const ellipseWith = (d: Dice) => d.pick([[4, 1, 2], [9, 1, 3], [9, 4, 3], [16, 1, 4], [16, 4, 4], [16, 9, 4], [25, 9, 5], [25, 16, 5], [25, 4, 5], [36, 4, 6], [36, 16, 6]]);

export const conics = group('conics', 'Conics', [
  group('ellipse', 'Ellipse', [
    quiz('ellipse-axis', 'Which axis is the long one', 'Type x or y.', 'word', (d) => {
      const { isX, text } = anyEllipse(d);
      return { q: `$${text}$`, a: isX ? ['x'] : ['y'], note: 'The larger number below shows the long axis' };
    }, 10),
    quiz('ellipse-c', 'Half the distance of the foci', 'Type c.', 'value', (d) => {
      const { c2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: root(c2), note: '$c^2=a^2-b^2$' };
    }, 20),
    quiz('ellipse-foci', 'Foci', POINTS, 'list', (d) => {
      const { c2, isX, text } = anyEllipse(d);
      return { q: `$${text}$`, a: onAxis(root(c2), isX), note: '$c^2=a^2-b^2$, on the long axis' };
    }),
    quiz('ellipse-vertices', 'Ends of the long axis', POINTS, 'list', (d) => {
      const { a2, isX, text } = anyEllipse(d);
      return { q: `$${text}$`, a: onAxis(root(a2), isX), note: '$(\\pm a,0)$ or $(0,\\pm a)$' };
    }, 20),
    quiz('ellipse-long', 'Length of the long axis', VALUE, 'value', (d) => {
      const { a2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: surd(2, a2), note: 'The long axis is $2a$, not $a$' };
    }, 16),
    quiz('ellipse-short', 'Length of the short axis', VALUE, 'value', (d) => {
      const { b2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: surd(2, b2), note: 'The short axis is $2b$, not $b$' };
    }, 16),
    quiz('ellipse-eccentricity', 'Eccentricity', VALUE, 'value', (d) => {
      const { a2, c2, text } = anyEllipse(d);
      return { q: `$${text}$`, a: rootOf(fr(c2, a2)), note: '$e=\\frac{c}{a}=\\sqrt{1-\\frac{b^2}{a^2}}$' };
    }),
    quiz('ellipse-sum', 'Sum of the distances to the foci', VALUE, 'value', (d) => {
      const { a2, text } = anyEllipse(d);
      return { q: `${TWO_FOCI} $${text}$, and $P$ is on it. Find $|PF_1|+|PF_2|$`, a: surd(2, a2), note: '$|PF_1|+|PF_2|=2a$' };
    }, 20),
    quiz('ellipse-other-distance', 'The distance to the other focus', NUMBER, 'number', (d) => {
      const [a2, c2, a] = ellipseWith(d);
      const near = d.int(a - Math.floor(Math.sqrt(c2)), a);
      return { q: `${TWO_FOCI} $${ellipse(a2, a2 - c2)}$, $P$ is on it, and $|PF_1|=${near}$. Find $|PF_2|$`, a: 2 * a - near, note: '$|PF_1|+|PF_2|=2a$' };
    }, 20),
    quiz('ellipse-perimeter', 'Perimeter of the triangle with the foci', VALUE, 'value', (d) => {
      const [a2, c2, a] = ellipseWith(d);
      return { q: `${TWO_FOCI} $${ellipse(a2, a2 - c2)}$, and $P$ is on it. Find the perimeter of $PF_1F_2$`, a: 2 * a + 2 * Math.sqrt(c2), note: '$2a+2c$' };
    }),
    quiz('ellipse-chord', 'Perimeter with a chord through a focus', VALUE, 'value', (d) => {
      const { a2, text } = anyEllipse(d);
      return { q: `${TWO_FOCI} $${text}$. A line through $F_1$ meets it at $A$ and $B$. Find the perimeter of $ABF_2$`, a: surd(4, a2), note: '$4a$, because $A$ and $B$ each give $2a$' };
    }),
    quiz('ellipse-write', 'Equation from the axes', LINE, 'value', (d) => {
      const [b, a] = d.several(2, 1, 8);
      const isX = d.is();
      return { q: `Center at the origin, long axis ${2 * a} on the ${isX ? 'x' : 'y'}-axis, short axis ${2 * b}`, a: isX ? ellipse(a * a, b * b) : ellipse(b * b, a * a), note: 'Take half of each axis, then square it' };
    }, 45),
    quiz('ellipse-write-foci', 'Equation from the foci and the long axis', LINE, 'value', (d) => {
      const [[a2, c2, a], isX] = [ellipseWith(d), d.is()];
      return { q: `Foci $${onAxis(`${Math.sqrt(c2)}`, isX)}$, long axis ${2 * a}`, a: isX ? ellipse(a2, a2 - c2) : ellipse(a2 - c2, a2), note: '$b^2=a^2-c^2$' };
    }, 60),
    quiz('ellipse-write-e', 'Equation from a focus and the eccentricity', LINE, 'value', (d) => {
      const [[a2, c2, a], isX] = [ellipseWith(d), d.is()];
      const c = Math.sqrt(c2);
      return { q: `Center at the origin, a focus $${isX ? `(${c},0)` : `(0,${c})`}$, and $e=${fr(c, a)}$`, a: isX ? ellipse(a2, a2 - c2) : ellipse(a2 - c2, a2), note: '$a=\\frac{c}{e}$, then $b^2=a^2-c^2$' };
    }, 75),
    quiz('ellipse-same-foci', 'Equation with the foci of another one', LINE, 'value', (d) => {
      const { b2, c2, isX, text } = anyEllipse(d);
      const b = d.pick([1, 2, 3, 4, 5].filter((value) => value * value !== b2));
      return { q: `The ellipse with the foci of $${text}$ and the short axis ${2 * b}`, a: isX ? ellipse(b * b + c2, b * b) : ellipse(b * b, b * b + c2), note: '$c$ stays, and $a^2=b^2+c^2$' };
    }, 75),
  ]),
  group('hyperbola', 'Hyperbola', [
    quiz('hyperbola-axis', 'The axis with the foci', 'Type x or y.', 'word', (d) => {
      const { isX, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: isX ? ['x'] : ['y'], note: 'The positive term shows the axis, not the larger number' };
    }, 10),
    quiz('hyperbola-c', 'Half the distance of the foci', 'Type c.', 'value', (d) => {
      const { c2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: root(c2), note: '$c^2=a^2+b^2$' };
    }, 20),
    quiz('hyperbola-foci', 'Foci', POINTS, 'list', (d) => {
      const { c2, isX, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: onAxis(root(c2), isX), note: '$c^2=a^2+b^2$, on the axis of the positive term' };
    }),
    quiz('hyperbola-focal', 'Distance of the foci', VALUE, 'value', (d) => {
      const { c2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: surd(2, c2), note: '$2c$ with $c^2=a^2+b^2$' };
    }, 20),
    quiz('hyperbola-real', 'Length of the real axis', VALUE, 'value', (d) => {
      const { a2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: surd(2, a2), note: '$2a$, and $a^2$ is below the positive term' };
    }, 16),
    quiz('hyperbola-imaginary', 'Length of the imaginary axis', VALUE, 'value', (d) => {
      const { b2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: surd(2, b2), note: '$2b$, and $b^2$ is below the negative term' };
    }, 16),
    quiz('hyperbola-eccentricity', 'Eccentricity', VALUE, 'value', (d) => {
      const { a2, c2, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: rootOf(fr(c2, a2)), note: '$e=\\frac{c}{a}=\\sqrt{1+\\frac{b^2}{a^2}}$' };
    }),
    quiz('hyperbola-asymptote', 'Asymptotes', 'Type the positive slope.', 'value', (d) => {
      const { a2, b2, isX, text } = anyHyperbola(d);
      return { q: `$${text}$`, a: rootOf(isX ? fr(b2, a2) : fr(a2, b2)), note: '$y=\\pm\\frac{b}{a}x$ on the x-axis, and $y=\\pm\\frac{a}{b}x$ on the y-axis' };
    }),
    quiz('hyperbola-difference', 'Difference of the distances to the foci', VALUE, 'value', (d) => {
      const { a2, text } = anyHyperbola(d);
      return { q: `${TWO_FOCI} $${text}$, and $P$ is on it. Find $\\left||PF_1|-|PF_2|\\right|$`, a: surd(2, a2), note: '$2a$' };
    }, 20),
    quiz('hyperbola-write', 'Equation from the foci and the real axis', LINE, 'value', (d) => {
      const [a, isX] = [d.int(1, 5), d.is()];
      const c = a + d.int(1, 4);
      return { q: `Foci $${onAxis(`${c}`, isX)}$, real axis ${2 * a}`, a: hyperbola(a * a, c * c - a * a, isX), note: '$b^2=c^2-a^2$' };
    }, 60),
  ]),
  group('parabola', 'Parabola', [
    quiz('parabola-focus', 'Focus from y^2=kx', POINT, 'tuple', (d) => {
      const [k, isX] = [d.other(-24, 24), d.is()];
      return { q: `The focus of $${isX ? 'y' : 'x'}^2=${sum([k, isX ? 'x' : 'y'])}$`, a: isX ? `\\left(${fr(k, 4)},0\\right)` : `\\left(0,${fr(k, 4)}\\right)`, note: '$y^2=2px$ has the focus $\\left(\\frac{p}{2},0\\right)$: a quarter of the factor' };
    }, 20),
    quiz('parabola-directrix', 'Directrix from y^2=kx', LINE, 'value', (d) => {
      const [k, isX] = [d.other(-24, 24), d.is()];
      return { q: `The directrix of $${isX ? 'y' : 'x'}^2=${sum([k, isX ? 'x' : 'y'])}$`, a: `${isX ? 'x' : 'y'}=${fr(-k, 4)}`, note: '$y^2=2px$ has the directrix $x=-\\frac{p}{2}$' };
    }, 20),
    quiz('parabola-graph-focus', 'Focus from y=ax^2', POINT, 'tuple', (d) => {
      const a = d.is() ? fr(d.other(-6, 6)) : fr(d.sign(), d.int(2, 12));
      return { q: `The focus of $y=${sum([a, 'x^2'])}$`, a: `\\left(0,${fr(a.d, 4 * a.n)}\\right)`, note: 'Write it as $x^2=\\frac{1}{a}y$ first. The focus is $\\left(0,\\frac{1}{4a}\\right)$' };
    }),
    quiz('parabola-graph-directrix', 'Directrix from y=ax^2', LINE, 'value', (d) => {
      const a = d.is() ? fr(d.other(-6, 6)) : fr(d.sign(), d.int(2, 12));
      return { q: `The directrix of $y=${sum([a, 'x^2'])}$`, a: `y=${fr(-a.d, 4 * a.n)}`, note: 'Write it as $x^2=\\frac{1}{a}y$ first. The directrix is $y=-\\frac{1}{4a}$' };
    }),
    quiz('parabola-through', 'Parameter from a point', 'Type p.', 'number', (d) => {
      const [x, y] = [d.int(1, 6), d.other(-8, 8)];
      return { q: `$y^2=2px$ goes through $(${x},${y})$. Find $p$`, a: fr(y * y, 2 * x), note: 'Put the point into the equation' };
    }, 20),
    quiz('parabola-radius', 'Distance of a point to the focus', NUMBER, 'number', (d) => {
      const [k, value, isX] = [d.int(1, 12) * 2, d.int(1, 9), d.is()];
      return { q: `$P$ is on $${isX ? 'y' : 'x'}^2=${k}${isX ? 'x' : 'y'}$ and has $${isX ? 'x' : 'y'}=${value}$. Find $|PF|$`, a: fr(k, 4).plus(value), note: '$|PF|=x_0+\\frac{p}{2}$, the distance to the directrix' };
    }),
    quiz('parabola-radius-back', 'Point from the distance to the focus', NUMBER, 'number', (d) => {
      const [k, value, isX] = [d.int(1, 8) * 4, d.int(1, 9), d.is()];
      const letter = isX ? 'x' : 'y';
      return { q: `$P$ is on $${isX ? 'y' : 'x'}^2=${k}${letter}$ and $|PF|=${k / 4 + value}$. Find $${letter}$ of $P$`, a: value, note: '$x_0=|PF|-\\frac{p}{2}$' };
    }),
    quiz('parabola-write', 'Equation from the focus', LINE, 'value', (d) => {
      const [p, isX] = [fr(d.other(-12, 12), d.pick([1, 1, 2])), d.is()];
      return { q: `The parabola with the vertex at the origin and the focus $${isX ? `\\left(${p},0\\right)` : `\\left(0,${p}\\right)`}$`, a: `${isX ? 'y' : 'x'}^2=${sum([p.times(4), isX ? 'x' : 'y'])}`, note: '$y^2=2px$ with the focus $\\left(\\frac{p}{2},0\\right)$' };
    }, 45),
    quiz('parabola-chord', 'Chord through the focus', NUMBER, 'number', (d) => {
      const [k, total] = [d.int(1, 6) * 2, d.int(5, 15)];
      return { q: `A line through the focus of $y^2=${k}x$ meets it at $A$ and $B$, and $x_A+x_B=${total}$. Find $|AB|$`, a: fr(k, 2).plus(total), note: '$|AB|=x_A+x_B+p$' };
    }),
  ]),
  group('conic-types', 'Which conic it is', [
    quiz('conic-type', 'From mx^2+ny^2=1', 'Type circle, ellipse, or hyperbola.', 'word', (d) => {
      const [m, kind] = [d.int(1, 9), d.int(0, 2)];
      const n = kind === 0 ? m : kind === 1 ? d.other(1, 9, m) : -d.int(1, 9);
      const isTurned = d.is() && kind === 2;
      return { q: `$${isTurned ? sum([n, 'x^2'], [m, 'y^2']) : sum([m, 'x^2'], [n, 'y^2'])}=1$`, a: [['circle', 'c'], ['ellipse', 'e'], ['hyperbola', 'h']][kind], note: 'Equal: circle. Both positive: ellipse. Different signs: hyperbola' };
    }, 12),
    quiz('conic-foci-axis', 'The axis with the foci of mx^2+ny^2=1', 'Type x or y.', 'word', (d) => {
      const [m, isHyperbola] = [d.int(1, 9), d.is()];
      const n = isHyperbola ? -d.int(1, 9) : d.other(1, 9, m);
      const isTurned = d.is();
      const [x, y] = isTurned ? [n, m] : [m, n];
      const isX = isHyperbola ? x > 0 : x < y;
      return { q: `$${sum([x, 'x^2'], [y, 'y^2'])}=1$`, a: isX ? ['x'] : ['y'], note: 'Write it as $\\frac{x^2}{1/m}+\\frac{y^2}{1/n}=1$ first' };
    }, 25),
    quiz('hyperbola-parameter', 'When it is a hyperbola', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      return { q: `$\\frac{x^2}{k${p ? signed(-p) : ''}}+\\frac{y^2}{${q || ''}-k}=1$ is a hyperbola. Which values can $k$ have?`, a: `${below(p)}\\cup${open(q, INF)}`, note: 'The two numbers below have different signs' };
    }, 60),
    quiz('ellipse-parameter', 'When it is an ellipse', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      const middle = fr(p + q, 2);
      return { q: `$\\frac{x^2}{k${p ? signed(-p) : ''}}+\\frac{y^2}{${q || ''}-k}=1$ is an ellipse and no circle. Which values can $k$ have?`, a: `${open(p, middle)}\\cup${open(middle, q)}`, note: 'Both numbers below are positive and not equal' };
    }, 75),
    quiz('ellipse-axis-parameter', 'When the foci are on the x-axis', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -7, 7);
      return { q: `$\\frac{x^2}{k${p ? signed(-p) : ''}}+\\frac{y^2}{${q || ''}-k}=1$ is an ellipse with its foci on the x-axis. Which values can $k$ have?`, a: interval(fr(p + q, 2), q, false, false), note: 'The number below $x^2$ is the larger one, and both are positive' };
    }, 75),
  ]),
]);
