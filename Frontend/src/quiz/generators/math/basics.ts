import { group, NUMBER, quiz, VALUE, yes, YES_NO } from '../quiz';
import { fr, poly, signed, sum, TRIPLES } from '../tools';
import { fractionEquations, fractionOperations, systemCases } from './algebraicFractions';
import { countingPrinciples } from './countingPrinciples';
import { graphTransforms } from './graphTransforms';
import { mapKinds } from './relations';
import { choose, claims, factorial, from, limit, power, tuple } from './write';

const SCIENTIFIC = '输入 a, n，其中 $1\\le a<10$，例如 2.5, -3。';
/** A number with two digits and its power of ten, as both are written. */
const plainNumber = (digits: number, n: number) => (n > 0 ? `${digits}${'0'.repeat(n - 1)}` : `0.${'0'.repeat(-n - 1)}${digits}`);

const FORMULAS: [string, string, string, string][] = [
  ['v=u+at', 't', '\\frac{v-u}{a}', '先减去 $u$，再除以 $a$'],
  ['v=u+at', 'u', 'v-at', '两边减去 $at$'],
  ['s=\\frac{(a+b)h}{2}', 'h', '\\frac{2s}{a+b}', '先乘以 2，再除以 $a+b$'],
  ['s=\\frac{(a+b)h}{2}', 'a', '\\frac{2s}{h}-b', '先乘以 2，除以 $h$，再减去 $b$'],
  ['p=2(a+b)', 'b', '\\frac{p}{2}-a', '先除以 2，再减去 $a$'],
  ['y=\\frac{a}{x+b}', 'x', '\\frac{a}{y}-b', '先取倒数：$x+b=\\frac{a}{y}$'],
  ['y=\\frac{x+a}{x-b}', 'x', '\\frac{a+by}{y-1}', '去分母后，把含 $x$ 的项移到一边，再提取 $x$'],
  ['\\frac{1}{z}=\\frac{1}{x}+\\frac{1}{y}', 'z', '\\frac{xy}{x+y}', '先把右边通分，再取倒数'],
  ['\\frac{1}{z}=\\frac{1}{x}+\\frac{1}{y}', 'x', '\\frac{yz}{y-z}', '$\\frac{1}{x}=\\frac{1}{z}-\\frac{1}{y}$'],
  ['ax+b=cx+d', 'x', '\\frac{d-b}{a-c}', '把含 $x$ 的项移到一边，再提取 $x$'],
  ['w=\\frac{1}{2}mv^2', 'm', '\\frac{2w}{v^2}', '乘以 2，再除以 $v^2$'],
  ['s=\\frac{a}{1-q}', 'q', '1-\\frac{a}{s}', '$1-q=\\frac{a}{s}$'],
];

