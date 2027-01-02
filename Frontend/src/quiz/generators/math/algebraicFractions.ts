import { group, NUMBER, quiz } from '../quiz';
import { fr, gcd, poly, sum, type Dice } from '../tools';
import { power, system } from './write';

/** Work with algebraic fractions, the equations with them, and the linear systems without exactly one solution. */

const REDUCED = '化简为一个最简分式或整式。';
const SOLUTIONS = '输入所有实数解，没有解时输入“无”（也可输入 none）。';
const NONE = '\\varnothing';

const over = (top: string | number, below: string | number) => `\\frac{${top}}{${below}}`;
/** x+a, or x for 0. */
const plus = (a: number) => sum([1, 'x'], [a, '']);
/** (x+a), or x for 0. */
const factor = (a: number) => (a ? `(${plus(a)})` : 'x');
/** (x+a)(x+b) as a polynomial. */
const product = (a: number, b: number) => poly([1, a + b, a * b]);
/** A number over another one and a factor: 3/(2(x+1)). */
const share = (n: number, d: number, a: number) => {
  const { n: top, d: below } = fr(n, d);
  return `${top < 0 ? '-' : ''}${over(Math.abs(top), below === 1 ? plus(a) : `${below}${factor(a)}`)}`;
};
/** Different numbers in no order. */
const different = (d: Dice, count: number, size = 6) => d.shuffled(d.several(count, -size, size));
const monomial = (factorOfIt: number, ...powers: [string, number][]) => {
  const letters = powers.filter(([, n]) => n).map(([letter, n]) => power(letter, n)).join('');
  return factorOfIt === 1 && letters ? letters : `${factorOfIt}${letters}`;
};

