import { group, NUMBER, quiz } from '../quiz';
import { fr, type Dice } from '../tools';

const PROBABILITY = '输入概率。';
const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
const choose = (n: number, k: number) => (k < 0 || k > n ? 0 : factorial(n) / factorial(k) / factorial(n - k));
const pairs = (n: number) => choose(n, 2);

/** A bag with red, white, and yellow balls, and the text that describes it. */
function bag(d: Dice) {
  const [red, white, yellow] = [d.int(2, 4), d.int(1, 3), d.int(1, 3)];
  return { red, white, yellow, all: red + white + yellow, text: `袋中有 ${red} 个红球、${white} 个白球、${yellow} 个黄球，从中一次取出 2 个。` };
}
const chance = (d: Dice) => d.pick([fr(1, 2), fr(1, 3), fr(2, 3), fr(1, 4), fr(3, 4), fr(1, 5), fr(2, 5), fr(3, 5), fr(4, 5)]);
const three = (d: Dice) => {
  const all = [chance(d), chance(d), chance(d)];
  return { all, text: `甲、乙、丙三人独立地解同一道题，解出的概率分别为 $${all[0]}$、$${all[1]}$、$${all[2]}$。` };
};
const PERCENTS = [70, 75, 80, 85, 90, 92, 95, 96, 98];
const factories = (d: Dice) => {
  const share = d.int(2, 8) * 10;
  return { share, a: d.pick(PERCENTS), b: d.pick(PERCENTS) };
};
const decimal = (value: number) => Number(value.toFixed(6));

