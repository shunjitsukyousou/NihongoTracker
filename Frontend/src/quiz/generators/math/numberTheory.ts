import { group, NUMBER, quiz, yes, YES_NO } from '../quiz';
import { gcd, type Dice } from '../tools';
import { mod, powerMod, tuple } from './write';

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
const isPrime = (n: number) => n > 1 && PRIMES.every((p) => p * p > n || n % p !== 0);
/** A number from small primes, with the power of each. */
function product(d: Dice) {
  const powers = d.pick([[3, 1, 0], [2, 1, 1], [2, 2, 0], [3, 2, 0], [1, 1, 1], [4, 1, 0], [1, 2, 1], [3, 1, 1], [2, 0, 2], [0, 2, 1], [2, 3, 0]]);
  return { powers, n: 2 ** powers[0] * 3 ** powers[1] * 5 ** powers[2] };
}
const inverse = (a: number, m: number) => Array.from({ length: m }, (_, x) => x).find((x) => (a * x) % m === 1)!;
/** Two whole numbers without a common factor. */
function coprime(d: Dice, low: number, high: number): [number, number] {
  for (;;) {
    const [a, b] = [d.int(low, high), d.int(low, high)];
    if (a !== b && gcd(a, b) === 1) return [a, b];
  }
}
const inBase = (n: number, base: number) => n.toString(base).toUpperCase();