export const fractionOperations = group('fraction-operations', '分式的运算', [
  quiz('fraction-monomials', '单项式的分式相乘', REDUCED, 'reduced', (d) => {
    const [{ n: a, d: b }, { n: c, d: e }] = [fr(d.int(1, 9), d.int(2, 9)), fr(d.int(1, 9), d.int(2, 9))];
    const [m, n, p, q] = [d.int(1, 4), d.int(1, 4), d.int(1, 4), d.int(1, 4)];
    const [x, y, isQuotient] = [m - q, p - n, d.is()];
    const size = fr(a * c, b * e);
    const second = isQuotient ? over(monomial(e, ['x', q]), monomial(c, ['y', p])) : over(monomial(c, ['y', p]), monomial(e, ['x', q]));
    const below = monomial(size.d, ['x', Math.max(-x, 0)], ['y', Math.max(-y, 0)]);
    const top = monomial(size.n, ['x', Math.max(x, 0)], ['y', Math.max(y, 0)]);
    return { q: `$${over(monomial(a, ['x', m]), monomial(b, ['y', n]))}${isQuotient ? '\\div' : '\\cdot'}${second}$`, a: below === '1' ? top : over(top, below), note: '除以一个分式，就是乘以它的倒数。系数约分，同底数的幂指数相减' };
  }, 45),
  quiz('fraction-terms-multiply', '分式相乘', REDUCED, 'reduced', (d) => {
    const [p, q, r, s] = different(d, 4);
    return { q: `$${over(product(p, q), product(r, s))}\\cdot${over(plus(s), plus(q))}$`, a: over(plus(p), plus(r)), note: `先因式分解，再约分：$${product(p, q)}=${factor(p)}${factor(q)}$，$${product(r, s)}=${factor(r)}${factor(s)}$` };
  }, 75),
  quiz('fraction-terms-divide', '分式相除', REDUCED, 'reduced', (d) => {
    const [p, q, r, s] = different(d, 4);
    return { q: `$${over(product(p, q), product(r, s))}\\div${over(plus(q), plus(s))}$`, a: over(plus(p), plus(r)), note: `乘以倒数 $${over(plus(s), plus(q))}$，再分解、约分` };
  }, 75),
  quiz('same-denominator', '同分母相加减', REDUCED, 'reduced', (d) => {
    const [c, m, v, s] = [d.other(-6, 6), d.other(-6, 6), d.int(-5, 5), d.sign()];
    // Both tops together are (x+c)(x+m).
    return { q: `$${over(poly([1, c + m - s * v, 0]), plus(c))}${s > 0 ? '+' : '-'}${over(sum([v, 'x'], [s * c * m, '']), plus(c))}$`, a: plus(m), note: `分母不变，分子相加减得 $${product(c, m)}$，再分解、约分。减去的分子要加括号` };
  }, 60),
  quiz('common-denominator', '异分母相加减', REDUCED, 'reduced', (d) => {
    const [[p, q], a, b, s] = [different(d, 2), d.int(1, 5), d.int(1, 5), d.sign()];
    return { q: `$${over(a, plus(p))}${s > 0 ? '+' : '-'}${over(b, plus(q))}$`, a: over(sum([a + s * b, 'x'], [a * q + s * b * p, '']), `${factor(p)}${factor(q)}`), note: `通分：公分母为 $${factor(p)}${factor(q)}$，$\\frac{a}{c}\\pm\\frac{b}{d}=\\frac{ad\\pm bc}{cd}$` };
  }, 60),
  quiz('factor-then-add', '先分解再通分', REDUCED, 'reduced', (d) => {
    const [p, other, a] = [d.other(-6, 6), d.other(-6, 6), d.int(1, 4)];
    const q = d.is() || other === p ? -p : other;
    const second = a * (p - q);
    const parts = [over(a, plus(p)), over(Math.abs(second), product(p, q))];
    return { q: `$${parts[0]}${second > 0 ? '+' : '-'}${parts[1]}$`, a: over(a, plus(q)), note: `$${product(p, q)}=${factor(p)}${factor(q)}$，它就是公分母。通分后还要约分` };
  }, 75),
  quiz('stacked-fraction', '繁分式', REDUCED, 'reduced', (d) => {
    const [kind, a, s] = [d.int(0, 2), d.int(2, 9), d.sign()];
    const sign = s > 0 ? '+' : '-';
    if (kind === 0) return { q: `$${over(`1${sign}${over(a, 'x')}`, `1-${over(a * a, 'x^2')}`)}$`, a: over('x', plus(-s * a)), note: '分子、分母同乘 $x^2$，再分解、约分' };
    if (kind === 1) return { q: `$${over(`${over(1, 'x')}-${over(1, a)}`, plus(-a))}$`, a: `-${over(1, `${a}x`)}`, note: `分子为 $${over(`${a}-x`, `${a}x`)}$，而 $${a}-x=-(${plus(-a)})$` };
    return { q: `$${over(`${over(1, 'x')}${sign}${over(1, a)}`, `${over(1, 'x')}${s > 0 ? '-' : '+'}${over(1, a)}`)}$`, a: s > 0 ? over(`${a}+x`, `${a}-x`) : over(`${a}-x`, `${a}+x`), note: `分子、分母同乘 $${a}x$` };
  }, 75),
  quiz('fraction-terms-mixed', '分式的混合运算', REDUCED, 'reduced', (d) => {
    const [p, q, r] = different(d, 3);
    const k = d.int(1, 4);
    if (d.is()) return { q: `$\\left(${over(1, plus(p))}-${over(1, plus(q))}\\right)\\div${over(k, plus(p))}$`, a: share(q - p, k, q), note: `① 括号内通分得 $${over(q - p, `${factor(p)}${factor(q)}`)}$；② 乘以倒数；③ 约分` };
    return { q: `$\\left(1-${over(k, plus(p))}\\right)\\div${over(product(p - k, r), plus(p))}$`, a: over(1, plus(r)), note: `① 括号内为 $${over(plus(p - k), plus(p))}$；② 乘以倒数；③ 分解 $${product(p - k, r)}$，再约分` };
  }, 90),
]);

/** Days of work: one alone, how many more the other one needs, and both together. */
const WORK: [number, number, number][] = [];
/** A boat: its speed, the speed of the water, the way, and the hours there and back. */
const TRIPS: [number, number, number, number][] = [];
for (let x = 2; x <= 40; x += 1) for (let more = 1; more <= 30; more += 1) if ((x * (x + more)) % (2 * x + more) === 0) WORK.push([x, more, (x * (x + more)) / (2 * x + more)]);
for (let v = 3; v <= 24; v += 1) {
  for (let water = 1; water < Math.min(v, 7); water += 1) {
    const [way, hours] = [v * v - water * water, 2 * v].map((value) => value / gcd(v * v - water * water, 2 * v));
    for (let times = 1; way * times <= 100 && hours * times <= 12; times += 1) TRIPS.push([v, water, way * times, hours * times]);
  }
}