export const moreAlgebra = group('more-algebra', '代数（进阶）', [
  group('proportion', '正比例与反比例', [
    quiz('direct-proportion', '正比例', NUMBER, 'number', (d) => {
      const [k, a, b] = [fr(d.int(1, 9), d.int(1, 3)), d.int(1, 6) * 6, d.int(1, 9) * 3];
      return { q: `$y$ 与 $x$ 成正比，$x=${a}$ 时 $y=${k.times(a)}$，求 $x=${b}$ 时 $y$ 的值`, a: k.times(b), note: '$y=kx$，比值 $\\frac{y}{x}$ 不变' };
    }),
    quiz('inverse-proportion', '反比例', NUMBER, 'number', (d) => {
      const [a, y, b] = [d.int(2, 9), d.int(2, 12), d.int(2, 9)];
      return { q: `$y$ 与 $x$ 成反比，$x=${a}$ 时 $y=${y}$，求 $x=${b}$ 时 $y$ 的值`, a: fr(a * y, b), note: '$y=\\frac{k}{x}$，乘积 $xy$ 不变' };
    }),
    quiz('solve-proportion', '解比例', '输入 x。', 'number', (d) => {
      const [a, b, c] = [d.int(2, 12), d.int(2, 12), d.int(2, 12)];
      return { q: `$${a}:${b}=x:${c}$，求 $x$`, a: fr(a * c, b), note: '内项之积等于外项之积' };
    }),
    quiz('workers-days', '人数与天数', NUMBER, 'number', (d) => {
      const [people, days, more] = [d.int(3, 12), d.int(4, 12), d.int(2, 15)];
      return { q: `${people} 人 ${days} 天完成一项工作，每人效率相同，${more} 人需要多少天？`, a: fr(people * days, more), note: '工作总量不变：人数与天数成反比' };
    }),
  ]),
  group('scientific-notation', '科学记数法', [
    quiz('to-scientific', '写成科学记数法', SCIENTIFIC, 'tuple', (d) => {
      const [digits, n] = [d.int(1, 9) * 10 + d.int(1, 9), d.is() ? d.int(3, 8) : -d.int(2, 5)];
      return { q: `把 ${plainNumber(digits, n)} 写成 $a\\times10^n$`, a: tuple(digits / 10, n), note: '小数点移动几位，$|n|$ 就是几；大数的 $n$ 为正，小于 1 的数的 $n$ 为负' };
    }),
    quiz('scientific-product', '科学记数法的乘法', SCIENTIFIC, 'tuple', (d) => {
      const [a, b, m, n] = [d.int(11, 99), d.int(2, 9), d.int(-8, 9), d.int(-8, 9)];
      const isLarge = a * b >= 100;
      return { q: `把 $(${a / 10}\\times10^{${m}})\\times(${b}\\times10^{${n}})$ 写成 $a\\times10^n$`, a: tuple((a * b) / (isLarge ? 100 : 10), m + n + Number(isLarge)), note: '系数相乘，指数相加；系数不小于 10 时，再移一位小数点' };
    }, 45),
    quiz('scientific-quotient', '科学记数法的除法', SCIENTIFIC, 'tuple', (d) => {
      const [a, b, m, n] = [d.int(1, 9), d.pick([2, 4, 5, 8]), d.int(-8, 9), d.int(-8, 9)];
      const isSmall = a < b;
      return { q: `把 $\\frac{${a}\\times10^{${m}}}{${b}\\times10^{${n}}}$ 写成 $a\\times10^n$`, a: tuple((isSmall ? a * 10 : a) / b, m - n - Number(isSmall)), note: '系数相除，指数相减；系数小于 1 时，再移一位小数点' };
    }, 45),
  ]),
  group('expressions', '代数式', [
    quiz('evaluate-expression', '代入求值', NUMBER, 'number', (d) => {
      const [a, b, c, x, y] = [d.other(-5, 5), d.other(-5, 5), d.other(-5, 5), d.other(-4, 4), d.other(-4, 4)];
      return { q: `$x=${x}$，$y=${y}$，求 $${sum([a, 'x^2'], [b, 'xy'], [c, 'y'])}$ 的值`, a: a * x * x + b * x * y + c * y, note: '代入负数时加括号' };
    }, 40),
    quiz('like-terms', '合并同类项', '化简。', 'expanded', (d) => {
      const [a, b, c, e, f, g] = [d.int(1, 9), d.other(-9, 9), d.other(-9, 9), d.other(-9, 9), d.other(-9, 9), d.other(-9, 9)];
      return { q: `化简 $${sum([a, 'x'], [b, 'y'], [c, ''], [e, 'x'], [f, 'y'], [g, ''])}$`, a: sum([a + e, 'x'], [b + f, 'y'], [c + g, '']), note: '字母与指数都相同的项才能合并' };
    }),
    quiz('remove-brackets', '去括号', '去括号并化简。', 'expanded', (d) => {
      const [a, b, c, k, e, f] = [d.int(2, 6), d.other(-6, 6), d.other(-9, 9), d.int(2, 5), d.int(1, 6), d.other(-6, 6)];
      return { q: `化简 $${a}(${sum([1, 'x'], [b, ''])})-${k}(${sum([e, 'x'], [f, ''])})${signed(c)}$`, a: sum([a - k * e, 'x'], [a * b - k * f + c, '']), note: '括号前是负号时，括号里每一项都变号' };
    }, 45),
  ]),
  quiz('formulas', '公式变形', '输入用其他字母表示的式子。', 'value', (d) => {
    const [formula, letter, a, note] = d.pick(FORMULAS);
    return { q: `由 $${formula}$，用其他字母表示 $${letter}$`, a, note };
  }, 45),
  group('word-problems', '列方程解应用题', [
    quiz('chickens-rabbits', '鸡兔同笼', '输入鸡的只数。', 'number', (d) => {
      const [hens, rabbits] = [d.int(3, 30), d.int(3, 30)];
      return { q: `鸡和兔共 ${hens + rabbits} 只，共有 ${2 * hens + 4 * rabbits} 只脚，鸡有多少只？`, a: hens, note: '$x+y=$ 头数，$2x+4y=$ 脚数' };
    }, 60),
    quiz('meeting-time', '相遇问题', '输入小时数。', 'number', (d) => {
      const [a, b, t] = [d.int(4, 12) * 5, d.int(4, 12) * 5, fr(d.int(2, 9), 2)];
      return { q: `两地相距 $${t.times(a + b)}$ 千米，两车同时相向而行，速度分别为每小时 ${a} 千米和 ${b} 千米，几小时后相遇？`, a: t, note: '相向而行，速度相加' };
    }, 45),
    quiz('catch-up-time', '追及问题', '输入小时数。', 'number', (d) => {
      const [slow, more, lead] = [d.int(3, 10) * 2, d.int(1, 8) * 2, d.int(1, 4)];
      return { q: `甲以每小时 ${slow} 千米的速度先走 ${lead} 小时，乙再以每小时 ${slow + more} 千米的速度从同一地点追，乙几小时追上甲？`, a: fr(slow * lead, more), note: '$(v_2-v_1)t=$ 先走的路程' };
    }, 60),
    quiz('mixture', '溶液的混合', '输入克数。', 'number', (d) => {
      const [low, high, x] = [d.int(1, 3) * 5, d.int(6, 10) * 5, d.int(1, 9) * 20];
      const middle = d.int(low / 5 + 1, high / 5 - 1) * 5;
      return { q: `有浓度 ${low}% 的盐水 ${x} 克，加入多少克浓度 ${high}% 的盐水，浓度变为 ${middle}%？`, a: fr(x * (middle - low), high - middle), note: '混合前后盐的质量不变' };
    }, 90),
    quiz('two-prices', '两种票价', '输入成人票的张数。', 'number', (d) => {
      const [adults, children, price, less] = [d.int(5, 40), d.int(5, 40), d.int(4, 12) * 5, d.int(1, 3) * 5];
      return { q: `成人票每张 ${price} 元，儿童票每张 ${price - less} 元，共卖出 ${adults + children} 张，收入 ${adults * price + children * (price - less)} 元，成人票卖了多少张？`, a: adults, note: '张数一个方程，收入一个方程' };
    }, 90),
  ]),
  group('polynomial-division', '多项式除法', [
    quiz('remainder-theorem', '余数定理', '输入余数。', 'number', (d) => {
      const [a, b, c, e, r] = [d.int(1, 3), d.int(-5, 5), d.int(-5, 5), d.other(-9, 9), d.other(-3, 3)];
      return { q: `求 $${poly([a, b, c, e])}$ 除以 $${sum([1, 'x'], [-r, ''])}$ 的余数`, a: a * r ** 3 + b * r * r + c * r + e, note: '$f(x)$ 除以 $x-a$ 的余数是 $f(a)$' };
    }, 45),
    quiz('polynomial-quotient', '商式', '输入商式。', 'expanded', (d) => {
      const [a, b, c, r, rest] = [d.int(1, 3), d.int(-5, 5), d.other(-6, 6), d.other(-4, 4), d.int(-9, 9)];
      return { q: `求 $${poly([a, b - a * r, c - b * r, rest - c * r])}$ 除以 $${sum([1, 'x'], [-r, ''])}$ 的商式`, a: poly([a, b, c]), note: '用长除法，或用综合除法' };
    }, 75),
    quiz('factor-theorem', '因式定理', '输入 k。', 'number', (d) => {
      const [b, c, r] = [d.int(-5, 5), d.int(-9, 9), d.other(-3, 3)];
      return { q: `$${sum([1, 'x'], [-r, ''])}$ 是 $${sum([1, 'x^3'], [b, 'x^2'], [1, 'kx'], [c, ''])}$ 的因式，求 $k$`, a: fr(-(r ** 3 + b * r * r + c), r), note: '$x-a$ 是 $f(x)$ 的因式，当且仅当 $f(a)=0$' };
    }, 50),
  ]),
  group('polynomial-equations', '高次方程', [
    quiz('cubic-equation', '三次方程', '输入所有实数解。', 'list', (d) => {
      const [a, b, c] = d.several(3, -5, 5);
      return { q: `$${poly([1, -(a + b + c), a * b + b * c + c * a, -a * b * c])}=0$`, a: `${a},${b},${c}`, note: '整数解是常数项的因数。先试出一个解，再除以 $x-a$' };
    }, 90),
    quiz('biquadratic-equation', '双二次方程', '输入所有实数解。', 'list', (d) => {
      const [a, b] = d.several(2, 1, 6);
      if (d.is(0.4)) return { q: `$${poly([1, 0, b - a * a, 0, -a * a * b])}=0$`, a: `-${a},${a}`, note: '设 $t=x^2$，$t$ 的负数解要舍去' };
      return { q: `$${poly([1, 0, -(a * a + b * b), 0, a * a * b * b])}=0$`, a: `-${b},-${a},${a},${b}`, note: '设 $t=x^2$，先解关于 $t$ 的二次方程' };
    }, 75),
    quiz('grouped-equation', '分组分解', '输入所有实数解。', 'list', (d) => {
      const [a, b] = [d.int(1, 5), d.other(-6, 6, -5, 5)];
      const roots = [...new Set([-a, a, b])];
      return { q: `$${poly([1, -b, -a * a, a * a * b])}=0$`, a: roots.join(','), note: '前两项与后两项分组：$(x-b)(x^2-a^2)=0$' };
    }, 75),
  ]),
  group('radical-equations', '无理方程', [
    quiz('root-equals-line', '一个根式', '输入所有实数解。', 'list', (d) => {
      const [m, b] = [d.int(2, 6), d.int(-4, 4)];
      return { q: `$\\sqrt{${sum([1, 'x'], [m * m - m + b, ''])}}=${sum([1, 'x'], [b, ''])}$`, a: m - b, note: '两边平方后必须检验，右边不能为负' };
    }, 75),
    quiz('two-roots-equation', '两个根式', '输入所有实数解。', 'list', (d) => {
      const [p, k] = [d.int(1, 7), d.int(1, 4)];
      return { q: `$\\sqrt{x${signed((p + k) ** 2 - p * p)}}-\\sqrt{x}=${k}$`, a: p * p, note: '先移项，使每边只有一个根式，再平方' };
    }, 75),
  ]),
  fractionOperations,
  fractionEquations,
  systemCases,
  group('partial-fraction-split', '部分分式', [
    quiz('split-two-factors', '两个一次因式', '输入 A, B。', 'tuple', (d) => {
      const [[a, b], A, B] = [d.shuffled(d.several(2, -5, 5)), d.other(-6, 6), d.other(-6, 6)];
      return { q: `$\\frac{${sum([A + B, 'x'], [-A * b - B * a, ''])}}{${from(a)}${from(b)}}=\\frac{A}{${sum([1, 'x'], [-a, ''])}}+\\frac{B}{${sum([1, 'x'], [-b, ''])}}$，求 $A$、$B$`, a: tuple(A, B), note: '去分母后，分别代入使一个分母为 0 的 $x$' };
    }, 75),
    quiz('split-double-factor', '重复的因式', '输入 A, B。', 'tuple', (d) => {
      const [a, A, B] = [d.other(-5, 5), d.other(-6, 6), d.other(-9, 9)];
      return { q: `$\\frac{${sum([A, 'x'], [B - A * a, ''])}}{${from(a)}^2}=\\frac{A}{${sum([1, 'x'], [-a, ''])}}+\\frac{B}{${from(a)}^2}$，求 $A$、$B$`, a: tuple(A, B), note: '分子等于 $A(x-a)+B$' };
    }, 60),
    quiz('split-quadratic-factor', '二次因式', '输入 A, B, C。', 'tuple', (d) => {
      const [a, c, A, B, C] = [d.other(-3, 3), d.int(1, 5), d.other(-4, 4), d.other(-4, 4), d.other(-5, 5)];
      return { q: `$\\frac{${poly([A + B, C - a * B, A * c - a * C])}}{${from(a)}(x^2+${c})}=\\frac{A}{${sum([1, 'x'], [-a, ''])}}+\\frac{Bx+C}{x^2+${c}}$，求 $A$、$B$、$C$`, a: tuple(A, B, C), note: '先代入 $x=a$ 求 $A$，再比较系数' };
    }, 120),
  ]),
]);

