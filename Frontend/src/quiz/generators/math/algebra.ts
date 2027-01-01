import { group, NUMBER, quiz, VALUE } from '../quiz';
import { bracketed, fr, gcd, isSquare, poly, root, signed, squareParts, sum, surd, term } from '../tools';

/** A factor such as (x+3), or x for 0. */
export const factor = (value: number, letter = 'x') => (value ? `(${letter}${signed(value)})` : letter);

export const algebra = group('algebra', '代数', [
  group('fractions', '分数', [
    quiz('fraction-add', '分数加法', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.int(1, 7), d.int(2, 9)), fr(d.int(1, 7), d.int(2, 9))];
      return { q: `$${a}+${b}$`, a: a.plus(b), note: '$\\frac{a}{b}+\\frac{c}{d}=\\frac{ad+bc}{bd}$' };
    }),
    quiz('fraction-subtract', '分数减法', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.int(1, 7), d.int(2, 9)), fr(d.int(1, 7), d.int(2, 9))];
      return { q: `$${a}-${b}$`, a: a.minus(b), note: '$\\frac{a}{b}-\\frac{c}{d}=\\frac{ad-bc}{bd}$' };
    }),
    quiz('fraction-multiply', '分数乘法', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.other(-9, 9), d.int(2, 9)), fr(d.int(1, 9), d.int(2, 9))];
      return { q: `$${a}\\cdot${b}$`, a: a.times(b), note: '$\\frac{a}{b}\\cdot\\frac{c}{d}=\\frac{ac}{bd}$' };
    }),
    quiz('fraction-divide', '分数除法', NUMBER, 'number', (d) => {
      const [a, b] = [fr(d.other(-9, 9), d.int(2, 9)), fr(d.int(1, 9), d.int(2, 9))];
      return { q: `$${a}\\div${b}$`, a: a.over(b), note: '$\\frac{a}{b}\\div\\frac{c}{d}=\\frac{a}{b}\\cdot\\frac{d}{c}$' };
    }),
  ]),
  group('percent', '百分数', [
    quiz('percent-of', '求一个数的百分之几', NUMBER, 'number', (d) => {
      const [p, n] = [d.int(1, 19) * 5, d.int(1, 20) * 20];
      return { q: `${n} 的 ${p}% 是多少？`, a: (p * n) / 100, note: '$n$ 的 $p\\%$ 是 $\\frac{p}{100}\\cdot n$' };
    }),
    quiz('percent-change', '变化后的值', NUMBER, 'number', (d) => {
      const [p, n, up] = [d.int(1, 10) * 5, d.int(1, 20) * 20, d.is()];
      return {
        q: `${n} ${up ? '增加' : '减少'} ${p}% 后是多少？`, a: (n * (100 + (up ? p : -p))) / 100,
        note: '乘以 $1\\pm\\frac{p}{100}$',
      };
    }),
    quiz('percent-back', '变化前的值', NUMBER, 'number', (d) => {
      const [p, n, up] = [d.pick([10, 20, 25, 50]), d.int(1, 15) * 20, d.is()];
      const after = (n * (100 + (up ? p : -p))) / 100;
      return {
        q: `某数${up ? '增加' : '减少'} ${p}% 后是 ${after}，原来是多少？`, a: n,
        note: '除以 $1\\pm\\frac{p}{100}$',
      };
    }, 45),
  ]),
  group('power-rules', '幂的运算法则', [
    quiz('power-product', '同底数幂相乘', '化简为一个幂。', 'value', (d) => {
      const [m, n] = [d.other(-6, 9, 1), d.other(-6, 9, 1)];
      return { q: `$x^{${m}}\\cdot x^{${n}}$`, a: `x^{${m + n}}`, note: '$x^m\\cdot x^n=x^{m+n}$' };
    }),
    quiz('power-quotient', '同底数幂相除', '化简为一个幂。', 'value', (d) => {
      const [m, n] = [d.other(-6, 9, 1), d.other(-6, 9, 1)];
      return { q: `$\\frac{x^{${m}}}{x^{${n}}}$`, a: `x^{${m - n}}`, note: '$\\frac{x^m}{x^n}=x^{m-n}$' };
    }),
    quiz('power-of-power', '幂的乘方', '化简为一个幂。', 'value', (d) => {
      const [m, n] = [d.other(-5, 6, 1), d.other(-4, 5, 1)];
      return { q: `$\\left(x^{${m}}\\right)^{${n}}$`, a: `x^{${m * n}}`, note: '$(x^m)^n=x^{mn}$' };
    }),
    quiz('power-of-product', '积的乘方', '化简。', 'value', (d) => {
      const [a, m, n] = [d.pick([2, 3, -2, -3, 5]), d.int(2, 5), d.int(2, 3)];
      return { q: `$\\left(${a}x^{${m}}\\right)^{${n}}$`, a: `${a ** n}x^{${m * n}}`, note: '$(ab)^n=a^nb^n$' };
    }),
    quiz('power-negative', '负整数指数幂', NUMBER, 'number', (d) => {
      const [a, n] = [d.int(2, 6), d.int(1, 3)];
      return { q: `$${a}^{-${n}}$`, a: fr(1, a ** n), note: '$a^{-n}=\\frac{1}{a^n}$' };
    }),
    quiz('power-negative-frac', '分数的负指数幂', NUMBER, 'number', (d) => {
      const [a, n] = [fr(d.int(1, 5), d.int(2, 5)), d.int(1, 3)];
      return { q: `$\\left(${a}\\right)^{-${n}}$`, a: fr(a.d ** n, a.n ** n), note: '$\\left(\\frac{a}{b}\\right)^{-n}=\\left(\\frac{b}{a}\\right)^n$' };
    }),
    quiz('power-root', '指数为 1/n', NUMBER, 'number', (d) => {
      const n = d.pick([2, 3, 4]);
      const a = d.int(2, n === 2 ? 12 : n === 3 ? 6 : 3);
      return { q: `$${a ** n}^{\\frac{1}{${n}}}$`, a, note: '$a^{\\frac{1}{n}}=\\sqrt[n]{a}$' };
    }),
    quiz('power-fraction', '指数为 m/n', NUMBER, 'number', (d) => {
      const [n, m] = d.pick([[2, 3], [2, -3], [3, 2], [3, -2], [3, 4], [4, 3], [2, 5]]);
      const a = d.int(2, n === 2 ? 5 : 3);
      return { q: `$${a ** n}^{${fr(m, n)}}$`, a: m > 0 ? a ** m : fr(1, a ** -m), note: '$a^{\\frac{m}{n}}=\\left(\\sqrt[n]{a}\\right)^m$' };
    }),
  ]),
  group('roots', '二次根式', [
    quiz('root-simplify', '化简二次根式', '化为最简形式，例如 3sqrt(2)。', 'number', (d) => {
      const [k, m] = [d.int(2, 9), d.pick([2, 3, 5, 6, 7, 10])];
      return { q: `$\\sqrt{${k * k * m}}$`, a: surd(k, m), note: '$\\sqrt{a^2b}=a\\sqrt{b}$（$a\\ge0$）' };
    }),
    quiz('root-product', '二次根式相乘', VALUE, 'value', (d) => {
      const [m, a, b] = [d.pick([2, 3, 5, 6]), d.int(1, 4), d.int(1, 5)];
      return { q: `$\\sqrt{${m * a}}\\cdot\\sqrt{${m * b}}$`, a: root(m * m * a * b), note: '$\\sqrt{a}\\cdot\\sqrt{b}=\\sqrt{ab}$' };
    }),
    quiz('root-sum', '合并同类二次根式', VALUE, 'value', (d) => {
      const [m, a, b, s] = [d.pick([2, 3, 5]), d.int(1, 5), d.int(1, 5), d.sign()];
      return { q: `$\\sqrt{${a * a * m}}${s > 0 ? '+' : '-'}\\sqrt{${b * b * m}}$`, a: surd(a + s * b, m), note: '$a\\sqrt{m}+b\\sqrt{m}=(a+b)\\sqrt{m}$' };
    }),
    quiz('root-rationalize', '分母有理化', '化为分母不含根号的形式。', 'number', (d) => {
      const [a, m] = [d.int(1, 12), d.pick([2, 3, 5, 6, 7, 10])];
      return { q: `$\\frac{${a}}{\\sqrt{${m}}}$`, a: surd(fr(a, m), m), note: '$\\frac{a}{\\sqrt{b}}=\\frac{a\\sqrt{b}}{b}$' };
    }),
    quiz('root-conjugate', '分母有理化（共轭式）', '化为分母不含根号的形式。', 'value', (d) => {
      const [a, m] = d.pick([[2, 3], [1, 2], [2, 5], [3, 7], [3, 10], [3, 5], [1, 3], [1, 5]]);
      const s = d.sign();
      const below = a * a - m;
      return {
        q: `$\\frac{1}{${a}${s > 0 ? '+' : '-'}\\sqrt{${m}}}$`,
        a: below === 1 || below === -1 ? sum([below * a, ''], [-s * below, `\\sqrt{${m}}`]) : `\\frac{${sum([Math.sign(below) * a, ''], [-s * Math.sign(below), `\\sqrt{${m}}`])}}{${Math.abs(below)}}`,
        note: '分子、分母同乘共轭式：$(a+\\sqrt{b})(a-\\sqrt{b})=a^2-b$',
      };
    }, 45),
  ]),
  group('expand', '整式展开', [
    quiz('expand-number', '数乘括号', '展开。', 'expanded', (d) => {
      const [k, a, b] = [d.other(-6, 6, 1), d.int(1, 5), d.other(-9, 9)];
      return { q: `$${k === -1 ? '-' : k}(${sum([a, 'x'], [b, ''])})$`, a: sum([k * a, 'x'], [k * b, '']), note: '$a(b+c)=ab+ac$' };
    }),
    quiz('expand-monic', '两个一次式相乘', '展开。', 'expanded', (d) => {
      const [a, b] = [d.other(-9, 9), d.other(-9, 9)];
      return { q: `$${factor(a)}${factor(b)}$`, a: poly([1, a + b, a * b]), note: '$(x+a)(x+b)=x^2+(a+b)x+ab$' };
    }),
    quiz('expand-general', '两个一次式相乘（系数不为 1）', '展开。', 'expanded', (d) => {
      const [a, b, m, n] = [d.int(2, 4), d.other(-6, 6), d.int(1, 4), d.other(-6, 6)];
      return { q: `$(${sum([a, 'x'], [b, ''])})(${sum([m, 'x'], [n, ''])})$`, a: poly([a * m, a * n + b * m, b * n]), note: '$(a+b)(c+d)=ac+ad+bc+bd$' };
    }, 45),
    quiz('square-sum', '和的平方', '展开。', 'expanded', (d) => {
      const [k, a] = [d.int(1, 3), d.int(1, 10)];
      return { q: `$(${sum([k, 'x'], [a, ''])})^2$`, a: poly([k * k, 2 * k * a, a * a]), note: '$(a+b)^2=a^2+2ab+b^2$' };
    }),
    quiz('square-difference', '差的平方', '展开。', 'expanded', (d) => {
      const [k, a] = [d.int(1, 3), d.int(1, 10)];
      return { q: `$(${sum([k, 'x'], [-a, ''])})^2$`, a: poly([k * k, -2 * k * a, a * a]), note: '$(a-b)^2=a^2-2ab+b^2$' };
    }),
    quiz('sum-times-difference', '平方差公式', '展开。', 'expanded', (d) => {
      const [k, a] = [d.int(1, 5), d.int(1, 12)];
      return { q: `$(${sum([k, 'x'], [a, ''])})(${sum([k, 'x'], [-a, ''])})$`, a: poly([k * k, 0, -a * a]), note: '$(a+b)(a-b)=a^2-b^2$' };
    }),
    quiz('cube-of-sum', '和的立方', '展开。', 'expanded', (d) => {
      const a = d.other(-4, 4);
      return { q: `$${factor(a)}^3$`, a: poly([1, 3 * a, 3 * a * a, a ** 3]), note: '$(a+b)^3=a^3+3a^2b+3ab^2+b^3$' };
    }, 45),
  ]),
  group('factoring', '因式分解', [
    quiz('factor-common', '提公因式', '因式分解。', 'factored', (d) => {
      const [k, b] = [d.int(1, 6), d.other(-9, 9)];
      return { q: `$${poly([k, k * b, 0])}$`, a: `${k === 1 ? '' : k}x(x${signed(b)})`, note: '$ab+ac=a(b+c)$' };
    }),
    quiz('factor-monic', '十字相乘（首项系数为 1）', '因式分解。', 'factored', (d) => {
      const a = d.other(-9, 9);
      const b = d.other(-9, 9, -a, a);
      return { q: `$${poly([1, a + b, a * b])}$`, a: `${factor(a)}${factor(b)}`, note: '找两个数，积为 $c$，和为 $b$' };
    }, 45),
    quiz('factor-general', '十字相乘（首项系数不为 1）', '因式分解。', 'factored', (d) => {
      for (;;) {
        const [k, b, c] = [d.int(2, 5), d.other(-7, 7), d.other(-7, 7)];
        if (gcd(k, b) === 1) return { q: `$${poly([k, k * c + b, b * c])}$`, a: `(${sum([k, 'x'], [b, ''])})${factor(c)}`, note: '$(kx+b)(x+c)=kx^2+(kc+b)x+bc$' };
      }
    }, 60),
    quiz('factor-squares', '平方差', '因式分解。', 'factored', (d) => {
      const [k, a] = [d.int(1, 5), d.int(1, 12)];
      const divisor = gcd(k, a);
      const [m, b] = [k / divisor, a / divisor];
      return { q: `$${poly([m * m, 0, -b * b])}$`, a: `(${sum([m, 'x'], [b, ''])})(${sum([m, 'x'], [-b, ''])})`, note: '$a^2-b^2=(a+b)(a-b)$' };
    }),
    quiz('factor-perfect', '完全平方式', '因式分解。', 'factored', (d) => {
      const a = d.other(-12, 12);
      return { q: `$${poly([1, 2 * a, a * a])}$`, a: `${factor(a)}^2`, note: '$a^2\\pm2ab+b^2=(a\\pm b)^2$' };
    }),
    quiz('factor-cubes', '立方和与立方差', '因式分解。', 'factored', (d) => {
      const a = d.other(-5, 5);
      return { q: `$x^3${signed(a ** 3)}$`, a: `${factor(a)}(${poly([1, -a, a * a])})`, note: '$a^3\\pm b^3=(a\\pm b)(a^2\\mp ab+b^2)$' };
    }, 45),
  ]),
  group('linear-equations', '一次方程', [
    quiz('linear-add', '移项', '输入 x。', 'number', (d) => {
      const [x, b] = [d.int(-20, 20), d.other(-20, 20)];
      return { q: `$x${signed(b)}=${x + b}$`, a: x };
    }, 16),
    quiz('linear-divide', '系数化为 1', '输入 x。', 'number', (d) => {
      const [x, k] = [fr(d.other(-9, 9), d.pick([1, 1, 2, 3])), d.other(-9, 9, 1, -1)];
      const right = x.times(k);
      return { q: `$${k}x=${right}$`, a: x };
    }, 20),
    quiz('linear-two-steps', '两步求解', '输入 x。', 'number', (d) => {
      const [x, k, b] = [d.int(-9, 9), d.other(-9, 9, 1), d.other(-15, 15)];
      return { q: `$${sum([k, 'x'], [b, ''])}=${k * x + b}$`, a: x };
    }),
    quiz('linear-both-sides', '两边都有 x', '输入 x。', 'number', (d) => {
      const [x, k, b] = [d.int(-9, 9), d.other(-9, 9), d.other(-15, 15)];
      const m = d.other(-9, 9, k);
      return { q: `$${sum([k, 'x'], [b, ''])}=${sum([m, 'x'], [(k - m) * x + b, ''])}$`, a: x };
    }, 45),
    quiz('linear-system', '二元一次方程组', '输入 x, y。', 'tuple', (d) => {
      const [x, y, a, b] = [d.int(-6, 6), d.int(-6, 6), d.int(1, 4), d.other(-4, 4)];
      for (;;) {
        const [m, n] = [d.int(1, 4), d.other(-4, 4)];
        if (a * n - b * m) return { q: `$${sum([a, 'x'], [b, 'y'])}=${a * x + b * y}$，$${sum([m, 'x'], [n, 'y'])}=${m * x + n * y}$`, a: `(${x},${y})` };
      }
    }, 90),
  ]),
  group('quadratic-equations', '一元二次方程', [
    quiz('quadratic-square', '直接开平方', '输入所有解。', 'list', (d) => {
      const n = d.is() ? d.int(1, 12) ** 2 : d.pick([2, 3, 5, 6, 7, 8, 12, 18, 20]);
      return { q: `$x^2=${n}$`, a: `\\pm${root(n)}`, note: '当 $a>0$ 时，$x^2=a$ 的解为 $x=\\pm\\sqrt{a}$' };
    }, 20),
    quiz('quadratic-no-constant', '缺常数项', '输入所有解。', 'list', (d) => {
      const [k, r] = [d.int(1, 5), fr(d.other(-9, 9), d.pick([1, 1, 2]))];
      const a = k * r.d;
      return { q: `$${poly([a, -k * r.n, 0])}=0$`, a: `0,\\,${r}`, note: '提出 $x$：$x(ax+b)=0$。不能两边同除以 $x$，否则会丢掉 $x=0$' };
    }),
    quiz('quadratic-factor', '因式分解法', '输入所有解。', 'list', (d) => {
      const a = d.other(-9, 9);
      const b = d.other(-9, 9, a);
      return { q: `$${poly([1, -a - b, a * b])}=0$`, a: `${Math.min(a, b)},\\,${Math.max(a, b)}`, note: '由 $(x-p)(x-q)=0$ 得 $x=p$ 或 $x=q$' };
    }, 45),
    quiz('quadratic-formula', '求根公式', '输入所有解，可以用 ±。', 'list', (d) => {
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
    quiz('discriminant', '判别式', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.other(-4, 5), d.int(-9, 9), d.other(-6, 6)];
      return { q: `求 $${poly([a, b, c])}$ 的判别式`, a: b * b - 4 * a * c, note: '$\\Delta=b^2-4ac$' };
    }),
    quiz('solution-count', '实数解的个数', '有几个实数解？输入 0、1 或 2。', 'number', (d) => {
      const a = d.pick([1, 1, 2]);
      const same = d.is(0.3);
      const r = d.other(-5, 5);
      const [b, c] = same ? [-2 * a * r, a * r * r] : [d.int(-7, 7), d.other(-6, 9)];
      return { q: `$${poly([a, b, c])}=0$`, a: Math.sign(b * b - 4 * a * c) + 1, note: '$\\Delta>0$：两个；$\\Delta=0$：一个；$\\Delta<0$：没有' };
    }),
    quiz('vieta-sum', '两根之和', NUMBER, 'number', (d) => {
      const [a, p, c] = [d.int(1, 5), d.other(5, 12) * d.sign(), -d.int(1, 9)];
      return { q: `求方程 $${poly([a, p, c])}=0$ 的两根之和`, a: fr(-p, a), note: '$x_1+x_2=-\\frac{b}{a}$' };
    }, 20),
    quiz('vieta-product', '两根之积', NUMBER, 'number', (d) => {
      const [a, p, c] = [d.int(1, 5), d.other(-12, 12), -d.int(1, 9)];
      return { q: `求方程 $${poly([a, p, c])}=0$ 的两根之积`, a: fr(c, a), note: '$x_1x_2=\\frac{c}{a}$' };
    }, 20),
    quiz('vieta-squares', '两根的平方和', NUMBER, 'number', (d) => {
      const [p, c] = [d.other(-7, 7), -d.int(1, 9)];
      return { q: `$x_1$，$x_2$ 是方程 $${poly([1, p, c])}=0$ 的两根，求 $x_1^2+x_2^2$`, a: p * p - 2 * c, note: '$x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2$' };
    }, 45),
    quiz('complete-square', '配方', '写成 (x+a)^2+b 的形式。', 'value', (d) => {
      const [a, b] = [d.other(-7, 7), d.other(-15, 15)];
      return { q: `$${poly([1, 2 * a, a * a + b])}$`, a: `${factor(a)}^2${signed(b)}`, note: '$x^2+bx=\\left(x+\\frac{b}{2}\\right)^2-\\frac{b^2}{4}$' };
    }, 45),
  ]),
  group('algebraic-fractions', '分式', [
    quiz('cancel-factor', '约去公因式', '化简。', 'value', (d) => {
      const a = d.other(-7, 7);
      const b = d.other(-7, 7, a);
      return { q: `$\\frac{${poly([1, a + b, a * b])}}{x${signed(a)}}$`, a: `x${signed(b)}`, note: '先因式分解，再约分' };
    }, 45),
    quiz('cancel-squares', '用平方差公式约分', '化简。', 'value', (d) => {
      const a = d.other(-9, 9);
      return { q: `$\\frac{x^2-${a * a}}{x${signed(a)}}$`, a: `x${signed(-a)}`, note: '$a^2-b^2=(a+b)(a-b)$' };
    }),
    quiz('zero-of-fraction', '分式的值为零', '输入 x。', 'number', (d) => {
      const a = d.other(-9, 9);
      return { q: `$\\frac{x^2-${a * a}}{x${signed(a)}}=0$`, a, note: '分子为零且分母不为零' };
    }),
  ]),
  group('order-of-operations', '运算顺序', [
    quiz('minus-square', '负号与平方', NUMBER, 'number', (d) => {
      const [a, inside] = [d.int(2, 12), d.is()];
      return { q: inside ? `$(-${a})^2$` : `$-${a}^2$`, a: inside ? a * a : -a * a, note: '$-a^2=-(a^2)$，而 $(-a)^2=a^2$' };
    }, 12),
    quiz('mixed-operations', '混合运算', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.int(-9, 9), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$${a}-${bracketed(b)}\\cdot${bracketed(c)}$`, a: a - b * c, note: '先乘除，后加减' };
    }, 20),
  ]),
]);