export const fractionEquations = group('rational-equations', '分式方程', [
  quiz('equal-fractions', '两个分式相等', SOLUTIONS, 'list', (d) => {
    for (;;) {
      const [x, k, a] = [d.int(-9, 9), d.other(-3, 3), d.int(1, 9)];
      const b = d.other(-9, 9, a);
      const [p, q] = [a * k - x, b * k - x];
      if (Math.max(Math.abs(p), Math.abs(q)) <= 12) return { q: `$${over(a, plus(p))}=${over(b, plus(q))}$`, a: x, note: '两边同乘公分母（交叉相乘），化为一次方程，再检验分母不为 0' };
    }
  }, 60),
  quiz('fraction-to-quadratic', '化为一元二次方程', SOLUTIONS, 'list', (d) => {
    for (;;) {
      const [x, y] = d.several(2, -8, 8);
      const [q, a] = [d.other(-6, 6), d.int(1, 6)];
      if (!x || !y || x === -q || y === -q) continue;
      const b = fr(-a * (x + q) * (y + q), x * y);
      const right = fr(a, x).plus(b.over(x + q));
      if (b.d !== 1 || Math.abs(b.n) > 12 || right.d > 6 || Math.abs(right.n) > 12) continue;
      return { q: `$${over(a, 'x')}${b.n > 0 ? '+' : '-'}${over(Math.abs(b.n), plus(q))}=${right}$`, a: `${x},\\,${y}`, note: `两边同乘公分母 $${right.d === 1 ? '' : right.d}x${factor(q)}$，再解二次方程，最后检验` };
    }
  }, 120),
  quiz('false-root', '舍去增根', SOLUTIONS, 'list', (d) => {
    const [a, c] = different(d, 2, 5);
    // The equation without fractions has the solutions a and c-u-a. With u=-a it has no fraction on the right.
    const shift = d.is(0.2) ? c - 2 * a : d.int(-6, 6);
    const u = shift === -a ? shift + 1 : shift;
    const v = (a + u) * (a - c);
    const other = c - u - a;
    return { q: `$${over(plus(u), plus(-a))}=${v < 0 ? '-' : ''}${over(Math.abs(v), product(-a, -c))}$`, a: other === a ? NONE : other, note: `两边同乘 $${factor(-a)}${factor(-c)}$，得 $${u === -c ? `${factor(u)}^2` : `${factor(u)}${factor(-c)}`}=${v}$，解为 $x=${a}$${other === a ? '（重根）' : ` 或 $x=${other}$`}。$x=${a}$ 使分母为 0，是增根，舍去` };
  }, 100),
  quiz('opposite-denominators', '分母互为相反数', SOLUTIONS, 'list', (d) => {
    for (;;) {
      const [a, m, u, wanted, isNone] = [d.other(-6, 6), d.other(-4, 5, 1), d.int(-6, 6), d.int(-9, 9), d.is(0.25)];
      const x = isNone ? a : wanted;
      const v = x * (m - 1) - m * a - u;
      if (!v || Math.abs(v) > 20) continue;
      const turned = sum([a, ''], [-1, 'x']);
      return { q: `$${over(plus(u), plus(-a))}${v > 0 ? '-' : '+'}${over(Math.abs(v), turned)}=${m}$`, a: x === a ? NONE : x, note: `$${turned}=-(${plus(-a)})$，所以同乘 $${plus(-a)}$ 时第二项变号，得 $x=${x}$${x === a ? '，它使分母为 0，是增根，方程无解' : '。常数 ' + m + ' 也要乘'}` };
    }
  }, 75),
  quiz('false-root-parameter', '由增根求参数', '输入 m。', 'number', (d) => {
    const [[a, b], k, isTurned] = [different(d, 2), d.other(-4, 5, 1), d.is()];
    return { q: `关于 $x$ 的方程 $${over(plus(-b), plus(-a))}${isTurned ? '+' : '-'}${over('m', isTurned ? sum([a, ''], [-1, 'x']) : plus(-a))}=${k}$ 有增根，求 $m$`, a: a - b, note: `增根只能是使分母为 0 的 $x=${a}$。把它代入去分母后的方程 $${sum([1, 'x'], [-b, ''], [-1, 'm'])}=${k === -1 ? '-' : k}${factor(-a)}$` };
  }, 75),
  quiz('work-together', '合作完成工作', NUMBER, 'number', (d) => {
    const [x, more, both] = d.pick(WORK);
    return { q: `单独完成一项工作，甲比乙少用 ${more} 天。两人合作 ${both} 天完成。甲单独完成需要多少天？`, a: x, note: `设甲要 $x$ 天：$\\frac{1}{x}+\\frac{1}{x+${more}}=\\frac{1}{${both}}$，舍去负数解` };
  }, 120),
  quiz('boat-speed', '顺流与逆流', NUMBER, 'number', (d) => {
    const [v, water, way, hours] = d.pick(TRIPS);
    return { q: `水流的速度是每小时 ${water} 千米。一艘船顺流行 ${way} 千米，再逆流返回，共用 ${hours} 小时。船在静水中的速度是每小时多少千米？`, a: v, note: `设速度为 $v$：$\\frac{${way}}{v+${water}}+\\frac{${way}}{v-${water}}=${hours}$，舍去负数解` };
  }, 120),
]);