const CONDITIONS: [string, string, 1 | 2 | 3 | 4, string][] = [
  ['x>2', 'x>1', 1, '$x>2$ 推出 $x>1$，反之不成立'],
  ['x^2=4', 'x=2', 2, '$x^2=4$ 也可以是 $x=-2$'],
  ['x^2=1', '|x|=1', 3, '两者的解相同'],
  ['x>0', 'x<1', 4, '$x=2$ 与 $x=-1$ 各是一个反例'],
  ['x=3', 'x^2-9=0', 1, '$x=-3$ 也满足后者'],
  ['ab=0', 'a=0', 2, '也可以是 $b=0$'],
  ['ab>0', 'a>0,\\;b>0', 2, '$a$、$b$ 也可以都为负'],
  ['a>b', 'a^3>b^3', 3, '$y=x^3$ 在实数集上递增'],
  ['a>b', 'a^2>b^2', 4, '$1>-2$，但 $1<4$；$(-2)^2>1^2$，但 $-2<1$'],
  ['a>b>0', 'a^2>b^2', 1, '$a=-2$、$b=1$ 说明反之不成立'],
  ['x\\in A\\cap B', 'x\\in A', 1, '交集是 $A$ 的子集'],
  ['x\\in A\\cup B', 'x\\in A', 2, '$A$ 是并集的子集'],
  ['A\\cap B=A', 'A\\subseteq B', 3, '两者等价'],
  ['x\\ne0', 'x(x-1)\\ne0', 2, '$x=1$ 时前者成立，后者不成立'],
  ['\\sin x=0', 'x=0', 2, '$x=\\pi$ 也满足前者'],
  ['x<-1', '|x|>1', 1, '$x=2$ 也满足后者'],
];
const CONDITION_NAMES = ['充分不必要', '必要不充分', '充要', '既不充分也不必要'];
const TRUTH: [string, string, (p: boolean, q: boolean) => boolean, string][] = [
  ['p\\land q', '“且”', (p, q) => p && q, '“且”只在两者都真时为真'],
  ['p\\lor q', '“或”', (p, q) => p || q, '“或”只在两者都假时为假'],
  ['\\lnot p\\land q', '“非 p 且 q”', (p, q) => !p && q, '先求 $\\lnot p$'],
  ['p\\lor\\lnot q', '“p 或非 q”', (p, q) => p || !q, '先求 $\\lnot q$'],
  ['\\lnot(p\\land q)', '“非（p 且 q）”', (p, q) => !(p && q), '$\\lnot(p\\land q)$ 就是 $\\lnot p\\lor\\lnot q$'],
  ['\\lnot(p\\lor q)', '“非（p 或 q）”', (p, q) => !(p || q), '$\\lnot(p\\lor q)$ 就是 $\\lnot p\\land\\lnot q$'],
  ['p\\Rightarrow q', '“若 p 则 q”', (p, q) => !p || q, '只在 $p$ 真而 $q$ 假时为假'],
  ['q\\Rightarrow p', '“若 q 则 p”', (p, q) => !q || p, '只在 $q$ 真而 $p$ 假时为假'],
];
/** What a proof by induction adds to the left side for the next number. */
const ADDED: [string, string, string][] = [
  ['1+2+\\cdots+n', 'k+1', '最后一项是 $n$'],
  ['1+3+\\cdots+(2n-1)', '2k+1', '$2(k+1)-1=2k+1$'],
  ['1^2+2^2+\\cdots+n^2', '(k+1)^2', '最后一项是 $n^2$'],
  ['1^3+2^3+\\cdots+n^3', '(k+1)^3', '最后一项是 $n^3$'],
  ['1\\cdot2+2\\cdot3+\\cdots+n(n+1)', '(k+1)(k+2)', '最后一项是 $n(n+1)$'],
  ['1+2+2^2+\\cdots+2^n', '2^{k+1}', '最后一项是 $2^n$'],
  ['\\frac{1}{1\\cdot2}+\\frac{1}{2\\cdot3}+\\cdots+\\frac{1}{n(n+1)}', '\\frac{1}{(k+1)(k+2)}', '最后一项是 $\\frac{1}{n(n+1)}$'],
  ['1+2+3+\\cdots+2n', '4k+3', '多了两项：$(2k+1)+(2k+2)$'],
  ['1-2+3-4+\\cdots+(2n-1)-2n', '-1', '多了两项：$(2k+1)-(2k+2)$'],
  ['\\frac{1}{n+1}+\\frac{1}{n+2}+\\cdots+\\frac{1}{2n}', '\\frac{1}{2k+1}-\\frac{1}{2k+2}', '多了 $\\frac{1}{2k+1}+\\frac{1}{2k+2}$，少了 $\\frac{1}{k+1}$'],
];

