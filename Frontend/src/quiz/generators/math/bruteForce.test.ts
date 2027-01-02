import { expect, it } from 'vitest';
import { keyboardForm } from '../../../utils/mathText';
import { readSet } from '../../checks';
import { readExpression, valueOf } from '../../expression';
import type { Generator, Group } from '../quiz';
import { Dice } from '../tools';
import { math } from '.';

/** These tests read a question, look for its answer by trying all cases, and compare it with the one of the quiz. */

/** The same numbers for each run of the tests. */
function seeded(seed: number) {
  let state = seed + 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}
const generatorsIn = (parts: Group['parts']): Generator[] =>
  parts.flatMap((part) => ('parts' in part ? generatorsIn(part.parts) : 'make' in part ? [part] : []));
const byName = new Map(generatorsIn(math).map((generator) => [generator.name, generator]));
const RUNS = 120;

/** Checks the problems of a quiz. */
function check(name: string, isRight: (q: string, a: string) => boolean) {
  const wrong: string[] = [];
  for (let seed = 0; seed < RUNS; seed += 1) {
    const { q, a } = byName.get(name)!.make(new Dice(seeded(seed * 104729 + 11)));
    const answer = `${Array.isArray(a) ? a[0] : a}`;
    if (!isRight(q, answer)) wrong.push(`${q} is ${answer}`);
  }
  expect(wrong, name).toEqual([]);
}

/** The value of a formula in LaTeX, with these letters. NaN when it cannot be read. */
function value(latex: string, letters: Record<string, number> = {}) {
  const read = readExpression(keyboardForm(`$${latex}$`, true));
  return read ? valueOf(read, (name) => letters[name] ?? NaN) : NaN;
}
const isNear = (a: number, b: number) => Math.abs(a - b) < 1e-7 * Math.max(1, Math.abs(b));
/** The whole numbers of a text, in their order. */
const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number);
const upTo = (n: number, first = 1) => Array.from({ length: n }, (_, place) => first + place);
const total = (values: number[]) => values.reduce((all, one) => all + one, 0);
/** The parts of a list or of a tuple. */
const partsOf = (text: string) => text.replace(/^\\?[{(]|\\?[})]$/g, '').split(/,(?:\\,)?/);
/** All rows of a length with values from 0 to size-1. */
const rows = (length: number, size: number): number[][] =>
  length ? rows(length - 1, size).flatMap((row) => upTo(size, 0).map((one) => [...row, one])) : [[]];

it('has all solutions of the equations with fractions', () => {
  const places = upTo(961, -480).map((n) => n / 12);
  for (const name of ['equal-fractions', 'fraction-to-quadratic', 'false-root', 'opposite-denominators']) {
    check(name, (q, a) => {
      const [left, right] = q.replace(/\$/g, '').split('=');
      const found = places.filter((x) => isNear(value(left, { x }), value(right, { x })));
      const answers = a === '\\varnothing' ? [] : partsOf(a).map(Number).sort((one, other) => one - other);
      return `${found}` === `${answers}`;
    });
  }
  // With the right m, the left side is 1 for each x, so the only solution is the one that makes the denominator 0.
  check('false-root-parameter', (q, a) => {
    const [left, right] = /\$([^$]*=[^$]*)\$/.exec(q)![1].split('=');
    return [0.3, 11.7].every((x) => isNear(value(left, { x, m: Number(a) }), 1)) && Number(right) !== 1;
  });
  check('work-together', (q, a) => {
    const [more, both] = numbers(q);
    return `${upTo(200).filter((x) => isNear(1 / x + 1 / (x + more), 1 / both))}` === a;
  });
  check('boat-speed', (q, a) => {
    const [water, way, hours] = numbers(q);
    return `${upTo(200, water + 1).filter((v) => isNear(way / (v + water) + way / (v - water), hours))}` === a;
  });
});

/** The factors of each row of a linear system, and its right sides. */
function readSystem(q: string, letters: string[], known: Record<string, number> = {}) {
  const lines = /\\begin\{cases\}(.*)\\end\{cases\}/.exec(q)![1].split('\\\\').map((line) => line.split('='));
  const zero = Object.fromEntries(letters.map((letter) => [letter, 0]));
  return {
    factors: lines.map(([left]) => letters.map((letter) => value(left.replace(/([kmn])([xy])/g, '$1*$2'), { ...known, ...zero, [letter]: 1 }))),
    right: lines.map(([, right]) => value(right, known)),
  };
}
/** 0, 1, or Infinity, the number of solutions of two equations. */
function countSolutions({ factors: [[a, b], [c, d]], right: [e, f] }: ReturnType<typeof readSystem>) {
  if (a * d !== b * c) return 1;
  return a * f === c * e && b * f === d * e ? Infinity : 0;
}

