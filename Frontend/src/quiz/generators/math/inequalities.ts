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

const QUADRATIC = '二次项系数为正时：$>0$ 取两根之外，$<0$ 取两根之间';

/** A question about a statement that holds always or not. */
const law = (name: string, title: string, note: string, rows: [string, string, boolean][]) =>
  quiz(name, title, '一定成立吗？输入“是”或“否”（也可输入 y / n）。', 'word', (d) => {
    const [given, text, isTrue] = d.pick(rows);
    return { q: `若 $${given}$，则 $${text}$`, a: yes(isTrue), note };
  }, 20);

export const inequalities = group('inequalities', '不等式', [
  group('linear-inequalities', '一次不等式', [
    quiz('linear-inequality', '系数为正', INTERVAL, 'set', (d) => {
      const [k, x, b, s] = [d.int(1, 6), d.int(-8, 8), d.other(-9, 9), sign(d)];
      return { q: `$${sum([k, 'x'], [b, ''])}${s.text} ${k * x + b}$`, a: s.isAbove ? above(x, s.isIn) : below(x, s.isIn) };
    }),
    quiz('linear-inequality-flip', '系数为负', INTERVAL, 'set', (d) => {
      const [k, x, b, s] = [-d.int(1, 6), d.int(-8, 8), d.other(-9, 9), sign(d)];
      return { q: `$${sum([k, 'x'], [b, ''])}${s.text} ${k * x + b}$`, a: s.isAbove ? below(x, s.isIn) : above(x, s.isIn), note: '两边同除以负数，不等号变向' };
    }),
    quiz('double-inequality', '连续不等式', INTERVAL, 'set', (d) => {
      const [k, b] = [d.int(1, 4), d.other(-7, 7)];
      const [p, q] = d.several(2, -7, 7);
      const [pIn, qIn] = [d.is(), d.is()];
      return { q: `$${k * p + b}${pIn ? '\\le' : '<'} ${sum([k, 'x'], [b, ''])}${qIn ? '\\le' : '<'} ${k * q + b}$`, a: interval(p, q, pIn, qIn), note: '三个部分同时作相同的运算' };
    }, 45),
  ]),
  group('quadratic-inequalities', '一元二次不等式', [
    quiz('quadratic-less', '积小于零', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -8, 8);
      const isIn = d.is();
      return { q: `$${factor(-p)}${factor(-q)}${isIn ? '\\le' : '<'} 0$`, a: between(p, q, isIn), note: '当 $p<q$ 时，$(x-p)(x-q)<0$ 的解为 $p<x<q$' };
    }, 20),
    quiz('quadratic-greater', '积大于零', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -8, 8);
      const isIn = d.is();
      return { q: `$${factor(-p)}${factor(-q)}${isIn ? '\\ge' : '>'} 0$`, a: outside(p, q, isIn), note: '当 $p<q$ 时，$(x-p)(x-q)>0$ 的解为 $x<p$ 或 $x>q$' };
    }, 20),
    quiz('quadratic-ineq-factor', '先因式分解', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -8, 8);
      const s = sign(d);
      return { q: `$${poly([1, -p - q, p * q])}${s.text} 0$`, a: s.isAbove ? outside(p, q, s.isIn) : between(p, q, s.isIn), note: QUADRATIC };
    }, 45),
    quiz('quadratic-ineq-lead', '二次项系数不为 1', INTERVAL, 'set', (d) => {
      for (;;) {
        const [k, m, q] = [d.int(2, 3), d.other(-9, 9), d.other(-5, 5)];
        const p = fr(m, k);
        if (p.d === 1) continue;
        const s = sign(d);
        const [low, high] = p.value < q ? [p, q] : [q, p];
        return { q: `$${poly([k, -k * q - m, m * q])}${s.text} 0$`, a: s.isAbove ? outside(low, high, s.isIn) : between(low, high, s.isIn), note: QUADRATIC };
      }
    }, 75),
    quiz('quadratic-ineq-negative', '二次项系数为负', INTERVAL, 'set', (d) => {
      const [p, q] = d.several(2, -6, 6);
      const [k, s] = [d.int(1, 3), sign(d)];
      return { q: `$${k === 1 ? '-' : -k}${factor(-p)}${factor(-q)}${s.text} 0$`, a: s.isAbove ? between(p, q, s.isIn) : outside(p, q, s.isIn), note: '先乘以 $-1$，不等号变向' };
    }),
    quiz('quadratic-ineq-common', '缺常数项的不等式', INTERVAL, 'set', (d) => {
      const [k, r, s] = [d.int(1, 4), d.other(-8, 8), sign(d)];
      const [low, high] = [Math.min(0, r), Math.max(0, r)];
      return { q: `$${poly([k, -k * r, 0])}${s.text} 0$`, a: s.isAbove ? outside(low, high, s.isIn) : between(low, high, s.isIn), note: '提出 $x$：有一个根为 0' };
    }),
    quiz('square-inequality', 'x² 与常数比较', INTERVAL, 'set', (d) => {
      const [n, s] = [d.int(1, 10), sign(d)];
      return { q: `$x^2${s.text} ${n * n}$`, a: s.isAbove ? outside(-n, n, s.isIn) : between(-n, n, s.isIn), note: '$x^2<a^2$ 的解为 $-a<x<a$；$x^2>a^2$ 的解为 $x<-a$ 或 $x>a$' };
    }, 20),
    quiz('quadratic-ineq-no-root', '无实根的情形', '输入 R 或“无解”（也可输入 none）。', 'set', (d) => {
      const [a, b, s] = [d.int(-4, 4), d.int(1, 6), sign(d)];
      return { q: `$${poly([1, 2 * a, a * a + b])}${s.text} 0$`, a: s.isAbove ? '\\mathbb{R}' : '\\varnothing', note: '若 $\\Delta<0$ 且 $a>0$，则二次式恒为正' };
    }),
  ]),
  group('rational-inequalities', '分式不等式', [
    quiz('fraction-sign', '商与零比较（不含等号）', INTERVAL, 'set', (d) => {
      const p = d.int(-7, 7);
      const q = d.other(-7, 7, p);
      const isAbove = d.is();
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      return { q: `$\\frac{x${p ? signed(-p) : ''}}{x${signed(-q)}}${isAbove ? '>' : '<'} 0$`, a: isAbove ? outside(low, high, false) : between(low, high, false), note: '商与积同号' };
    }),
    quiz('fraction-sign-equal', '商与零比较（含等号）', INTERVAL, 'set', (d) => {
      const p = d.int(-7, 7);
      const q = d.other(-7, 7, p);
      const isAbove = d.is();
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      return {
        q: `$\\frac{x${p ? signed(-p) : ''}}{x${signed(-q)}}${isAbove ? '\\ge' : '\\le'} 0$`,
        a: isAbove ? `${below(low, low === p)}\\cup${above(high, high === p)}` : interval(low, high, low === p, high === p),
        note: '使分母为零的值不能取',
      };
    }),
    quiz('fraction-sign-turned', '分母含 -x', INTERVAL, 'set', (d) => {
      const [p, q, isAbove] = [d.other(-7, 7), d.other(-7, 7), d.is()];
      if (p === q) return { q: `$\\frac{x${signed(-p)}}{${p}-x}<0$`, a: `${below(p)}\\cup${above(p)}`, note: '在有意义处，商恒为 $-1$' };
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      return { q: `$\\frac{x${signed(-p)}}{${q}-x}${isAbove ? '>' : '<'} 0$`, a: isAbove ? between(low, high, false) : outside(low, high, false), note: '把 $q-x$ 化为 $-(x-q)$，不等号变向' };
    }),
    quiz('fraction-constant', '分子为常数', INTERVAL, 'set', (d) => {
      const [c, q, isAbove] = [d.other(-5, 5), d.other(-8, 8), d.is()];
      return { q: `$\\frac{${c}}{x${signed(-q)}}${isAbove ? '>' : '<'} 0$`, a: c > 0 === isAbove ? above(q) : below(q), note: '只需考虑分母的符号' };
    }, 20),
    quiz('fraction-and-one', '商与常数比较', INTERVAL, 'set', (d) => {
      const [q, k, isAbove, isIn] = [d.other(-6, 6), d.int(1, 3), d.is(), d.is()];
      const p = d.other(-8, 8, q);
      // (kx + x - p - kq) / (x - q) compared with k is (x - p) / (x - q) compared with 0.
      const top = sum([k + 1, 'x'], [-p - k * q, '']);
      const [low, high] = [Math.min(p, q), Math.max(p, q)];
      const has = (value: number) => isIn && value === p;
      return {
        q: `$\\frac{${top}}{x${signed(-q)}}${isAbove ? (isIn ? '\\ge' : '>') : isIn ? '\\le' : '<'} ${k}$`,
        a: isAbove ? `${below(low, has(low))}\\cup${above(high, has(high))}` : interval(low, high, has(low), has(high)),
        note: '移项通分，不能直接去分母，因为分母的符号未知',
      };
    }, 90),
  ]),
  group('absolute-inequalities', '绝对值', [
    quiz('absolute-equation', '绝对值方程', '输入所有解。', 'list', (d) => {
      const [a, b] = [d.other(-9, 9), d.int(1, 9)];
      return { q: `$|x${signed(-a)}|=${b}$`, a: `${a - b},\\,${a + b}`, note: '$|x-a|=b$ 的解为 $x=a\\pm b$' };
    }),
    quiz('absolute-less', '绝对值小于常数', INTERVAL, 'set', (d) => {
      const [a, b, isIn] = [d.other(-9, 9), d.int(1, 9), d.is()];
      return { q: `$|x${signed(-a)}|${isIn ? '\\le' : '<'} ${b}$`, a: between(a - b, a + b, isIn), note: '$|x-a|<b$ 的解为 $a-b<x<a+b$' };
    }),
    quiz('absolute-greater', '绝对值大于常数', INTERVAL, 'set', (d) => {
      const [a, b, isIn] = [d.other(-9, 9), d.int(1, 9), d.is()];
      return { q: `$|x${signed(-a)}|${isIn ? '\\ge' : '>'} ${b}$`, a: outside(a - b, a + b, isIn), note: '$|x-a|>b$ 的解为 $x<a-b$ 或 $x>a+b$' };
    }),
  ]),
  group('inequality-laws', '不等式的性质', [
    law('inequality-add', '加法与减法', '两边加同一个数，方向不变；同向不等式可以相加，不能相减', [
      ['a>b', 'a+c>b+c', true], ['a>b', 'a-c>b-c', true], ['a>b', 'c-a>c-b', false], ['a>b', '-a>-b', false],
      ['a>b,\\ c>d', 'a+c>b+d', true], ['a>b,\\ c>d', 'a-c>b-d', false], ['a<b', '-a>-b', true], ['a>b,\\ c>d', 'a-d>b-c', true],
    ]),
    law('inequality-multiply', '乘以一个数', '乘正数方向不变，乘负数方向改变，乘零则两边相等', [
      ['a>b,\\ c>0', 'ac>bc', true], ['a>b,\\ c<0', 'ac>bc', false], ['a>b,\\ c<0', 'ac<bc', true], ['a>b', 'ac>bc', false],
      ['a>b', 'ac^2>bc^2', false], ['a>b', 'ac^2\\ge bc^2', true], ['ac^2>bc^2', 'a>b', true], ['a>b>0,\\ c>d>0', 'ac>bd', true], ['a>b,\\ c>d', 'ac>bd', false],
    ]),
    law('inequality-square', '平方与开方', '只有两边非负时平方才保持方向；立方总保持方向', [
      ['a>b', 'a^2>b^2', false], ['a>b>0', 'a^2>b^2', true], ['a<b<0', 'a^2>b^2', true], ['a>b', 'a^3>b^3', true],
      ['a>b>0', '\\sqrt{a}>\\sqrt{b}', true], ['a>|b|', 'a^2>b^2', true], ['a^2>b^2', 'a>b', false], ['a<b<0', '|a|<|b|', false],
    ]),
    law('inequality-reciprocal', '取倒数', '同号两数取倒数，方向改变', [
      ['a>b', '\\frac{1}{a}<\\frac{1}{b}', false], ['a>b>0', '\\frac{1}{a}<\\frac{1}{b}', true], ['a<b<0', '\\frac{1}{a}>\\frac{1}{b}', true],
      ['a>0>b', '\\frac{1}{a}>\\frac{1}{b}', true], ['a<b<0', '\\frac{1}{a}<\\frac{1}{b}', false], ['a>b>0', '\\frac{b}{a}<1', true],
    ]),
    law('inequality-power', '指数与对数', '底数大于 1 保持方向，底数在 0 与 1 之间改变方向', [
      ['a>b', '2^a>2^b', true], ['a>b', '\\left(\\frac{1}{2}\\right)^a<\\left(\\frac{1}{2}\\right)^b', true], ['a>b', '\\left(\\frac{1}{3}\\right)^a>\\left(\\frac{1}{3}\\right)^b', false],
      ['a>b>0', '\\ln a>\\ln b', true], ['a>b', '\\ln a>\\ln b', false], ['a>b>0', '\\log_{0.5}a>\\log_{0.5}b', false],
    ]),
    quiz('mean-inequality-min', 'x + a/x 的最小值', '输入数值。', 'value', (d) => {
      const [k, a] = [d.int(1, 4), d.int(1, 5)];
      return { q: `当 $x>0$ 时，求 $${k === 1 ? '' : k}x+\\frac{${k * a * a}}{x}$ 的最小值`, a: 2 * k * a, note: '对正数有 $a+b\\ge2\\sqrt{ab}$，当 $a=b$ 时取等号' };
    }, 45),
    quiz('mean-inequality-max', '和为定值时积的最大值', '输入数值。', 'value', (d) => {
      const s = d.int(2, 20);
      return { q: `已知 $x>0$，$y>0$，且 $x+y=${s}$，求 $xy$ 的最大值`, a: fr(s * s, 4), note: '$xy\\le\\left(\\frac{x+y}{2}\\right)^2$' };
    }),
  ]),
]);