export const logic = group('logic', '逻辑与证明', [
  group('statements', '命题', [
    quiz('truth-value', '复合命题的真假', YES_NO, 'word', (d) => {
      const [[text, , holds, note], p, q] = [d.pick(TRUTH), d.is(), d.is()];
      return { q: `$p$ 为${p ? '真' : '假'}，$q$ 为${q ? '真' : '假'}，$${text}$ 为真吗？`, a: yes(holds(p, q)), note };
    }, 20),
    claims('related-statements', '逆命题、否命题与逆否命题', [
      ['“若 $p$ 则 $q$”的逆否命题是“若 $\\lnot q$ 则 $\\lnot p$”', true, '交换条件与结论，并且都否定'],
      ['“若 $p$ 则 $q$”的逆命题是“若 $\\lnot p$ 则 $\\lnot q$”', false, '逆命题是“若 $q$ 则 $p$”，所写的是否命题'],
      ['原命题与它的逆否命题同真同假', true, '两者等价'],
      ['原命题为真时，逆命题一定为真', false, '例如“若 $x=2$ 则 $x^2=4$”'],
      ['一个命题的逆命题与否命题同真同假', true, '它们互为逆否命题'],
      ['“若 $x>1$ 则 $x^2>1$”的逆命题为真', false, '$x=-2$ 是反例'],
      ['“若 $x=0$ 则 $xy=0$”的逆否命题为真', true, '原命题为真'],
      ['“若 $p$ 则 $q$”的否定是“若 $p$ 则 $\\lnot q$”', false, '它的否定是“$p$ 成立而 $q$ 不成立”'],
    ]),
  ]),
  quiz('necessary-sufficient', '充分条件与必要条件', '输入 1 充分不必要、2 必要不充分、3 充要、4 既不充分也不必要。', 'word', (d) => {
    const [p, q, kind, note] = d.pick(CONDITIONS);
    return { q: `$${p}$ 是 $${q}$ 的什么条件？`, a: [`${kind}`, CONDITION_NAMES[kind - 1], `${CONDITION_NAMES[kind - 1]}条件`], note };
  }, 40),
  group('quantifiers', '量词', [
    claims('quantified-statements', '含量词的命题的真假', [
      ['$\\forall x\\in\\mathbb{R},\\;x^2\\ge0$', true, '实数的平方不为负'],
      ['$\\forall x\\in\\mathbb{R},\\;x^2>0$', false, '$x=0$ 是反例'],
      ['$\\exists x\\in\\mathbb{R},\\;x^2=2$', true, '$x=\\sqrt{2}$'],
      ['$\\exists x\\in\\mathbb{Q},\\;x^2=2$', false, '$\\sqrt{2}$ 是无理数'],
      ['$\\exists x\\in\\mathbb{R},\\;x^2+x+1=0$', false, '$\\Delta=-3<0$'],
      ['$\\forall x\\in\\mathbb{R},\\;x^2+1\\ge2x$', true, '$(x-1)^2\\ge0$'],
      ['$\\forall x\\in\\mathbb{R}\\;\\exists y\\in\\mathbb{R},\\;y>x$', true, '取 $y=x+1$'],
      ['$\\exists y\\in\\mathbb{R}\\;\\forall x\\in\\mathbb{R},\\;y>x$', false, '没有最大的实数。两个量词的次序不能交换'],
      ['$\\forall n\\in\\mathbb{N},\\;n^2+n$ 为偶数', true, '$n(n+1)$ 是两个相邻整数之积'],
      ['$\\exists x\\in\\mathbb{R},\\;\\sin x=2$', false, '$|\\sin x|\\le1$'],
    ]),
    claims('negated-quantifiers', '含量词的命题的否定', [
      ['“$\\forall x,\\;p(x)$”的否定是“$\\exists x,\\;\\lnot p(x)$”', true, '量词改变，结论否定'],
      ['“$\\forall x,\\;p(x)$”的否定是“$\\forall x,\\;\\lnot p(x)$”', false, '量词也要改变'],
      ['“$\\exists x,\\;x^2<0$”的否定是“$\\forall x,\\;x^2\\ge0$”', true, '$<$ 的否定是 $\\ge$'],
      ['“$\\forall x,\\;x>1$”的否定是“$\\exists x,\\;x<1$”', false, '$x>1$ 的否定是 $x\\le1$'],
      ['“$\\forall x\\;\\exists y,\\;p(x,y)$”的否定是“$\\exists x\\;\\forall y,\\;\\lnot p(x,y)$”', true, '从左到右，每个量词都改变'],
      ['“所有的鸟都会飞”的否定是“所有的鸟都不会飞”', false, '否定是“有的鸟不会飞”'],
      ['“有的三角形是直角三角形”的否定是“每个三角形都不是直角三角形”', true, '“有”的否定是“都没有”'],
      ['一个命题与它的否定可以同时为假', false, '两者总是一真一假'],
    ]),
  ]),
  group('proofs', '证明方法', [
    claims('proof-methods', '证明的逻辑', [
      ['反证法先假设结论不成立', true, '然后推出矛盾'],
      ['要说明“所有”的命题为假，一个反例就够了', true, '它的否定是一个“存在”的命题'],
      ['要证明“所有”的命题为真，检验很多例子就够了', false, '例子再多也不是全部'],
      ['证明“若 $p$ 则 $q$”时，可以改证“若 $\\lnot q$ 则 $\\lnot p$”', true, '逆否命题与原命题等价'],
      ['证明“若 $p$ 则 $q$”时，可以改证“若 $q$ 则 $p$”', false, '逆命题与原命题不等价'],
      ['要证明“当且仅当”，两个方向都要证明', true, '$p\\Rightarrow q$ 与 $q\\Rightarrow p$'],
      ['从要证明的等式出发推出 $0=0$，就证明了这个等式', false, '只有每一步都可逆时才行。由 $1=-1$ 平方也得 $1=1$'],
      ['证明 $\\sqrt{2}$ 是无理数时，假设 $\\sqrt{2}=\\frac{p}{q}$，其中 $p$、$q$ 互质', true, '最后推出 $p$、$q$ 都是偶数，矛盾'],
    ]),
    claims('number-claims', '能证明的命题', [
      ['两个奇数之和是偶数', true, '$(2a+1)+(2b+1)=2(a+b+1)$'],
      ['两个奇数之积是奇数', true, '$(2a+1)(2b+1)=2(2ab+a+b)+1$'],
      ['两个无理数之和一定是无理数', false, '$\\sqrt{2}+(-\\sqrt{2})=0$'],
      ['有理数与无理数之和一定是无理数', true, '否则，无理数会是两个有理数之差'],
      ['若 $n^2$ 是偶数，则 $n$ 是偶数', true, '逆否命题：奇数的平方是奇数'],
      ['若 $n^2$ 是 4 的倍数，则 $n$ 是 4 的倍数', false, '$n=2$ 是反例'],
      ['三个连续整数之积是 6 的倍数', true, '其中有偶数，也有 3 的倍数'],
      ['两个无理数之积一定是无理数', false, '$\\sqrt{2}\\cdot\\sqrt{2}=2$'],
      ['对每个正整数 $n$，$n^2+n+41$ 都是质数', false, '$n=41$ 时是 41 的倍数'],
    ]),
  ]),
  group('induction-proofs', '数学归纳法', [
    quiz('induction-next-term', '从 k 到 k+1', '输入 k 的表达式。', 'value', (d) => {
      const [left, a, note] = d.pick(ADDED);
      return { q: `用数学归纳法时，左边是 $${left}$，从 $n=k$ 到 $n=k+1$ 左边增加了多少？`, a, note };
    }, 45),
    claims('induction-rules', '归纳法的步骤', [
      ['只证明“$n=k$ 成立推出 $n=k+1$ 成立”就够了', false, '还要证明第一个值成立'],
      ['第一步总是 $n=1$', false, '从命题成立的第一个整数开始，例如 $n=0$ 或 $n=4$'],
      ['第二步可以用“$n=k$ 时成立”作为条件', true, '这就是归纳假设'],
      ['在强归纳法中，可以假设命题对所有不大于 $k$ 的值都成立', true, '它与普通的归纳法等价'],
      ['$2^n>n^2$ 可以从 $n=3$ 开始归纳', false, '$2^3<3^2$，$2^4=4^2$，要从 $n=5$ 开始'],
      ['归纳法能证明对每个正整数 $n$ 成立的命题', true, '第一步与第二步合起来到达每个 $n$'],
      ['归纳法可以直接证明对每个实数 $x$ 成立的命题', false, '它一步一步走过整数'],
      ['若命题对 $n=1$、$n=2$ 成立，且由 $n=k$ 推出 $n=k+2$，则对每个正整数成立', true, '奇数与偶数各有一个起点'],
    ]),
  ]),
]);