it('has the right linear systems', () => {
  check('system-solution-count', (q, a) => countSolutions(readSystem(q, ['x', 'y'])) === (a === 'inf' ? Infinity : Number(a)));
  check('system-none-parameter', (q, a) => countSolutions(readSystem(q, ['x', 'y'], { k: Number(a) })) === 0);
  check('system-many-parameters', (q, a) => {
    const [m, n] = partsOf(a).map(Number);
    return countSolutions(readSystem(q, ['x', 'y'], { m, n })) === Infinity;
  });
  check('system-three-letters', (q, a) => {
    const { factors: [u, v, w], right } = readSystem(q, ['x', 'y', 'z']);
    const volume = total([0, 1, 2].map((k) => u[k] * (v[(k + 1) % 3] * w[(k + 2) % 3] - v[(k + 2) % 3] * w[(k + 1) % 3])));
    const answer = partsOf(a).map(Number);
    return volume !== 0 && [u, v, w].every((row, place) => total(row.map((factor, k) => factor * answer[k])) === right[place]);
  });
});

type Rule = (x: number) => number;
const PLACES = [-7.3, -4.1, -2.6, -1.2, -0.35, 0.45, 1.7, 3.2, 5.8, 9.1, 14.6];
/** Each change of a graph, in the words of the questions. */
const CHANGES: [RegExp, (rule: Rule, match: string[]) => Rule][] = [
  [/向([左右上下])平移 (\d+) 个单位/, (rule, [, way, size]) => {
    const [right, up] = [(way === '右' ? 1 : way === '左' ? -1 : 0) * Number(size), (way === '上' ? 1 : way === '下' ? -1 : 0) * Number(size)];
    return (x) => rule(x - right) + up;
  }],
  [/纵坐标变为原来的 \$([^$]*)\$ 倍/, (rule, [, size]) => (x) => value(size) * rule(x)],
  [/横坐标变为原来的 \$([^$]*)\$ 倍/, (rule, [, size]) => (x) => rule(x / value(size))],
  [/关于 x 轴对称/, (rule) => (x) => -rule(x)],
  [/关于 y 轴(?:对称的图象|的对称图形，再|的对称图形，求)/, (rule) => (x) => rule(-x)],
  [/关于原点对称/, (rule) => (x) => -rule(-x)],
  [/x 轴下方的部分沿 x 轴翻折/, (rule) => (x) => Math.abs(rule(x))],
  [/^保留/, (rule) => (x) => rule(Math.abs(x))],
];

it('moves the points of the graphs', () => {
  for (const name of ['curve-shift', 'curve-stretch-y', 'curve-stretch-x', 'curve-reflect', 'curve-absolute', 'transform-order']) {
    check(name, (q, a) => {
      const start = /\$y=([^$]*)\$/.exec(q)![1];
      const steps = CHANGES.flatMap(([pattern, change]) => [...q.matchAll(new RegExp(pattern, 'g'))].map((match) => ({ at: match.index, match, change })));
      steps.sort((one, other) => one.at - other.at);
      const result = steps.reduce<Rule>((rule, { change, match }) => change(rule, match), (x) => value(start, { x }));
      const pairs = PLACES.map((x) => [result(x), value(a.replace('y=', ''), { x })]);
      return steps.length > 0 && pairs.filter(([right]) => Number.isFinite(right)).length > 1 && pairs.every(([right, got]) => (Number.isFinite(right) ? isNear(got, right) : !Number.isFinite(got)));
    });
  }
  const f: Rule = (x) => x ** 3 + x;
  check('shift-after-stretch', (q, a) => {
    const size = value(/变为原来的 \$([^$]*)\$/.exec(q)![1]);
    const inner = /y=f\\left\((.*)\\right\)/.exec(q)![1];
    return PLACES.every((x) => isNear(f((x - Number(a)) / size), f(value(inner, { x }))));
  });
  check('transform-point', (q, a) => {
    const [x, y] = partsOf(a).map(Number);
    const [p, r] = partsOf(/点 \$([^$]*)\$/.exec(q)![1]).map(Number);
    const [, before, inner, after] = /y=([^$]*)f\(([^$]*)\)([^$]*)\$ 的图象必过/.exec(q)!;
    return value(inner, { x }) === p && value(`${before}(${r})${after}`) === y;
  });
});