export const probability = group('probability', '计数与概率', [
  group('counting', '计数原理', [
    quiz('factorial', '阶乘', NUMBER, 'number', (d) => {
      const n = d.int(0, 7);
      return { q: `$${n}!$`, a: factorial(n), note: '$n!=n(n-1)\\cdots1$，且 $0!=1$' };
    }, 16),
    quiz('factorial-quotient', '阶乘之商', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(5, 20), d.int(1, 2)];
      return { q: `$\\frac{${n}!}{${n - k}!}$`, a: factorial(n) / factorial(n - k), note: '先约分，不必全部乘出' };
    }, 20),
    quiz('permutations', '排列', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(4, 8), d.int(2, 3)];
      return { q: `${n} 名选手赛跑，前 ${k} 名共有多少种不同的结果？`, a: factorial(n) / factorial(n - k), note: '$P(n,k)=\\frac{n!}{(n-k)!}$' };
    }, 25),
    quiz('combinations', '组合', NUMBER, 'number', (d) => {
      const n = d.int(4, 9);
      const k = d.int(2, Math.min(4, n - 1));
      return { q: `从 ${n} 人中选 ${k} 人，共有多少种选法？`, a: choose(n, k), note: '$\\binom{n}{k}=\\frac{n!}{k!(n-k)!}$' };
    }),
    quiz('combinations-mirror', '组合数的对称性', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(6, 20), d.int(1, 2)];
      return { q: `$\\binom{${n}}{${n - k}}$`, a: choose(n, k), note: '$\\binom{n}{k}=\\binom{n}{n-k}$' };
    }, 20),
    quiz('product-rule', '分步乘法计数原理', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.int(2, 6), d.int(2, 6), d.int(2, 5)];
      return { q: `菜单上有 ${a} 种前菜、${b} 种主菜、${c} 种甜点，各选一种，共有多少种搭配？`, a: a * b * c, note: '分步用乘法，分类用加法' };
    }, 20),
    quiz('groups-choose', '从两组中选人', NUMBER, 'number', (d) => {
      const [m, n, i, j] = [d.int(3, 6), d.int(3, 6), d.int(1, 2), d.int(1, 2)];
      return { q: `从 ${m} 名男生中选 ${i} 名，从 ${n} 名女生中选 ${j} 名，共有多少种选法？`, a: choose(m, i) * choose(n, j), note: '$\\binom{m}{i}\\cdot\\binom{n}{j}$' };
    }),
    quiz('binomial-factor', '二项展开式的系数', NUMBER, 'number', (d) => {
      const [n, k, b] = [d.int(4, 7), d.int(1, 3), d.pick([1, 2, -1, -2])];
      return { q: `求 $(x${b > 0 ? '+' : '-'}${Math.abs(b)})^{${n}}$ 的展开式中 $x^{${n - k}}$ 的系数`, a: choose(n, k) * b ** k, note: '$\\binom{n}{k}x^{n-k}b^k$' };
    }, 45),
  ]),
  group('equally-likely', '古典概型', [
    quiz('one-ball', '取一个球', PROBABILITY, 'number', (d) => {
      const { red, white, yellow, all } = bag(d);
      const [name, count] = d.pick<[string, number]>([['红球', red], ['白球', white], ['非红球', all - red], ['白球或黄球', white + yellow]]);
      return { q: `袋中有 ${red} 个红球、${white} 个白球、${yellow} 个黄球，从中取出 1 个，求取到${name}的概率`, a: fr(count, all), note: '符合条件的结果数除以总结果数' };
    }, 20),
    quiz('two-same-color', '两球同色', PROBABILITY, 'number', (d) => {
      const { red, white, yellow, all, text } = bag(d);
      return { q: `${text}求两球同色的概率`, a: fr(pairs(red) + pairs(white) + pairs(yellow), pairs(all)), note: '各颜色的取法数相加，再除以 $\\binom{n}{2}$' };
    }, 60),
    quiz('two-other-colors', '两球异色', PROBABILITY, 'number', (d) => {
      const { red, white, yellow, all, text } = bag(d);
      return { q: `${text}求两球颜色不同的概率`, a: fr(red * white + red * yellow + white * yellow, pairs(all)), note: '1 减去两球同色的概率' };
    }, 60),
    quiz('two-both-red', '两球都是指定颜色', PROBABILITY, 'number', (d) => {
      const { red, all, text } = bag(d);
      return { q: `${text}求两球都是红球的概率`, a: fr(pairs(red), pairs(all)), note: '$\\frac{\\binom{r}{2}}{\\binom{n}{2}}$' };
    }, 45),
    quiz('two-at-least-one', '至少一个指定颜色', PROBABILITY, 'number', (d) => {
      const { red, all, text } = bag(d);
      return { q: `${text}求至少有一个红球的概率`, a: fr(pairs(all) - pairs(all - red), pairs(all)), note: '1 减去没有红球的概率' };
    }, 60),
    quiz('dice-equal', '骰子点数相同', PROBABILITY, 'number', (d) => {
      const [n, isSame] = [d.int(2, 4), d.is()];
      const same = fr(1, 6 ** (n - 1));
      return { q: `掷 ${n} 枚骰子，求${isSame ? '点数全部相同' : '点数不全相同'}的概率`, a: isSame ? same : fr(1).minus(same), note: '$\\frac{6}{6^n}$' };
    }),
    quiz('dice-sum', '两枚骰子的点数和', PROBABILITY, 'number', (d) => {
      const n = d.int(2, 12);
      return { q: `掷两枚骰子，求点数和为 ${n} 的概率`, a: fr(6 - Math.abs(n - 7), 36), note: '36 种结果中有 $6-|s-7|$ 种符合' };
    }, 25),
    quiz('coins', '掷硬币', PROBABILITY, 'number', (d) => {
      const n = d.int(2, 5);
      const k = d.int(0, n);
      return { q: `掷 ${n} 枚硬币，求恰有 ${k} 枚正面朝上的概率`, a: fr(choose(n, k), 2 ** n), note: '$\\frac{\\binom{n}{k}}{2^n}$' };
    }, 30),
  ]),
  group('event-rules', '事件的概率公式', [
    quiz('complement-event', '对立事件', PROBABILITY, 'number', (d) => {
      const p = chance(d);
      return { q: `已知 $P(A)=${p}$，求 $A$ 不发生的概率`, a: fr(1).minus(p), note: '$P(\\bar{A})=1-P(A)$' };
    }, 10),
    quiz('union-events', 'A 或 B 发生', PROBABILITY, 'number', (d) => {
      const [both, a, b] = [d.int(1, 3), d.int(1, 3), d.int(1, 3)];
      return { q: `$P(A)=${decimal((a + both) / 10)}$，$P(B)=${decimal((b + both) / 10)}$，$P(A\\cap B)=${both / 10}$，求 $P(A\\cup B)$`, a: decimal((a + b + both) / 10), wrong: [(a + b + 2 * both) / 10, (a + b) / 10, ((a + both) * (b + both)) / 100, (a + b + 3 * both) / 10].filter((value) => value < 1).map(decimal), note: '$P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$' };
    }, 25),
    quiz('exclusive-events', '由互斥事件求概率', PROBABILITY, 'number', (d) => {
      const [r, b, y, g] = [d.int(1, 5), d.int(1, 5), d.int(1, 5), d.int(1, 5)];
      const n = r + b + y + g;
      return { q: `一个球为红、黑、黄、绿四色之一，$P(\\text{红})=${fr(r, n)}$，$P(\\text{黑或黄})=${fr(b + y, n)}$，$P(\\text{黄或绿})=${fr(y + g, n)}$，求 $P(\\text{黑})$`, a: fr(b, n), note: '四种颜色的概率之和为 1，先求绿色' };
    }, 90),
    quiz('conditional', '条件概率', PROBABILITY, 'number', (d) => {
      const [both, rest] = [d.int(1, 4), d.int(1, 5)];
      return { q: `$P(A\\cap B)=${both / 10}$，$P(A)=${decimal((both + rest) / 10)}$，求 $P(B\\mid A)$`, a: fr(both, both + rest), note: '$P(B\\mid A)=\\frac{P(A\\cap B)}{P(A)}$' };
    }, 20),
  ]),
  group('independent-events', '相互独立事件', [
    quiz('independent-both', '同时发生', PROBABILITY, 'number', (d) => {
      const [p, q] = [chance(d), chance(d)];
      return { q: `$A$，$B$ 相互独立，$P(A)=${p}$，$P(B)=${q}$，求两者同时发生的概率`, a: p.times(q), note: '$P(A\\cap B)=P(A)P(B)$' };
    }, 16),
    quiz('independent-one', '恰有一个发生（两个事件）', PROBABILITY, 'number', (d) => {
      const [p, q] = [chance(d), chance(d)];
      return { q: `$A$，$B$ 相互独立，$P(A)=${p}$，$P(B)=${q}$，求恰有一个发生的概率`, a: p.times(fr(1).minus(q)).plus(q.times(fr(1).minus(p))), note: '$P(A)P(\\bar{B})+P(\\bar{A})P(B)$' };
    }, 45),
    quiz('three-none', '三人都没有解出', PROBABILITY, 'number', (d) => {
      const { all, text } = three(d);
      const none = all.reduce((result, p) => result.times(fr(1).minus(p)), fr(1));
      const every = all.reduce((result, p) => result.times(p), fr(1));
      return { q: `${text}求三人都没有解出的概率`, a: none, wrong: [fr(1).minus(every), every, fr(1).minus(none), none.times(fr(1, 2))], note: '$(1-p_1)(1-p_2)(1-p_3)$' };
    }, 45),
    quiz('three-at-least-one', '三人中至少一人解出', PROBABILITY, 'number', (d) => {
      const { all, text } = three(d);
      const none = all.reduce((result, p) => result.times(fr(1).minus(p)), fr(1));
      const every = all.reduce((result, p) => result.times(p), fr(1));
      return { q: `${text}求至少有一人解出的概率`, a: fr(1).minus(none), wrong: [none, fr(1).minus(every), every, none.plus(every)], note: '1 减去三人都没有解出的概率' };
    }, 60),
    quiz('three-exactly-one', '三人中恰有一人解出', PROBABILITY, 'number', (d) => {
      const { all, text } = three(d);
      const cases = all.map((_, solver) => all.reduce((result, p, place) => result.times(place === solver ? p : fr(1).minus(p)), fr(1)));
      return { q: `${text}求恰有一人解出的概率`, a: cases[0].plus(cases[1]).plus(cases[2]), wrong: [fr(1).minus(all.reduce((result, p) => result.times(fr(1).minus(p)), fr(1))), all.reduce((result, p) => result.times(p), fr(1)), cases[0], cases[1].plus(cases[2]), cases[2]], note: '按解出的人分三种情况相加' };
    }, 90),
    quiz('best-of-three', '三局两胜', PROBABILITY, 'number', (d) => {
      const [p, isLong] = [chance(d), d.is()];
      const straight = p.times(p);
      return isLong
        ? { q: `甲每局获胜的概率为 $${p}$，采用三局两胜制，求甲以 2 比 1 获胜的概率`, a: straight.times(fr(1).minus(p)).times(2), note: '最后一局甲胜，所以有 2 种顺序：$2p^2(1-p)$' }
        : { q: `甲每局获胜的概率为 $${p}$，采用三局两胜制，求甲获胜的概率`, a: straight.times(fr(1).minus(p)).times(2).plus(straight), note: '$p^2+2p^2(1-p)$' };
    }, 60),
    quiz('binomial-probability', 'n 次试验恰好成功 k 次', PROBABILITY, 'number', (d) => {
      const [p, n] = [d.pick([fr(1, 2), fr(1, 3), fr(2, 3), fr(1, 4)]), d.int(3, 4)];
      const k = d.int(1, n - 1);
      const result = fr(p.n ** k * (p.d - p.n) ** (n - k) * choose(n, k), p.d ** n);
      return { q: `独立重复试验 ${n} 次，每次成功的概率为 $${p}$，求恰好成功 ${k} 次的概率`, a: result, note: '$\\binom{n}{k}p^k(1-p)^{n-k}$' };
    }, 60),
    quiz('two-groups-differ', '两组各选一人', PROBABILITY, 'number', (d) => {
      const [a, b, m, n] = [d.int(1, 5), d.int(1, 5), d.int(1, 5), d.int(1, 5)];
      return { q: `第一组有 ${a} 人喜欢茶、${b} 人喜欢咖啡，第二组有 ${m} 人喜欢茶、${n} 人喜欢咖啡。每组各选一人，求两人喜好不同的概率`, a: fr(a * n + b * m, (a + b) * (m + n)), note: '茶与咖啡、咖啡与茶两种情况相加' };
    }, 60),
  ]),
  group('total-probability', '全概率公式', [
    quiz('total-good', '取到合格品', PROBABILITY, 'number', (d) => {
      const { share, a, b } = factories(d);
      return { q: `甲厂的产量占 ${share}%，合格率为 ${a}%；其余由乙厂生产，合格率为 ${b}%。从中任取一件，求取到合格品的概率`, a: decimal((share * a + (100 - share) * b) / 10_000), wrong: [(a + b) / 200, ((100 - share) * a + share * b) / 10_000, (a * b) / 10_000, (share * a) / 10_000, 1 - (share * a + (100 - share) * b) / 10_000].map(decimal), note: '$P(A_1)P(B\\mid A_1)+P(A_2)P(B\\mid A_2)$' };
    }, 75),
    quiz('total-bad', '取到不合格品', PROBABILITY, 'number', (d) => {
      const { share, a, b } = factories(d);
      return { q: `甲厂的产量占 ${share}%，合格率为 ${a}%；其余由乙厂生产，合格率为 ${b}%。从中任取一件，求取到不合格品的概率`, a: decimal(1 - (share * a + (100 - share) * b) / 10_000), wrong: [1 - (a + b) / 200, 1 - ((100 - share) * a + share * b) / 10_000, (share * (100 - a)) / 10_000, (share * a + (100 - share) * b) / 10_000, ((100 - a) * (100 - b)) / 10_000].map(decimal), note: '用各厂的不合格率计算' };
    }, 75),
    quiz('total-second-ball', '第二次取到红球', PROBABILITY, 'number', (d) => {
      const [r, w] = [d.int(2, 6), d.int(2, 6)];
      return { q: `袋中有 ${r} 个红球和 ${w} 个白球，不放回地依次取出 2 个，求第二个是红球的概率`, a: fr(r, r + w), note: '与第一个是红球的概率相同' };
    }, 30),
    quiz('bayes', '贝叶斯公式', '输入概率（分数）。', 'number', (d) => {
      const [share, a, b] = [d.int(1, 9) * 10, d.int(1, 5), d.int(1, 5)];
      const [top, other] = [share * a, (100 - share) * b];
      return { q: `甲厂的产量占 ${share}%，不合格率为 ${a}%；其余由乙厂生产，不合格率为 ${b}%。任取一件为不合格品，求它来自甲厂的概率`, a: fr(top, top + other), note: '$P(A\\mid B)=\\frac{P(A)P(B\\mid A)}{P(B)}$' };
    }, 90),
  ]),
  group('random-variables', '统计与随机变量', [
    quiz('mean', '平均数', NUMBER, 'number', (d) => {
      const values = Array.from({ length: d.int(4, 5) }, () => d.int(1, 15));
      const sum = values.reduce((all, value) => all + value, 0);
      const middle = [...values].sort((a, b) => a - b)[2];
      return { q: `求 ${values.join(', ')} 的平均数`, a: fr(sum, values.length), wrong: [middle, fr(sum, values.length + 1), fr(sum, values.length).plus(1), fr(sum, values.length).plus(-1), sum], note: '总和除以个数' };
    }),
    quiz('median', '中位数', NUMBER, 'number', (d) => {
      const values = Array.from({ length: d.int(5, 6) }, () => d.int(1, 20));
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return { q: `求 ${values.join(', ')} 的中位数`, a: sorted.length % 2 ? sorted[middle] : fr(sorted[middle - 1] + sorted[middle], 2), wrong: [fr(values.reduce((all, value) => all + value, 0), values.length), values[middle], sorted[middle - 1], sorted[middle + 1], sorted[middle]], note: '先排序；个数为偶数时取中间两数的平均数' };
    }, 25),
    quiz('variance', '方差', NUMBER, 'number', (d) => {
      const [m, a, b] = [d.int(3, 12), d.int(0, 3), d.int(1, 3)];
      return { q: `求 ${d.shuffled([m - a, m + a, m - b, m + b, m]).join(', ')} 的方差`, a: fr(2 * a * a + 2 * b * b, 5), wrong: [2 * a * a + 2 * b * b, fr(2 * (a + b), 5), fr(a * a + b * b, 2), fr(a * a + b * b, 5), m], note: '$s^2=\\frac{1}{n}\\sum(x_i-\\bar{x})^2$' };
    }, 60),
    quiz('variance-change', '线性变换后的平均数与方差', NUMBER, 'number', (d) => {
      const [mean, variance, a, b, isMean] = [d.int(1, 9), d.int(1, 9), d.other(-4, 4, 1), d.int(-5, 5), d.is()];
      return { q: `数据 $x$ 的平均数为 ${mean}，方差为 ${variance}，求 $${a === -1 ? '-' : a}x${b ? (b > 0 ? `+${b}` : b) : ''}$ 的${isMean ? '平均数' : '方差'}`, a: isMean ? a * mean + b : a * a * variance, wrong: isMean ? [a * mean, a * a * mean + b, mean + b, mean] : [a * a * variance + b, Math.abs(a) * variance, a * a * variance + b * b, variance, a * a * (variance + 1)].filter((value) => value >= 0), note: '平均数变为 $a\\bar{x}+b$，方差变为 $a^2s^2$' };
    }, 20),
    quiz('expected-value', '数学期望', NUMBER, 'number', (d) => {
      const [p, q] = [d.int(1, 5), d.int(1, 4)];
      const values = d.several(3, -3, 8);
      return { q: `随机变量 $X$ 取 ${values[0]}、${values[1]}、${values[2]} 的概率分别为 ${p / 10}、${q / 10}、${(10 - p - q) / 10}，求 $E(X)$`, a: decimal((values[0] * p + values[1] * q + values[2] * (10 - p - q)) / 10), wrong: [fr(values[0] + values[1] + values[2], 3), decimal((values[1] * p + values[0] * q + values[2] * (10 - p - q)) / 10), decimal((values[2] * p + values[1] * q + values[0] * (10 - p - q)) / 10), decimal((values[0] * p + values[1] * q) / 10)], note: '$E(X)=\\sum x_ip_i$' };
    }, 45),
    quiz('binomial-expected', '二项分布的期望与方差', NUMBER, 'number', (d) => {
      const [n, p, isMean] = [d.int(1, 10) * 10, d.int(1, 9), d.is()];
      return { q: `已知 $X\\sim B(${n},${p / 10})$，求${isMean ? '期望' : '方差'} $${isMean ? 'E' : 'D'}(X)$`, a: decimal(isMean ? (n * p) / 10 : (n * p * (10 - p)) / 100), note: '$E(X)=np$，$D(X)=np(1-p)$' };
    }, 20),
  ]),
]);