/** Increasing rules x^3+ax-b, and the whole number before their zero. */
const cubicAt = (a: number, b: number, x: number) => x ** 3 + a * x - b;

export const moreFunctions = group('more-functions', '函数（进阶）', [
  graphTransforms,
  mapKinds,
  group('polynomial-functions', '多项式函数的图象', [
    quiz('end-behavior', '两端的走向', YES_NO, 'word', (d) => {
      const [n, a, b, c, isLeft, isUp] = [d.int(2, 6), d.other(-5, 5), d.other(-9, 9), d.int(-9, 9), d.is(), d.is()];
      const goesUp = a * (isLeft && n % 2 ? -1 : 1) > 0;
      return { q: `$f(x)=${sum([a, power('x', n)], [b, 'x'], [c, ''])}$，当 $x\\to${isLeft ? '-' : '+'}\\infty$ 时，$f(x)\\to${isUp ? '+' : '-'}\\infty$ 吗？`, a: yes(goesUp === isUp), note: '只看最高次项：次数的奇偶与系数的正负' };
    }, 25),
    quiz('crosses-axis', '穿过还是相切', YES_NO, 'word', (d) => {
      const [[a, b], m, n, isFirst] = [d.several(2, -5, 5), d.int(1, 4), d.int(1, 4), d.is()];
      const part = (value: number, times: number) => `${from(value)}${times > 1 ? `^{${times}}` : ''}`;
      return { q: `$f(x)=${part(a, m)}${part(b, n)}$ 的图象在 $x=${isFirst ? a : b}$ 处穿过 $x$ 轴吗？`, a: yes((isFirst ? m : n) % 2 === 1), note: '因式的次数为奇数时穿过，为偶数时不穿过' };
    }, 25),
    quiz('most-turning-points', '最多有几个极值点', NUMBER, 'number', (d) => {
      const [n, a, b, c] = [d.int(2, 8), d.other(-5, 5), d.other(-9, 9), d.other(-9, 9)];
      return { q: `多项式 $${sum([a, power('x', n)], [b, 'x'], [c, ''])}$ 的次数是 $${n}$，${n} 次多项式的图象最多有几个极值点？`, a: n - 1, note: '导数是 $n-1$ 次多项式，最多有 $n-1$ 个零点' };
    }, 20),
  ]),
  group('rational-functions', '有理函数与渐近线', [
    quiz('vertical-asymptotes', '铅直渐近线', '输入所有铅直渐近线的 x 值。', 'list', (d) => {
      const [a, b, c] = d.shuffled(d.several(3, -6, 6));
      const hasHole = d.is();
      return { q: `求 $y=\\frac{${hasHole ? from(c) : d.int(1, 9)}}{${from(a)}${from(b)}}$ 的铅直渐近线 $x=$ ?`, a: `${a},${b}`, note: '分母为 0 而分子不为 0 的地方' };
    }, 30),
    quiz('asymptote-or-hole', '可去间断点', '输入空心点的坐标 (x, y)。', 'tuple', (d) => {
      const [a, b, c] = d.shuffled(d.several(3, -5, 5));
      return { q: `求 $y=\\frac{${from(a)}${from(b)}}{${from(a)}${from(c)}}$ 图象上的空心点`, a: tuple(a, fr(a - b, a - c)), note: '约去相同的因式，再代入' };
    }, 45),
    quiz('horizontal-asymptote', '水平渐近线', '输入 y 的值。', 'number', (d) => {
      const [a, b, c, e, n, isLower] = [d.other(-9, 9), d.other(-9, 9), d.int(1, 9), d.other(-9, 9), d.int(1, 3), d.is(0.25)];
      return { q: `求 $y=\\frac{${sum([a, power('x', n)], [b, ''])}}{${sum([c, power('x', isLower ? n + 1 : n)], [e, ''])}}$ 的水平渐近线 $y=$ ?`, a: isLower ? 0 : fr(a, c), note: '次数相同时，为最高次项系数之比；分母次数较高时，为 0' };
    }, 30),
    quiz('slant-asymptote', '斜渐近线', '输入直线的方程。', 'value', (d) => {
      const [a, b, c, r] = [d.other(-3, 3), d.int(-5, 5), d.other(-3, 3), d.other(-9, 9)];
      return { q: `求 $y=\\frac{${poly([a, b - a * c, r - b * c])}}{${sum([1, 'x'], [-c, ''])}}$ 的斜渐近线`, a: `y=${sum([a, 'x'], [b, ''])}`, note: '用除法写成 $ax+b+\\frac{r}{x-c}$' };
    }, 60),
  ]),
  group('function-zeros', '零点与交点', [
    quiz('zero-between', '零点所在的区间', '输入整数 n。', 'number', (d) => {
      for (;;) {
        const [a, b] = [d.int(0, 6), d.other(-30, 60)];
        const n = Array.from({ length: 12 }, (_, place) => place - 6).find((low) => cubicAt(a, b, low) < 0 && cubicAt(a, b, low + 1) > 0);
        if (n !== undefined) return { q: `$f(x)=${poly([1, 0, a, -b])}$ 的零点在 $(n,n+1)$ 内，求整数 $n$`, a: n, note: '$f(n)$ 与 $f(n+1)$ 异号' };
      }
    }, 45),
    quiz('curve-line-meet', '抛物线与直线的交点', '输入所有交点的 x 值。', 'list', (d) => {
      const [[a, b], m, n] = [d.several(2, -6, 6), d.other(-4, 4), d.int(-6, 6)];
      return { q: `求 $y=${poly([1, m - a - b, n + a * b])}$ 与 $y=${sum([m, 'x'], [n, ''])}$ 的交点的横坐标`, a: `${a},${b}`, note: '令两式相等，再解方程' };
    }, 60),
    quiz('solutions-by-graph', '用图象数解的个数', '输入实数解的个数。', 'number', (d) => {
      const [a, k] = [d.int(1, 9), d.int(-2, 11)];
      return { q: `方程 $|x^2-${a}|=${k}$ 有几个实数解？`, a: k < 0 ? 0 : k === 0 ? 2 : k < a ? 4 : k === a ? 3 : 2, note: `$y=|x^2-${a}|$ 在 $x=0$ 处的值为 ${a}，最小值为 0` };
    }, 40),
  ]),
  group('hyperbolic-functions', '双曲函数', [
    quiz('hyperbolic-value', '双曲函数的值', VALUE, 'value', (d) => {
      const [a, name] = [d.int(2, 9), d.pick(['sinh', 'cosh', 'tanh'])];
      const [s, c] = [fr(a * a - 1, 2 * a), fr(a * a + 1, 2 * a)];
      return { q: `求 $\\${name}(\\ln ${a})$`, a: name === 'sinh' ? s : name === 'cosh' ? c : s.over(c), note: '$\\sinh x=\\frac{e^x-e^{-x}}{2}$，$\\cosh x=\\frac{e^x+e^{-x}}{2}$' };
    }, 40),
    quiz('hyperbolic-from-other', '由一个值求另一个', VALUE, 'value', (d) => {
      const [[x, y, r], isCosh] = [d.pick(TRIPLES), d.is()];
      const [p, q] = d.is() ? [x, y] : [y, x];
      if (isCosh) return { q: `$\\sinh x=${fr(p, q)}$，求 $\\cosh x$`, a: fr(r, q), note: '$\\cosh^2x-\\sinh^2x=1$' };
      return { q: `$\\cosh x=${fr(r, q)}$，$x>0$，求 $\\tanh x$`, a: fr(p, r), note: '先由 $\\cosh^2x-\\sinh^2x=1$ 求 $\\sinh x$' };
    }, 45),
    quiz('inverse-hyperbolic', '反双曲函数', '输入一个对数，例如 ln(3)。', 'value', (d) => {
      const [x, y, r] = d.pick(TRIPLES);
      const [p, q] = d.is() ? [x, y] : [y, x];
      if (d.is()) return { q: `$\\sinh x=${fr(p, q)}$，求 $x$`, a: fr(p + r, q).d === 1 ? `\\ln ${fr(p + r, q)}` : `\\ln\\left(${fr(p + r, q)}\\right)`, note: '$x=\\ln\\left(a+\\sqrt{a^2+1}\\right)$' };
      return { q: `$\\tanh x=${fr(p, r)}$，求 $x$`, a: `\\frac{1}{2}\\ln\\left(${fr(r + p, r - p)}\\right)`, note: '$x=\\frac{1}{2}\\ln\\frac{1+a}{1-a}$' };
    }, 60),
    claims('hyperbolic-identities', '双曲函数的性质', [
      ['$\\cosh^2x-\\sinh^2x=1$', true, '与 $\\cos^2x+\\sin^2x=1$ 差一个符号'],
      ['$\\cosh x$ 是奇函数', false, '$\\cosh(-x)=\\cosh x$，是偶函数'],
      ['$\\sinh2x=2\\sinh x\\cosh x$', true, '与正弦的倍角公式相同'],
      ['$\\cosh2x=\\cosh^2x-\\sinh^2x$', false, '$\\cosh2x=\\cosh^2x+\\sinh^2x$'],
      ['对每个 $x$，$\\cosh x\\ge1$', true, '最小值在 $x=0$'],
      ['$|\\tanh x|<1$', true, '$|\\sinh x|<\\cosh x$'],
      ['$\\cosh x+\\sinh x=e^x$', true, '由定义相加'],
      ['$\\sinh x$ 是周期函数', false, '它在实数集上递增'],
    ]),
  ]),
]);