type Complex = [number, number];
const times = ([a, b]: Complex, [c, d]: Complex): Complex => [a * c - b * d, a * d + b * c];
const raised = (z: Complex, n: number) => upTo(n).reduce<Complex>((all) => times(all, z), [1, 0]);
const isSame = (z: Complex, w: Complex) => isNear(z[0] - w[0], 0) && isNear(z[1] - w[1], 0);
const isDistinct = (all: Complex[]) => all.every((z, place) => all.every((w, other) => place === other || !isSame(z, w)));
/** A complex number from its text: the value without i, and what i adds. */
const complex = (text: string): Complex => [value(text, { i: 0 }), value(text, { i: 1 }) - value(text, { i: 0 })];
const onCircle = (angle: number, r = 1): Complex => [r * Math.cos(angle), r * Math.sin(angle)];

it('has the roots of complex numbers', () => {
  check('square-roots-of', (q, a) => isSame(raised(complex(a.replace('\\pm', '')), 2), complex(/\$([^$]*)\$/.exec(q)![1])));
  check('roots-of-real', (q, a) => {
    const [, n, right] = /z\^(\d)=(-?\d+)/.exec(q)!;
    const all = partsOf(a).map(complex);
    return all.length === Number(n) && isDistinct(all) && all.every((z) => isSame(raised(z, Number(n)), [Number(right), 0]));
  });
  check('roots-modulus', (q, a) => {
    const [, n, right] = /z\^(\d)=([^$]*)\$/.exec(q)!;
    return isNear(value(a), Math.hypot(...complex(right)) ** (1 / Number(n)));
  });
  check('roots-arguments', (q, a) => {
    const [, n, right] = /z\^(\d)=([^$]*)\$/.exec(q)!;
    const [angles, w] = [a.split(',\\,').map((angle) => value(angle)), complex(right)];
    return angles.length === Number(n) && isDistinct(angles.map((angle) => onCircle(angle))) &&
      angles.every((angle) => angle >= 0 && angle < 2 * Math.PI - 1e-9 && isSame(raised(onCircle(angle, Math.hypot(...w) ** (1 / Number(n))), Number(n)), w));
  });
  check('other-fourth-roots', (q, a) => {
    const all = [/\$([^$]*)\$/.exec(q)![1], ...a.split(',\\,')].map(complex);
    return all.length === 4 && isDistinct(all) && all.every((z) => isSame(raised(z, 4), raised(all[0], 4)));
  });
  check('roots-polygon', (q, a) => {
    const [n, right] = numbers(q);
    const corners = upTo(n, 0).map((k) => onCircle((2 * Math.PI * k) / n, right ** (1 / n)));
    const area = total(corners.map(([x, y], k) => x * corners[(k + 1) % n][1] - y * corners[(k + 1) % n][0])) / 2;
    return isNear(value(a), q.includes('面积') ? area : Math.hypot(corners[0][0] - corners[1][0], corners[0][1] - corners[1][1]));
  });
  check('unity-power-sum', (q, a) => {
    const [n, k] = [Number(/i\}\{(\d+)\}/.exec(q)![1]), Number(/1\+\\omega\^\{(\d+)\}/.exec(q)![1])];
    return isNear(total(upTo(n, 0).map((j) => Math.cos((2 * Math.PI * j * k) / n))), Number(a)) && q.includes(`\\omega^{${(n - 1) * k}}`);
  });
  check('unity-order', (q, a) => {
    const [n, k] = [Number(/i\}\{(\d+)\}/.exec(q)![1]), Number(/\\omega\^\{(\d+)\}/.exec(q)![1])];
    return upTo(n).find((m) => (m * k) % n === 0) === Number(a);
  });
});

