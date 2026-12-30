import { group, NUMBER, quiz } from '../quiz';
import { fr, type Dice } from '../tools';

const PROBABILITY = 'Type the probability.';
const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
const choose = (n: number, k: number) => (k < 0 || k > n ? 0 : factorial(n) / factorial(k) / factorial(n - k));
const pairs = (n: number) => choose(n, 2);

/** A bag with red, white, and yellow balls, and the text that describes it. */
function bag(d: Dice) {
  const [red, white, yellow] = [d.int(2, 4), d.int(1, 3), d.int(1, 3)];
  return { red, white, yellow, all: red + white + yellow, text: `A bag has ${red} red, ${white} white, and ${yellow} yellow balls. You take two together.` };
}
const chance = (d: Dice) => d.pick([fr(1, 2), fr(1, 3), fr(2, 3), fr(1, 4), fr(3, 4), fr(1, 5), fr(2, 5), fr(3, 5), fr(4, 5)]);
const three = (d: Dice) => {
  const all = [chance(d), chance(d), chance(d)];
  return { all, text: `A, B, and C solve a problem independently, with the probabilities $${all[0]}$, $${all[1]}$, and $${all[2]}$.` };
};
const PERCENTS = [70, 75, 80, 85, 90, 92, 95, 96, 98];
const factories = (d: Dice) => {
  const share = d.int(2, 8) * 10;
  return { share, a: d.pick(PERCENTS), b: d.pick(PERCENTS) };
};
const decimal = (value: number) => Number(value.toFixed(6));