const LETTER_SETS = [[2, 1, 1], [2, 2], [2, 2, 1], [3, 1, 1], [3, 2], [2, 2, 2], [3, 2, 1], [4, 2, 1], [3, 3, 1], [4, 4, 2, 1]];

export const moreCounting = group('more-counting', '计数（进阶）', [
  countingPrinciples,
  group('restricted-counting', '有限制的计数', [
    quiz('stand-together', '相邻问题', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(4, 7), d.int(2, 3)];
      return { q: `${n} 人排成一排，其中指定的 ${k} 人必须相邻，有多少种排法？`, a: factorial(n - k + 1) * factorial(k), note: '把相邻的人看作一个整体，再排内部' };
    }, 45),
    quiz('stand-apart', '不相邻问题', NUMBER, 'number', (d) => {
      const k = d.int(2, 3);
      const n = d.int(2 * k, 7);
      return { q: `${n} 人排成一排，其中指定的 ${k} 人两两不相邻，有多少种排法？`, a: (factorial(n - k) * factorial(n - k + 1)) / factorial(n - 2 * k + 1), note: '先排其他人，再把这些人插入空隙' };
    }, 60),
    quiz('digits-no-repeat', '组成数字', NUMBER, 'number', (d) => {
      const [top, size, isEven] = [d.int(4, 7), d.int(2, 4), d.is()];
      const all = top * (factorial(top) / factorial(top - size + 1));
      const count = Array.from({ length: 10 ** size }, (_, value) => `${value}`).filter((text) => text.length === size && new Set(text).size === size && [...text].every((digit) => Number(digit) <= top) && Number(text) % 2 === 0).length;
      return { q: `用数字 $0,1,\\ldots,${top}$ 可以组成多少个没有重复数字的 ${size} 位${isEven ? '偶' : ''}数？`, a: isEven ? count : all, note: isEven ? '分末位是 0 与不是 0 两类，首位不能是 0' : '首位不能是 0' };
    }, 75),
    quiz('at-least-one-woman', '至少一名', NUMBER, 'number', (d) => {
      const [men, women, k] = [d.int(3, 7), d.int(2, 5), d.int(2, 3)];
      return { q: `从 ${men} 名男生和 ${women} 名女生中选 ${k} 人，至少有一名女生，有多少种选法？`, a: choose(men + women, k) - choose(men, k), note: '总数减去全是男生的选法' };
    }, 45),
  ]),
  group('pigeonhole', '抽屉原理', [
    quiz('socks-needed', '至少取几个', NUMBER, 'number', (d) => {
      const [colors, k, each] = [d.int(3, 8), d.int(2, 4), d.int(6, 15)];
      return { q: `袋中有 ${colors} 种颜色的球，每种 ${each} 个，至少取出几个，才能保证有 ${k} 个同色？`, a: colors * (k - 1) + 1, note: '最坏的情形：每种颜色各取 $k-1$ 个，再多取一个' };
    }, 30),
    quiz('fullest-box', '最多的抽屉', NUMBER, 'number', (d) => {
      const [n, boxes] = [d.int(10, 100), d.int(3, 12)];
      return { q: `把 ${n} 个球放进 ${boxes} 个盒子，必有一个盒子至少有几个球？（填能保证的最大的数）`, a: Math.ceil(n / boxes), note: '$\\lceil n/k\\rceil$，即除法的结果向上取整' };
    }, 25),
    quiz('people-needed', '需要多少人', NUMBER, 'number', (d) => {
      const [[text, boxes], k] = [d.pick<[string, number]>([['出生在同一个月', 12], ['生于星期几相同', 7], ['生肖相同', 12], ['生于同一个季节（四季）', 4], ['年龄的个位数字相同', 10]]), d.int(2, 6)];
      return { q: `至少要有几个人，才能保证其中有 ${k} 人${text}？`, a: boxes * (k - 1) + 1, note: '抽屉数 $\\times(k-1)+1$' };
    }, 30),
  ]),
  group('multinomials', '多项式系数与分组', [
    quiz('letters-with-repeats', '有重复字母的排列', NUMBER, 'number', (d) => {
      const counts = d.pick(LETTER_SETS);
      const letters = d.shuffled(counts.flatMap((count, place) => Array.from({ length: count }, () => 'ABCD'[place])));
      const size = letters.length;
      return { q: `字母 $${letters.join('\\,')}$ 排成一排，有多少种不同的排法？`, a: counts.reduce((all, count) => all / factorial(count), factorial(size)), note: '$\\frac{n!}{n_1!\\,n_2!\\cdots}$' };
    }, 45),
    quiz('trinomial-coefficient', '三项展开式的系数', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.int(1, 3), d.int(1, 3), d.int(1, 2)];
      const n = a + b + c;
      return { q: `求 $(x+y+z)^{${n}}$ 中 $${[power('x', a), power('y', b), power('z', c)].join('')}$ 的系数`, a: factorial(n) / factorial(a) / factorial(b) / factorial(c), note: '$\\frac{n!}{a!\\,b!\\,c!}$' };
    }, 40),
    quiz('split-in-teams', '平均分组', NUMBER, 'number', (d) => {
      const [[size, teams], isNamed] = [d.pick([[2, 2], [3, 2], [2, 3], [4, 2], [3, 3], [2, 4], [5, 2]]), d.is()];
      const all = factorial(size * teams) / factorial(size) ** teams;
      return { q: `把 ${size * teams} 人平均分成 ${teams} 组，每组 ${size} 人，${isNamed ? '各组去不同的城市' : '各组没有区别'}，有多少种分法？`, a: isNamed ? all : all / factorial(teams), note: '组没有区别时，要再除以组数的阶乘' };
    }, 60),
  ]),
]);