it('counts the ways', () => {
  check('sum-rule', (q, a) => total(numbers(q)) === Number(a));
  const things = (q: string) => numbers(q).flatMap((count, kind) => Array.from({ length: count }, () => kind));
  check('one-or-each', (q, a) => {
    const all = things(q);
    const sets = all.flatMap((x, i) => all.slice(i + 1).flatMap((y, j) => all.slice(i + j + 2).map((z) => new Set([x, y, z]).size)));
    return Number(a) === (q.includes('各取') ? sets.filter((size) => size === 3).length : all.length);
  });
  check('two-of-different-kinds', (q, a) => {
    const all = things(q);
    return total(all.map((x, place) => all.slice(place + 1).filter((y) => y !== x).length)) === Number(a);
  });
  check('routes-with-stop', (q, a) => {
    const ways = [...q.matchAll(/从([甲乙丁])地(?:直接)?到([乙丙丁])地有 (\d+) 条路/g)].flatMap(([, from, to, count]) => Array.from({ length: Number(count) }, () => [from, to]));
    const reached = (from: string): number => (from === '丙' ? 1 : total(ways.filter(([start]) => start === from).map(([, to]) => reached(to))));
    return reached('甲') === Number(a);
  });
  check('letters-in-boxes', (q, a) => {
    const [first, second] = numbers(q);
    const [n, m] = q.includes('密码') ? [second, first] : [first, second];
    return rows(n, m).length === Number(a);
  });
  check('digits-with-repeats', (q, a) => {
    const [top, size] = [Number(/ldots,(\d)/.exec(q)![1]), Number(/(\d) 位/.exec(q)![1])];
    const wanted = q.includes('偶数') ? [0] : q.includes('奇数') ? [1] : [0, 1];
    return upTo(9 * 10 ** (size - 1), 10 ** (size - 1)).filter((n) => wanted.includes(n % 2) && [...`${n}`].every((digit) => Number(digit) <= top)).length === Number(a);
  });
  check('coloring', (q, a) => {
    const [n, k, isRing] = [...numbers(q), q.includes('圆')] as [number, number, boolean];
    return rows(n, k).filter((row) => row.every((color, place) => (place ? color !== row[place - 1] : !isRing || color !== row[n - 1]))).length === Number(a);
  });
});

it('has the right relations', () => {
  const has = (q: string) => {
    const pairs = new Set([...q.matchAll(/\((\d),(\d)\)/g)].map(([, a, b]) => a + b));
    return (a: number, b: number) => pairs.has(`${a}${b}`);
  };
  const three = [1, 2, 3];
  check('relation-property', (q, a) => {
    const R = has(q);
    const isTrue = q.includes('反对称') ? three.every((x) => three.every((y) => x === y || !(R(x, y) && R(y, x))))
      : q.includes('自反') ? three.every((x) => R(x, x))
        : q.includes('对称') ? three.every((x) => three.every((y) => R(x, y) === R(y, x)))
          : three.every((x) => three.every((y) => three.every((z) => !(R(x, y) && R(y, z)) || R(x, z))));
    return isTrue === (a === '是');
  });
  const counted = new Map<string, number>();
  check('count-relations', (q, a) => {
    const count = value(a);
    if (q.includes('$')) {
      const [n, m] = numbers(q);
      return isNear(Math.log2(count), n * m);
    }
    const n = numbers(q)[0];
    if (!counted.has(q)) {
      let all = 0;
      for (let set = 0; set < 2 ** (n * n); set += 1) {
        const R = (x: number, y: number) => (set >> (x * n + y)) & 1;
        const places = upTo(n, 0);
        if (q.includes('反对称') ? places.every((x) => places.every((y) => x === y || !(R(x, y) && R(y, x))))
          : q.includes('自反') ? places.every((x) => R(x, x))
            : !q.includes('对称') || places.every((x) => places.every((y) => R(x, y) === R(y, x)))) all += 1;
      }
      counted.set(q, all);
    }
    return counted.get(q) === count;
  });
  check('class-count', (q, a) => {
    const size = Number(/ldots,(\d+)\\}/.exec(q)?.[1] ?? 0);
    const step = Number(/是 (\d+) 的倍数/.exec(q)?.[1] ?? 0);
    if (q.includes('整数集')) return Number(a) === step;
    if (q.includes('子集')) return Number(a) === new Set(rows(numbers(q)[0], 2).map(total)).size;
    const all = q.includes('{-') ? upTo(2 * size + 1, -size) : upTo(size);
    return Number(a) === new Set(all.map((x) => (step ? x % step : q.includes('位数') ? `${x}`.length : Math.abs(x)))).size;
  });
  check('partition-count', (q, a) => {
    const [n, k] = numbers(q);
    // Each block has the number of the first element in it.
    const all = rows(n, n).filter((row) => row.every((block, place) => row.indexOf(block) === block && block <= place));
    return Number(a) === all.filter((row) => !k || new Set(row).size === k).length;
  });
  check('pairs-of-partition', (q, a) => total([...q.split('划分为')[1].matchAll(/\\\{([^}]*)\\\}/g)].map(([, part]) => part.split(',').length ** 2)) === Number(a));
  check('is-partition', (q, a) => {
    const [parts, whole] = q.split('是 $');
    const blocks = [...parts.matchAll(/\\\{([^}]*)\\\}/g)].map(([, part]) => part.split(','));
    return (a === '是') === (!parts.includes('varnothing') && `${blocks.flat().sort()}` === `${/\\\{([^}]*)\\\}/.exec(whole)![1].split(',').sort()}`);
  });
});