const COUNTS = {
  one: ['1', '一个', '唯一', '唯一解'],
  none: ['0', '无', '无解', '没有'],
  many: ['inf', '无穷多', '无穷多个', '无数', '无数个'],
};

export const systemCases = group('linear-systems', '线性方程组的解', [
  quiz('system-solution-count', '解的个数', '输入 0、1 或“无穷多”（也可输入 inf）。', 'word', (d) => {
    const [a, b, c, k, kind] = [d.other(-5, 5), d.other(-5, 5), d.int(-9, 9), d.pick([2, 3, -1, -2, -3]), d.pick(['one', 'none', 'many'] as const)];
    const [m, n] = kind === 'one' ? [k * a, -k * b] : [k * a, k * b];
    const right = kind === 'none' ? k * c + d.other(-5, 5) : k * c;
    const notes = { one: `$${a}:${m}\\ne${b}:${n}$，两条直线相交`, none: `左边是 ${k} 倍，右边不是，两条直线平行`, many: `第二个方程是第一个的 ${k} 倍，两条直线重合` };
    return { q: `方程组 $${system([[a, b], [m, n]], [c, right])}$ 有几个解？`, a: COUNTS[kind], note: notes[kind] };
  }, 40),
  quiz('system-none-parameter', '无解时的参数', '输入 k。', 'number', (d) => {
    const [a, b, c, e] = [d.other(-4, 4), d.other(-4, 4), d.int(-6, 6), d.other(-5, 5)];
    const [s, t] = d.pick([[1, 2], [1, 3], [2, 3], [3, 2], [1, -2], [2, -1], [1, -1], [2, 1]]);
    const second = `${sum([1, 'kx'], [t * b, 'y'])}=${t * c + e}`;
    return { q: `方程组 $\\begin{cases}${sum([s * a, 'x'], [s * b, 'y'])}=${s * c}\\\\${second}\\end{cases}$ 无解，求 $k$`, a: t * a, note: `两条直线平行：$\\frac{k}{${s * a}}=\\frac{${t * b}}{${s * b}}$，并且常数项不成这个比` };
  }, 50),
  quiz('system-many-parameters', '有无穷多解时的参数', '输入 m, n。', 'tuple', (d) => {
    const [a, b, c, t, isConstant] = [d.other(-5, 5), d.other(-5, 5), d.other(-6, 6), d.pick([2, 3, -1, -2, -3]), d.is()];
    const second = isConstant ? `${sum([1, 'mx'], [t * b, 'y'])}=n` : `mx+ny=${t * c}`;
    return { q: `方程组 $\\begin{cases}${sum([a, 'x'], [b, 'y'])}=${c}\\\\${second}\\end{cases}$ 有无穷多解，求 $m$、$n$`, a: `(${t * a},${t * (isConstant ? c : b)})`, note: `两个方程成比例。由已知的一对系数，第二个方程是第一个的 ${t} 倍` };
  }, 50),
  quiz('system-three-letters', '简单的三元一次方程组', '输入 (x, y, z)。', 'tuple', (d) => {
    for (;;) {
      const x = [d.int(-5, 5), d.int(-5, 5), d.int(-5, 5)];
      const rows = d.shuffled([[1, d.sign(), d.sign()], [d.int(1, 2), d.other(-2, 2), 0], [0, d.int(1, 2), d.other(-2, 2)]]);
      const [[a, b, c], [e, f, g], [h, i, j]] = rows;
      if (a * (f * j - g * i) - b * (e * j - g * h) + c * (e * i - f * h)) return { q: `解方程组 $${system(rows, rows.map((row) => row.reduce((all, value, place) => all + value * x[place], 0)))}$`, a: `(${x.join(',')})`, note: '从只有两个未知数的方程里用一个表示另一个，代入后变成二元一次方程组' };
    }
  }, 150),
]);