export const moreSequences = group('sequences-and-limits', '数列的极限', [
  group('sequence-limits', '数列的极限', [
    quiz('limit-of-quotient', '有理式的极限', NUMBER, 'number', (d) => {
      const [p, a, b, c, e, isLower] = [d.int(1, 3), d.other(-9, 9), d.other(-9, 9), d.int(1, 9), d.other(-9, 9), d.is(0.25)];
      return { q: `求 $${limit('\\infty', `\\frac{${sum([a, power('n', p)], [b, ''])}}{${sum([c, power('n', p + Number(isLower))], [e, ''])}}`, 'n')}$`, a: isLower ? 0 : fr(a, c), note: '分子、分母同除以 $n$ 的最高次幂' };
    }, 30),
    quiz('limit-of-powers', '幂的极限', NUMBER, 'number', (d) => {
      const [a, [low, high], b, c] = [d.other(-5, 5), d.several(2, 2, 9), d.other(-5, 5), d.int(1, 5)];
      return { q: `求 $${limit('\\infty', `\\frac{${sum([a, `\\cdot ${high}^n`], [b, `\\cdot ${low}^n`]).replace(/(^|[+-])\\cdot /g, '$1')}}{${sum([c, `\\cdot ${high}^n`]).replace(/(^|[+-])\\cdot /g, '$1')}+${low}^n}`, 'n')}$`, a: fr(a, c), note: '同除以底数最大的幂，其余的幂趋于 0' };
    }, 45),
    quiz('limit-of-root-gap', '根式之差的极限', NUMBER, 'number', (d) => {
      const [a, b] = [d.other(-9, 9), d.int(-9, 9)];
      return { q: `求 $${limit('\\infty', `\\left(\\sqrt{${sum([1, 'n^2'], [a, 'n'], [b, ''])}}-n\\right)`, 'n')}$`, a: fr(a, 2), note: '分子有理化：$\\frac{an+b}{\\sqrt{n^2+an+b}+n}$' };
    }, 60),
    quiz('limit-to-e', '与 e 有关的数列', '输入精确值，例如 e^2。', 'value', (d) => {
      const [a, b] = [d.other(-5, 5), d.int(1, 4)];
      return { q: `求 $${limit('\\infty', `\\left(1${a < 0 ? '-' : '+'}\\frac{${Math.abs(a)}}{n}\\right)^{${b === 1 ? '' : b}n}`, 'n')}$`, a: `e^{${a * b}}`, note: '$\\lim\\left(1+\\frac{a}{n}\\right)^n=e^a$' };
    }, 30),
  ]),
  group('monotone-sequences', '单调有界数列', [
    quiz('recursive-limit', '递推数列的极限', NUMBER, 'number', (d) => {
      const [limitOf, k] = [d.int(2, 9), d.int(1, 3)];
      const c = limitOf * limitOf - k * limitOf;
      if (c <= 0) return { q: `$a_1=1$，$a_{n+1}=\\sqrt{${limitOf}a_n}$，数列收敛，求它的极限`, a: limitOf, note: '设极限为 $L$，在递推式两边取极限：$L=\\sqrt{cL}$' };
      return { q: `$a_1=1$，$a_{n+1}=\\sqrt{${sum([k, 'a_n'], [c, ''])}}$，数列收敛，求它的极限`, a: limitOf, note: '数列单调有界。设极限为 $L$，在递推式两边取极限，舍去负根' };
    }, 60),
    quiz('linear-recursion-limit', '一次递推的极限', NUMBER, 'number', (d) => {
      const [p, c, first] = [fr(d.pick([1, 1, 2, -1]), d.int(2, 5)), d.other(-9, 9), d.int(0, 9)];
      if (Math.abs(p.value) >= 1) return { q: `$a_1=${first}$，$a_{n+1}=\\frac{1}{2}a_n${signed(c)}$，求数列的极限`, a: 2 * c, note: '解 $L=\\frac{1}{2}L+c$' };
      return { q: `$a_1=${first}$，$a_{n+1}=${p}a_n${signed(c)}$，求数列的极限`, a: fr(c).over(fr(1).minus(p)), note: '$|p|<1$ 时收敛。解 $L=pL+c$' };
    }, 45),
    claims('bounded-monotone-facts', '单调与有界', [
      ['有上界的递增数列一定收敛', true, '单调有界定理'],
      ['有界数列一定收敛', false, '$(-1)^n$ 有界但不收敛'],
      ['收敛数列一定有界', true, '从某项起都在极限附近，其余只有有限项'],
      ['收敛数列一定单调', false, '$\\frac{(-1)^n}{n}$ 收敛到 0'],
      ['递增数列若不收敛，则趋于 $+\\infty$', true, '它没有上界'],
      ['$\\left(1+\\frac{1}{n}\\right)^n$ 是递增数列', true, '它有上界 3，极限是 $e$'],
      ['递增且各项都小于 5 的数列，极限一定是 5', false, '极限只是不大于 5'],
      ['有下界的递减数列一定收敛', true, '单调有界定理'],
    ]),
  ]),
]);