it('numbers the sets', () => {
  const whole = upTo(200).flatMap((n) => [n, -n]);
  check('numbered-integers', (q, a) => {
    const list = [0, ...whole];
    const place = /第 (\d+) 个/.exec(q)?.[1];
    return place ? list[Number(place) - 1] === Number(a) : list[Number(a) - 1] === Number(/\$(-?\d+)\$ 是第几个/.exec(q)![1]);
  });
  check('numbered-pairs', (q, a) => {
    const list = upTo(20, 0).flatMap((s) => upTo(s + 1, 0).map((m) => `(${m},${s - m})`));
    return list[Number(a) - 1] === /\$([^$]*)\$ 是第几个/.exec(q)![1];
  });
  check('numbered-set', (q, a) => /\\\{(.*?),\\ldots/.exec(q)![1].split(',').every((one, place) => value(a, { n: place + 1 }) === Number(one)));
});

it('has the right kinds of functions', () => {
  check('finite-map-kind', (q, a) => {
    const images = [...q.matchAll(/f\(\d\)=([a-d])/g)].map(([, letter]) => letter);
    const [isInjective, isSurjective] = [new Set(images).size === images.length, new Set(images).size === /to\\\{([^}]*)\\\}/.exec(q)![1].split(',').length];
    return a === (isInjective ? (isSurjective ? '3' : '1') : isSurjective ? '2' : '4');
  });
  check('injective-domain', (q, a) => {
    const rule = /f\(x\)=([^$]*)\$/.exec(q)![1];
    return [0.5, 2].every((step) => isNear(value(rule, { x: Number(a) + step }), value(rule, { x: Number(a) - step }))) && /最小值/.test(q) === q.includes('[k');
  });
  check('surjective-onto', (q, a) => {
    const [rule, set] = [/f\(x\)=([^$]*)\$/.exec(q)![1], readSet(keyboardForm(`$${a}$`, true))!];
    const values = upTo(4001, -2000).map((n) => value(rule, { x: n / 10 }));
    const [low, high] = [Math.min(...values), Math.max(...values)];
    // The function comes near each end, and it reaches far where the set has no end.
    return values.every((one) => set.has(one) || set.has(one + 0.001) || set.has(one - 0.001)) && !(set.has(low - 0.05) && low > -100) && !(set.has(high + 0.05) && high < 100);
  });
  check('count-maps', (q, a) => {
    const [n, m] = numbers(q);
    const all = rows(n, m).filter((row) => {
      const size = new Set(row).size;
      return q.includes('单射') ? size === n : q.includes('满射') ? size === m : q.includes('双射') ? size === n && size === m : true;
    });
    return all.length === Number(a);
  });
});

it('has the right means and variances', () => {
  const readTable = (q: string) => {
    const [, heads, row] = /X&(.*?)\\\\\\hline P&(.*?)\\end/.exec(q)!;
    return [heads, row].map((text) => text.split('&'));
  };
  const moments = (q: string, known: Record<string, number> = {}) => {
    const [heads, row] = readTable(q);
    const shares = row.map((part) => value(part, known));
    const mean = total(heads.map((head, place) => Number(head) * shares[place]));
    return { all: total(shares), mean, variance: total(heads.map((head, place) => (Number(head) - mean) ** 2 * shares[place])) };
  };
  check('table-variance', (q, a) => isNear(value(a), moments(q).variance) && isNear(moments(q).all, 1));
  check('table-linear-change', (q, a) => {
    const { mean, variance } = moments(q);
    const Y = /Y=([^$]*)\$/.exec(q)![1];
    const [start, slope] = [value(Y, { X: 0 }), value(Y, { X: 1 }) - value(Y, { X: 0 })];
    return isNear(value(a), q.includes('E(Y)') ? slope * mean + start : slope ** 2 * variance);
  });
  check('table-from-mean', (q, a) => {
    const [first, second] = partsOf(a).map((part) => value(part));
    const { all, mean } = moments(q, { a: first, b: second });
    return isNear(all, 1) && isNear(mean, value(/E\(X\)=([^$]*)\$/.exec(q)![1])) && first > 0 && second > 0;
  });
  check('mean-gain', (q, a) => {
    if (q.includes('骰子')) {
      const [least, win, lose] = numbers(q);
      return isNear(value(a), total(upTo(6).map((face) => (face >= least ? win : -lose))) / 6);
    }
    const [n, one, large, many, small, price] = numbers(q);
    return isNear(value(a), total(upTo(n).map((ticket) => (ticket <= one ? large : ticket <= one + many ? small : 0) - price)) / n);
  });
});