export const numberTheory = group('number-theory', '数论', [
  group('divisibility', '整除与余数', [
    quiz('division-remainder', '带余除法', '输入余数。', 'number', (d) => {
      const [b, q, r] = [d.int(3, 15), d.int(3, 30), d.int(0, 14)];
      const a = (b * q + (r % b)) * (d.is(0.3) ? -1 : 1);
      return { q: `求 $${a}$ 除以 ${b} 的余数 $r$，其中 $0\\le r<${b}$`, a: mod(a, b), note: '$a=bq+r$，$0\\le r<b$，负数也一样' };
    }),
    quiz('missing-digit', '整除的判断', '输入一位数字。', 'number', (d) => {
      const [m, a, b, c] = [d.pick([9, 11]), d.int(1, 9), d.int(0, 9), d.int(0, 9)];
      const found = Array.from({ length: 10 }, (_, x) => x).filter((x) => (1000 * a + 100 * b + 10 * x + c) % m === 0);
      if (found.length !== 1) return { q: `四位数 $3\\,5\\,x\\,${m === 9 ? 4 : 6}$ 是 ${m} 的倍数，求数字 $x$`, a: m === 9 ? 6 : 8, note: m === 9 ? '各位数字之和是 9 的倍数' : '奇数位之和与偶数位之和的差是 11 的倍数' };
      return { q: `四位数 $${a}\\,${b}\\,x\\,${c}$ 是 ${m} 的倍数，求数字 $x$`, a: found[0], note: m === 9 ? '各位数字之和是 9 的倍数' : '奇数位之和与偶数位之和的差是 11 的倍数' };
    }, 40),
    quiz('count-multiples', '倍数的个数', NUMBER, 'number', (d) => {
      const [n, k] = [d.int(5, 50) * 10 + d.int(0, 9), d.int(3, 15)];
      return { q: `从 1 到 ${n}，有多少个 ${k} 的倍数？`, a: Math.floor(n / k), note: '$\\lfloor n/k\\rfloor$' };
    }, 25),
  ]),
  group('primes', '质数与分解', [
    quiz('prime-check', '是不是质数', YES_NO, 'word', (d) => {
      const n = d.is() ? d.pick(PRIMES.slice(6)) : d.pick([51, 57, 87, 91, 119, 133, 143, 161, 187, 221, 247, 299]);
      return { q: `${n} 是质数吗？`, a: yes(isPrime(n)), note: '只要试除到 $\\sqrt{n}$ 的质数' };
    }, 25),
    quiz('prime-powers', '质因数分解', '输入 a, b, c。', 'tuple', (d) => {
      const { powers, n } = product(d);
      return { q: `$${n}=2^a\\cdot3^b\\cdot5^c$，求 $a$、$b$、$c$`, a: tuple(...powers), note: '依次除以 2、3、5' };
    }, 40),
    quiz('divisor-count', '约数的个数', NUMBER, 'number', (d) => {
      const { powers, n } = product(d);
      return { q: `${n} 有几个正约数？`, a: powers.reduce((all, power) => all * (power + 1), 1), note: '分解质因数，各指数加 1 后相乘' };
    }, 50),
    quiz('divisor-sum', '约数的和', NUMBER, 'number', (d) => {
      const { powers, n } = product(d);
      return { q: `求 ${n} 的所有正约数之和`, a: [2, 3, 5].reduce((all, p, place) => all * ((p ** (powers[place] + 1) - 1) / (p - 1)), 1), note: '$\\prod(1+p+\\cdots+p^{a})$' };
    }, 75),
    quiz('factorial-prime-power', '阶乘中的质因数', NUMBER, 'number', (d) => {
      const [n, p] = [d.int(10, 100), d.pick([2, 3, 5, 7])];
      let count = 0;
      for (let power = p; power <= n; power *= p) count += Math.floor(n / power);
      return p === 5 && d.is() ? { q: `$${n}!$ 的末尾有几个 0？`, a: count, note: '数因数 5：$\\lfloor n/5\\rfloor+\\lfloor n/25\\rfloor+\\cdots$' }
        : { q: `$${p}^k$ 整除 $${n}!$，求 $k$ 的最大值`, a: count, note: '$\\lfloor n/p\\rfloor+\\lfloor n/p^2\\rfloor+\\cdots$' };
    }, 50),
  ]),
  group('gcd-lcm', '最大公约数与最小公倍数', [
    quiz('find-gcd', '最大公约数', NUMBER, 'number', (d) => {
      const [g, [a, b]] = [d.int(2, 15), coprime(d, 2, 9)];
      return { q: `求 ${g * a} 与 ${g * b} 的最大公约数`, a: g, note: '取公共质因数的最小次幂' };
    }),
    quiz('find-lcm', '最小公倍数', NUMBER, 'number', (d) => {
      const [g, [a, b]] = [d.int(1, 8), coprime(d, 2, 9)];
      return { q: `求 ${g * a} 与 ${g * b} 的最小公倍数`, a: g * a * b, note: '取各质因数的最大次幂，或用 $\\frac{ab}{\\gcd(a,b)}$' };
    }),
    quiz('gcd-lcm-product', '两者之积', NUMBER, 'number', (d) => {
      const [g, [a, b]] = [d.int(2, 12), coprime(d, 2, 9)];
      return { q: `两个正整数的最大公约数为 ${g}，最小公倍数为 ${g * a * b}，其中一个是 ${g * a}，求另一个`, a: g * b, note: '$(a,b)\\cdot[a,b]=ab$' };
    }, 40),
    quiz('meet-again', '再次相遇的时间', NUMBER, 'number', (d) => {
      const [a, b, c] = d.several(3, 4, 20);
      const lcm = (x: number, y: number) => (x * y) / gcd(x, y);
      return { q: `三个信号灯分别每 ${a}、${b}、${c} 秒闪一次，现在同时闪，多少秒后第一次再同时闪？`, a: lcm(lcm(a, b), c), note: '求三个数的最小公倍数' };
    }, 50),
  ]),
  group('euclid', '辗转相除法', [
    quiz('euclid-gcd', '辗转相除', '输入最大公约数。', 'number', (d) => {
      const [g, [a, b]] = [d.int(1, 21), coprime(d, 11, 60)];
      return { q: `用辗转相除法求 $(${Math.max(a, b) * g},${Math.min(a, b) * g})$`, a: g, note: '$(a,b)=(b,\\,a\\bmod b)$，直到余数为 0' };
    }, 75),
    quiz('bezout', '裴蜀等式', '输入 x。', 'number', (d) => {
      const [a, b] = coprime(d, 3, 25);
      return { q: `$${a}x+${b}y=1$，$x$、$y$ 为整数，求最小的正数 $x$`, a: inverse(a % b, b), note: '把辗转相除的各步倒着代回；各解的 $x$ 相差 $b$ 的倍数' };
    }, 100),
  ]),
  group('linear-diophantine', '不定方程', [
    quiz('has-whole-solution', '有没有整数解', YES_NO, 'word', (d) => {
      const [g, [a, b], c] = [d.int(2, 7), coprime(d, 2, 9), d.int(10, 99)];
      const right = d.is() ? c - (c % g) : c;
      return { q: `方程 $${g * a}x+${g * b}y=${right}$ 有整数解吗？`, a: yes(right % g === 0), note: '当且仅当 $(a,b)$ 整除 $c$ 时有整数解' };
    }),
    quiz('count-natural-solutions', '非负整数解的个数', NUMBER, 'number', (d) => {
      const [[a, b], c] = [coprime(d, 2, 7), d.int(20, 60)];
      const count = Array.from({ length: Math.floor(c / a) + 1 }, (_, x) => c - a * x).filter((rest) => rest % b === 0).length;
      return { q: `方程 $${a}x+${b}y=${c}$ 有几组非负整数解？`, a: count, note: `先求一组解，再每次使 $x$ 增加 ${b}、$y$ 减少 ${a}` };
    }, 75),
    quiz('largest-impossible', '不能表示的最大数', NUMBER, 'number', (d) => {
      const [a, b] = coprime(d, 3, 15);
      return { q: `只有面值 ${a} 元与 ${b} 元的纸币，不能找零，不能恰好付出的最大金额是多少元？`, a: a * b - a - b, note: '$a$、$b$ 互质时，为 $ab-a-b$' };
    }, 50),
  ]),
  group('modular-arithmetic', '同余', [
    quiz('product-modulo', '积的余数', '输入最小的非负余数。', 'number', (d) => {
      const [m, a, b, c] = [d.int(5, 13), d.int(20, 99), d.int(20, 99), d.int(10, 99)];
      return { q: `求 $${a}\\cdot${b}+${c}$ 除以 ${m} 的余数`, a: (a * b + c) % m, note: '先把每个数换成它的余数' };
    }, 40),
    quiz('last-digit', '幂的末位数字', '输入一位数字。', 'number', (d) => {
      const [a, n] = [d.int(2, 99), d.int(10, 200)];
      return { q: `求 $${a}^{${n}}$ 的末位数字`, a: powerMod(a % 10, n, 10), note: '末位数字以 4 为周期' };
    }, 35),
    quiz('weekday-after', '星期几', '输入 1 到 7，7 是星期日。', 'number', (d) => {
      const [today, days] = [d.int(1, 7), d.int(20, 500)];
      return { q: `今天是星期${'一二三四五六日'[today - 1]}，${days} 天后是星期几？`, a: ((today - 1 + days) % 7) + 1, note: '只看天数除以 7 的余数' };
    }, 35),
    quiz('congruent-check', '是否同余', YES_NO, 'word', (d) => {
      const [m, a, k, off] = [d.int(3, 15), d.int(-30, 60), d.other(-5, 5), d.is() ? 0 : d.int(1, 2)];
      return { q: `$${a}\\equiv${a + k * m + off}\\;(\\bmod\\;${m})$ 成立吗？`, a: yes(!off), note: '$m$ 整除两数之差' };
    }, 20),
  ]),
  group('linear-congruences', '一次同余方程', [
    quiz('modular-inverse', '模逆元', '输入最小的正整数 x。', 'number', (d) => {
      const [a, m] = coprime(d, 3, 25);
      const [low, high] = [Math.min(a, m), Math.max(a, m)];
      return { q: `$${low}x\\equiv1\\;(\\bmod\\;${high})$，求 $x$`, a: inverse(low, high), note: '用辗转相除法求 $ax+my=1$' };
    }, 75),
    quiz('solve-congruence', '解同余方程', '输入最小的非负整数 x。', 'number', (d) => {
      const [[a, m], b] = [coprime(d, 3, 17), d.int(2, 20)];
      const [low, high] = [Math.min(a, m), Math.max(a, m)];
      return { q: `$${low}x\\equiv${b % high}\\;(\\bmod\\;${high})$，求 $x$`, a: (inverse(low, high) * b) % high, note: '两边乘以 $a$ 的逆元' };
    }, 75),
    quiz('chinese-remainder', '中国剩余定理', '输入最小的非负整数 x。', 'number', (d) => {
      const [[m, n], r, s] = [coprime(d, 3, 11), d.int(0, 10), d.int(0, 10)];
      const x = Array.from({ length: m * n }, (_, value) => value).find((value) => value % m === r % m && value % n === s % n)!;
      return { q: `$x\\equiv${r % m}\\;(\\bmod\\;${m})$，$x\\equiv${s % n}\\;(\\bmod\\;${n})$，求 $x$`, a: x, note: `设 $x=${m}t+${r % m}$，代入第二式求 $t$` };
    }, 90),
    quiz('congruence-solution-count', '解的个数', NUMBER, 'number', (d) => {
      const [a, m, b] = [d.int(2, 20), d.int(6, 30), d.int(0, 29)];
      const g = gcd(a, m);
      const right = d.is(0.7) ? (b * g) % m : b % m;
      return { q: `$${a}x\\equiv${right}\\;(\\bmod\\;${m})$ 在 $0\\le x<${m}$ 内有几个解？`, a: right % g ? 0 : g, note: '$g=(a,m)$ 整除 $b$ 时有 $g$ 个解，否则无解' };
    }, 50),
  ]),
  group('fermat', '费马小定理', [
    quiz('fermat-power', '用费马小定理求余数', '输入最小的非负余数。', 'number', (d) => {
      const [p, k, r] = [d.pick([5, 7, 11, 13, 17]), d.int(3, 20), d.int(1, 4)];
      const a = d.int(2, p - 1);
      return { q: `求 $${a}^{${k * (p - 1) + r}}$ 除以 ${p} 的余数`, a: powerMod(a, r, p), note: `$a^{p-1}\\equiv1$，所以指数只看除以 ${p - 1} 的余数` };
    }, 60),
    quiz('euler-totient', '欧拉函数', NUMBER, 'number', (d) => {
      const { n } = product(d);
      return { q: `从 1 到 ${n}，有几个数与 ${n} 互质？`, a: Array.from({ length: n }, (_, place) => place + 1).filter((value) => gcd(value, n) === 1).length, note: '$\\varphi(n)=n\\prod\\left(1-\\frac{1}{p}\\right)$' };
    }, 50),
    quiz('fermat-inverse', '由费马小定理求逆元', '输入最小的正整数 x。', 'number', (d) => {
      const p = d.pick([5, 7, 11, 13]);
      const a = d.int(2, p - 1);
      return { q: `$x\\equiv${a}^{${p - 2}}\\;(\\bmod\\;${p})$，求 $x$`, a: powerMod(a, p - 2, p), note: '$a\\cdot a^{p-2}\\equiv1$，所以 $x$ 是 $a$ 的逆元' };
    }, 60),
  ]),
  group('number-bases', '进位制', [
    quiz('to-decimal', '化为十进制', '输入十进制数。', 'number', (d) => {
      const [base, n] = [d.pick([2, 2, 3, 5, 8]), d.int(8, 200)];
      const value = base === 2 ? n % 64 + 4 : n;
      return { q: `把 $${inBase(value, base)}_{(${base})}$ 化为十进制`, a: value, note: '各位数字乘以底数的幂，再相加' };
    }, 40),
    quiz('from-decimal', '化为其他进制', '只输入各位数字。', 'number', (d) => {
      const [base, n] = [d.pick([2, 2, 3, 5, 8]), d.int(8, 200)];
      const value = base === 2 ? n % 64 + 4 : n;
      return { q: `把 ${value} 化为 ${base} 进制`, a: inBase(value, base), note: '反复除以底数，余数从后往前读' };
    }, 50),
    quiz('binary-add', '二进制加法', '只输入二进制的各位数字。', 'number', (d) => {
      const [a, b] = [d.int(4, 31), d.int(4, 31)];
      return { q: `求二进制数 $${inBase(a, 2)}+${inBase(b, 2)}$ 的和，用二进制表示`, a: inBase(a + b, 2), note: '逢二进一' };
    }, 50),
    quiz('hexadecimal', '十六进制', '输入十进制数。', 'number', (d) => {
      const n = d.int(17, 255);
      return { q: `把十六进制数 $\\mathtt{${inBase(n, 16)}}$ 化为十进制`, a: n, note: '$A$ 到 $F$ 表示 10 到 15' };
    }, 35),
  ]),
]);