export const probability = group('probability', 'Counting and probability', [
  group('counting', 'Counting', [
    quiz('factorial', 'Factorial', NUMBER, 'number', (d) => {
      const n = d.int(0, 7);
      return { q: `$${n}!$`, a: factorial(n), note: '$n!=n(n-1)\\cdots1$, and $0!=1$' };
    }, 16),
    quiz('factorial-quotient', 'Quotient of factorials', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(5, 20), d.int(1, 2)];
      return { q: `$\\frac{${n}!}{${n - k}!}$`, a: factorial(n) / factorial(n - k), note: 'Cancel, do not multiply all out' };
    }, 20),
    quiz('permutations', 'Order counts', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(4, 8), d.int(2, 3)];
      return { q: `In how many ways can ${n} runners take the first ${k} places?`, a: factorial(n) / factorial(n - k), note: '$P(n,k)=\\frac{n!}{(n-k)!}$' };
    }, 25),
    quiz('combinations', 'Order does not count', NUMBER, 'number', (d) => {
      const n = d.int(4, 9);
      const k = d.int(2, Math.min(4, n - 1));
      return { q: `In how many ways can you choose ${k} of ${n} people?`, a: choose(n, k), note: '$\\binom{n}{k}=\\frac{n!}{k!(n-k)!}$' };
    }),
    quiz('combinations-mirror', 'Choose nearly all', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(6, 20), d.int(1, 2)];
      return { q: `$\\binom{${n}}{${n - k}}$`, a: choose(n, k), note: '$\\binom{n}{k}=\\binom{n}{n-k}$' };
    }, 20),
    quiz('product-rule', 'Steps one after another', NUMBER, 'number', (d) => {
      const [a, b, c] = [d.int(2, 6), d.int(2, 6), d.int(2, 5)];
      return { q: `A menu has ${a} starters, ${b} main dishes, and ${c} desserts. How many meals with one of each are there?`, a: a * b * c, note: 'Steps multiply, and separate cases add' };
    }, 20),
    quiz('groups-choose', 'Choose from two groups', NUMBER, 'number', (d) => {
      const [m, n, i, j] = [d.int(3, 6), d.int(3, 6), d.int(1, 2), d.int(1, 2)];
      return { q: `Choose ${i} of ${m} boys and ${j} of ${n} girls. How many ways are there?`, a: choose(m, i) * choose(n, j), note: '$\\binom{m}{i}\\cdot\\binom{n}{j}$' };
    }),
    quiz('binomial-factor', 'A factor of the binomial theorem', NUMBER, 'number', (d) => {
      const [n, k, b] = [d.int(4, 7), d.int(1, 3), d.pick([1, 2, -1, -2])];
      return { q: `The factor of $x^{${n - k}}$ in $(x${b > 0 ? '+' : '-'}${Math.abs(b)})^{${n}}$`, a: choose(n, k) * b ** k, note: '$\\binom{n}{k}x^{n-k}b^k$' };
    }, 45),
  ]),
  group('equally-likely', 'Equally likely results', [
    quiz('one-ball', 'One ball', PROBABILITY, 'number', (d) => {
      const { red, white, yellow, all } = bag(d);
      const [name, count] = d.pick<[string, number]>([['red', red], ['white', white], ['not red', all - red], ['white or yellow', white + yellow]]);
      return { q: `A bag has ${red} red, ${white} white, and ${yellow} yellow balls. You take one. The probability that it is ${name}`, a: fr(count, all), note: 'Good results over all results' };
    }, 20),
    quiz('two-same-color', 'Two balls of one color', PROBABILITY, 'number', (d) => {
      const { red, white, yellow, all, text } = bag(d);
      return { q: `${text} The probability that both have the same color`, a: fr(pairs(red) + pairs(white) + pairs(yellow), pairs(all)), note: 'Add the pairs of each color, over $\\binom{n}{2}$' };
    }, 60),
    quiz('two-other-colors', 'Two balls of different colors', PROBABILITY, 'number', (d) => {
      const { red, white, yellow, all, text } = bag(d);
      return { q: `${text} The probability that they have different colors`, a: fr(red * white + red * yellow + white * yellow, pairs(all)), note: '1 minus the probability of the same color' };
    }, 60),
    quiz('two-both-red', 'Two balls of a given color', PROBABILITY, 'number', (d) => {
      const { red, all, text } = bag(d);
      return { q: `${text} The probability that both are red`, a: fr(pairs(red), pairs(all)), note: '$\\frac{\\binom{r}{2}}{\\binom{n}{2}}$' };
    }, 45),
    quiz('two-at-least-one', 'At least one of a color', PROBABILITY, 'number', (d) => {
      const { red, all, text } = bag(d);
      return { q: `${text} The probability of at least one red ball`, a: fr(pairs(all) - pairs(all - red), pairs(all)), note: '1 minus the probability of no red ball' };
    }, 60),
    quiz('dice-equal', 'Dice with the same number', PROBABILITY, 'number', (d) => {
      const [n, isSame] = [d.int(2, 4), d.is()];
      const same = fr(1, 6 ** (n - 1));
      return { q: `You throw ${n} dice. The probability that ${isSame ? 'all show the same number' : 'not all show the same number'}`, a: isSame ? same : fr(1).minus(same), note: '$\\frac{6}{6^n}$' };
    }),
    quiz('dice-sum', 'Sum of two dice', PROBABILITY, 'number', (d) => {
      const n = d.int(2, 12);
      return { q: `You throw two dice. The probability that the sum is ${n}`, a: fr(6 - Math.abs(n - 7), 36), note: 'There are $6-|s-7|$ good results of 36' };
    }, 25),
    quiz('coins', 'Some coins', PROBABILITY, 'number', (d) => {
      const n = d.int(2, 5);
      const k = d.int(0, n);
      return { q: `You throw ${n} coins. The probability of exactly ${k} ${k === 1 ? 'head' : 'heads'}`, a: fr(choose(n, k), 2 ** n), note: '$\\frac{\\binom{n}{k}}{2^n}$' };
    }, 30),
  ]),
  group('event-rules', 'Rules for events', [
    quiz('complement-event', 'The opposite event', PROBABILITY, 'number', (d) => {
      const p = chance(d);
      return { q: `$P(A)=${p}$. The probability that $A$ does not happen`, a: fr(1).minus(p), note: '$P(\\bar{A})=1-P(A)$' };
    }, 10),
    quiz('union-events', 'A or B', PROBABILITY, 'number', (d) => {
      const [both, a, b] = [d.int(1, 3), d.int(1, 3), d.int(1, 3)];
      return { q: `$P(A)=${decimal((a + both) / 10)}$, $P(B)=${decimal((b + both) / 10)}$, $P(A\\cap B)=${both / 10}$. Find $P(A\\cup B)$`, a: decimal((a + b + both) / 10), note: '$P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$' };
    }, 25),
    quiz('exclusive-events', 'Colors from overlapping sums', PROBABILITY, 'number', (d) => {
      const [r, b, y, g] = [d.int(1, 5), d.int(1, 5), d.int(1, 5), d.int(1, 5)];
      const n = r + b + y + g;
      return { q: `A ball is red, black, yellow, or green. $P(\\text{red})=${fr(r, n)}$, $P(\\text{black or yellow})=${fr(b + y, n)}$, $P(\\text{yellow or green})=${fr(y + g, n)}$. Find $P(\\text{black})$`, a: fr(b, n), note: 'All four add up to 1. Find green first' };
    }, 90),
    quiz('conditional', 'Conditional probability', PROBABILITY, 'number', (d) => {
      const [both, rest] = [d.int(1, 4), d.int(1, 5)];
      return { q: `$P(A\\cap B)=${both / 10}$ and $P(A)=${decimal((both + rest) / 10)}$. Find $P(B\\mid A)$`, a: fr(both, both + rest), note: '$P(B\\mid A)=\\frac{P(A\\cap B)}{P(A)}$' };
    }, 20),
  ]),
  group('independent-events', 'Independent events', [
    quiz('independent-both', 'Both happen', PROBABILITY, 'number', (d) => {
      const [p, q] = [chance(d), chance(d)];
      return { q: `$A$ and $B$ are independent, $P(A)=${p}$, $P(B)=${q}$. The probability that both happen`, a: p.times(q), note: '$P(A\\cap B)=P(A)P(B)$' };
    }, 16),
    quiz('independent-one', 'Exactly one of two', PROBABILITY, 'number', (d) => {
      const [p, q] = [chance(d), chance(d)];
      return { q: `$A$ and $B$ are independent, $P(A)=${p}$, $P(B)=${q}$. The probability that exactly one happens`, a: p.times(fr(1).minus(q)).plus(q.times(fr(1).minus(p))), note: '$P(A)P(\\bar{B})+P(\\bar{A})P(B)$' };
    }, 45),
    quiz('three-none', 'None of three', PROBABILITY, 'number', (d) => {
      const { all, text } = three(d);
      return { q: `${text} The probability that nobody solves it`, a: all.reduce((result, p) => result.times(fr(1).minus(p)), fr(1)), note: '$(1-p_1)(1-p_2)(1-p_3)$' };
    }, 45),
    quiz('three-at-least-one', 'At least one of three', PROBABILITY, 'number', (d) => {
      const { all, text } = three(d);
      return { q: `${text} The probability that at least one solves it`, a: fr(1).minus(all.reduce((result, p) => result.times(fr(1).minus(p)), fr(1))), note: '1 minus the probability that nobody does' };
    }, 60),
    quiz('three-exactly-one', 'Exactly one of three', PROBABILITY, 'number', (d) => {
      const { all, text } = three(d);
      const cases = all.map((_, solver) => all.reduce((result, p, place) => result.times(place === solver ? p : fr(1).minus(p)), fr(1)));
      return { q: `${text} The probability that exactly one solves it`, a: cases[0].plus(cases[1]).plus(cases[2]), note: 'Add three cases, one for each person' };
    }, 90),
    quiz('best-of-three', 'Best of three games', PROBABILITY, 'number', (d) => {
      const [p, isLong] = [chance(d), d.is()];
      const straight = p.times(p);
      return isLong
        ? { q: `A wins each game with the probability $${p}$. In a best of three, the probability that A wins 2 to 1`, a: straight.times(fr(1).minus(p)).times(2), note: 'A wins the last game, so there are 2 orders: $2p^2(1-p)$' }
        : { q: `A wins each game with the probability $${p}$. The probability that A wins a best of three`, a: straight.times(fr(1).minus(p)).times(2).plus(straight), note: '$p^2+2p^2(1-p)$' };
    }, 60),
    quiz('binomial-probability', 'Exactly k of n tries', PROBABILITY, 'number', (d) => {
      const [p, n] = [d.pick([fr(1, 2), fr(1, 3), fr(2, 3), fr(1, 4)]), d.int(3, 4)];
      const k = d.int(1, n - 1);
      const result = fr(p.n ** k * (p.d - p.n) ** (n - k) * choose(n, k), p.d ** n);
      return { q: `${n} tries, each with the probability $${p}$. The probability of exactly ${k} ${k === 1 ? 'success' : 'successes'}`, a: result, note: '$\\binom{n}{k}p^k(1-p)^{n-k}$' };
    }, 60),
    quiz('two-groups-differ', 'Two people from two groups', PROBABILITY, 'number', (d) => {
      const [a, b, m, n] = [d.int(1, 5), d.int(1, 5), d.int(1, 5), d.int(1, 5)];
      return { q: `Group 1 has ${a} fans of tea and ${b} of coffee. Group 2 has ${m} of tea and ${n} of coffee. One person of each group: the probability that they like different drinks`, a: fr(a * n + b * m, (a + b) * (m + n)), note: 'Add tea-coffee and coffee-tea' };
    }, 60),
  ]),
  group('total-probability', 'Total probability', [
    quiz('total-good', 'A good item from two sources', PROBABILITY, 'number', (d) => {
      const { share, a, b } = factories(d);
      return { q: `Factory A makes ${share}% of the items, and ${a}% of them are good. Factory B makes the rest, and ${b}% are good. The probability that an item is good`, a: decimal((share * a + (100 - share) * b) / 10_000), note: '$P(A_1)P(B\\mid A_1)+P(A_2)P(B\\mid A_2)$' };
    }, 75),
    quiz('total-bad', 'A bad item from two sources', PROBABILITY, 'number', (d) => {
      const { share, a, b } = factories(d);
      return { q: `Factory A makes ${share}% of the items, and ${a}% of them are good. Factory B makes the rest, and ${b}% are good. The probability that an item is bad`, a: decimal(1 - (share * a + (100 - share) * b) / 10_000), note: 'Use the bad share of each factory' };
    }, 75),
    quiz('total-second-ball', 'The second ball', PROBABILITY, 'number', (d) => {
      const [r, w] = [d.int(2, 6), d.int(2, 6)];
      return { q: `A bag has ${r} red and ${w} white balls. You take two, one after another, and do not put them back. The probability that the second is red`, a: fr(r, r + w), note: 'It is the same as for the first ball' };
    }, 30),
    quiz('bayes', 'Bayes: where it comes from', 'Type the probability as a fraction.', 'number', (d) => {
      const [share, a, b] = [d.int(1, 9) * 10, d.int(1, 5), d.int(1, 5)];
      const [top, other] = [share * a, (100 - share) * b];
      return { q: `Factory A makes ${share}% of the items, and ${a}% of them are bad. Factory B makes the rest, and ${b}% are bad. An item is bad. The probability that it is from A`, a: fr(top, top + other), note: '$P(A\\mid B)=\\frac{P(A)P(B\\mid A)}{P(B)}$' };
    }, 90),
  ]),
  group('random-variables', 'Averages and spread', [
    quiz('mean', 'Mean', NUMBER, 'number', (d) => {
      const values = Array.from({ length: d.int(4, 5) }, () => d.int(1, 15));
      return { q: `The mean of ${values.join(', ')}`, a: fr(values.reduce((all, value) => all + value, 0), values.length), note: 'The sum over the number of values' };
    }),
    quiz('median', 'Median', NUMBER, 'number', (d) => {
      const values = Array.from({ length: d.int(5, 6) }, () => d.int(1, 20));
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return { q: `The median of ${values.join(', ')}`, a: sorted.length % 2 ? sorted[middle] : fr(sorted[middle - 1] + sorted[middle], 2), note: 'Sort first. With an even number of values, take the mean of the middle two' };
    }, 25),
    quiz('variance', 'Variance', NUMBER, 'number', (d) => {
      const [m, a, b] = [d.int(3, 12), d.int(0, 3), d.int(1, 3)];
      return { q: `The variance of ${d.shuffled([m - a, m + a, m - b, m + b, m]).join(', ')}`, a: fr(2 * a * a + 2 * b * b, 5), note: '$s^2=\\frac{1}{n}\\sum(x_i-\\bar{x})^2$' };
    }, 60),
    quiz('variance-change', 'Mean and variance after a change', NUMBER, 'number', (d) => {
      const [mean, variance, a, b, isMean] = [d.int(1, 9), d.int(1, 9), d.other(-4, 4, 1), d.int(-5, 5), d.is()];
      return { q: `The data $x$ have the mean ${mean} and the variance ${variance}. The ${isMean ? 'mean' : 'variance'} of $${a === -1 ? '-' : a}x${b ? (b > 0 ? `+${b}` : b) : ''}$`, a: isMean ? a * mean + b : a * a * variance, note: 'The mean becomes $a\\bar{x}+b$, and the variance $a^2s^2$' };
    }, 20),
    quiz('expected-value', 'Expected value', NUMBER, 'number', (d) => {
      const [p, q] = [d.int(1, 5), d.int(1, 4)];
      const values = d.several(3, -3, 8);
      return { q: `$X$ is ${values[0]}, ${values[1]}, or ${values[2]} with the probabilities ${p / 10}, ${q / 10}, and ${(10 - p - q) / 10}. Find $E(X)$`, a: decimal((values[0] * p + values[1] * q + values[2] * (10 - p - q)) / 10), note: '$E(X)=\\sum x_ip_i$' };
    }, 45),
    quiz('binomial-expected', 'Expected value of a binomial distribution', NUMBER, 'number', (d) => {
      const [n, p, isMean] = [d.int(1, 10) * 10, d.int(1, 9), d.is()];
      return { q: `$X\\sim B(${n},${p / 10})$. Find $${isMean ? 'E' : 'D'}(X)$, the ${isMean ? 'expected value' : 'variance'}`, a: decimal(isMean ? (n * p) / 10 : (n * p * (10 - p)) / 100), note: '$E(X)=np$ and $D(X)=np(1-p)$' };
    }, 20),
  ]),
]);
