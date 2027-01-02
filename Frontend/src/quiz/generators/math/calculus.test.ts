import { expect, it } from 'vitest';
import { keyboardForm } from '../../../utils/mathText';
import { readExpression, valueOf, type Expression } from '../../expression';
import type { Generator, Group } from '../quiz';
import { Dice } from '../tools';
import { math } from '.';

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
const RUNS = 40;
const problems = generatorsIn(math).flatMap((generator) =>
  Array.from({ length: RUNS }, (_, seed) => {
    const { q, a } = generator.make(new Dice(seeded(seed * 104729 + 7)));
    return { name: generator.name, q, a: `${Array.isArray(a) ? a[0] : a}` };
  }));

type Rule = (x: number) => number;
/** A formula in LaTeX as a function of its one letter, or null when the app cannot read it. */
function ruleOf(latex: string, letter = 'x'): Rule | null {
  const read = readExpression(keyboardForm(`$${latex}$`, true));
  return read && ((x) => valueOf(read, (name) => (name === letter ? x : NaN)));
}
const numberOf = (latex: string) => (/infty/.test(latex) ? (latex.startsWith('-') ? -Infinity : Infinity) : ruleOf(latex)?.(NaN) ?? NaN);
const isNear = (a: number, b: number, error = 1e-5) => Math.abs(a - b) <= error * Math.max(1, Math.abs(b));

/**
 * The integral between the limits, also when one is infinite or the function is not bounded at one.
 * The places crowd together at both ends (tanh-sinh).
 */
function integralOf(rule: Rule, low: number, high: number): number {
  if (low === -Infinity && high === Infinity) return integralOf(rule, -Infinity, 0) + integralOf(rule, 0, Infinity);
  if (low === -Infinity) return integralOf((x) => rule(-x), -high, Infinity);
  const [middle, half] = [(low + high) / 2, (high - low) / 2];
  const step = 1 / 64;
  let all = 0;
  for (let n = -256; n <= 256; n += 1) {
    const t = n * step;
    const [x, weight] = high === Infinity
      ? [low + Math.exp((Math.PI / 2) * Math.sinh(t)), (Math.PI / 2) * Math.cosh(t) * Math.exp((Math.PI / 2) * Math.sinh(t))]
      : [middle + half * Math.tanh((Math.PI / 2) * Math.sinh(t)), (half * (Math.PI / 2) * Math.cosh(t)) / Math.cosh((Math.PI / 2) * Math.sinh(t)) ** 2];
    if (x === low || x === high || !Number.isFinite(x)) continue;
    const value = rule(x) * weight;
    if (Number.isFinite(value)) all += value * step;
  }
  return all;
}

const slopeAt = (rule: Rule, x: number, h = 1e-4) => (rule(x - 2 * h) - 8 * rule(x - h) + 8 * rule(x + h) - rule(x + 2 * h)) / (12 * h);

/** Reports the problems where the computed value is another one. It also needs enough of them, so a new form of the question is found. */
function check(least: number, isRight: (problem: (typeof problems)[number]) => boolean | null) {
  const wrong: string[] = [];
  const names = new Set<string>();
  for (const problem of problems) {
    const result = isRight(problem);
    if (result === null) continue;
    names.add(problem.name);
    if (!result) wrong.push(`${problem.name}: ${problem.q} is ${problem.a}`);
  }
  expect(wrong).toEqual([]);
  expect(names.size, [...names].join(' ')).toBeGreaterThanOrEqual(least);
}

it('has the right derivatives', () => {
  check(12, ({ q, a }) => {
    const text = /^\$f\(x\)=([^$]+)\$，求 \$f'\(x\)\$$/.exec(q)?.[1];
    const [rule, answer] = [text ? ruleOf(text) : null, ruleOf(a)];
    if (!rule || !answer) return null;
    const places = [0.31, 0.77, 1.43, 2.19].filter((x) => Number.isFinite(slopeAt(rule, x)));
    return places.length > 1 && places.every((x) => isNear(answer(x), slopeAt(rule, x), 1e-4));
  });
});

it('has the right antiderivatives', () => {
  check(2, ({ q, a }) => {
    const text = /^\$F'\(x\)=([^$]+)\$，\$F\(0\)=0\$/.exec(q)?.[1];
    const [rule, answer] = [text ? ruleOf(text) : null, ruleOf(a)];
    if (!rule || !answer) return null;
    return isNear(answer(0), 0) && [0.4, 1.3, 2.2].every((x) => isNear(slopeAt(answer, x), rule(x)));
  });
});

it('has the right integrals', () => {
  check(20, ({ q, a }) => {
    const [, low, high, inner, letter] = /^求 \$\\int_\{(.+?)\}\^\{((?:[^{}]|\{[^{}]*\}|\{(?:[^{}]|\{[^{}]*\})*\})+)\}(.+)\\,\\mathrm\{d\}(\w)\$$/.exec(q) ?? [];
    const rule = inner ? ruleOf(inner, letter) : null;
    if (!rule || /int/.test(inner)) return null;
    const [from, to, answer] = [low, high, a].map(numberOf);
    if ([from, to, answer].some(Number.isNaN)) return null;
    // A function with a corner needs more places, so split the interval there.
    const corner = /\|x-(\d+)\|/.exec(inner)?.[1];
    const value = corner ? integralOf(rule, from, Number(corner)) + integralOf(rule, Number(corner), to) : integralOf(rule, from, to);
    return isNear(value, answer, 1e-5);
  });
});

it('has the right limits', () => {
  check(14, ({ q, a }) => {
    const [, letter, to, inner] = /^求 \$\\lim_\{(\w)\\to ([^}]*(?:\{[^}]*\})?)\}(.+)\$$/.exec(q) ?? [];
    const rule = inner ? ruleOf(inner, letter) : null;
    const answer = numberOf(a);
    if (!rule || Number.isNaN(answer)) return null;
    const isFar = to.includes('infty');
    const sign = to.startsWith('-') && isFar ? -1 : 1;
    const at = isFar ? 0 : Number(to.replace('^+', ''));
    // The differences become small in turn, and the last ones can lose all digits. So one near value is enough.
    const values = (isFar ? [150, 1e3, 1e4, 1e5, 1e6, 1e7] : [1e-1, 3e-2, 1e-2, 3e-3, 1e-3, 1e-4, 1e-6]).map((h) => rule(isFar ? sign * h : at + h));
    return values.some((value) => isNear(value, answer, 2e-3));
  });
});

it('has answers that satisfy their differential equations', () => {
  check(12, ({ q, a }) => {
    const [, equation, at, value, , slope] = /^解 \$([^$]+)=0\$，|^解 \$([^$]+)\$，/.test(q)
      ? (/^解 \$([^$]+)\$，\$y\((\d)\)=([^$]+)\$(，\$y'\(\d\)=([^$]+)\$)?，求/.exec(q) ?? [])
      : [];
    const answer = ruleOf(a);
    if (!equation || !answer) return null;
    const start = Number(at);
    const sides = equation.replace(/y''/g, '{W}').replace(/y'/g, '{V}').split('=').map((side) => readExpression(keyboardForm(`$${side}$`, true)));
    if (sides.length !== 2 || sides.some((side) => !side)) return null;
    const places = [0.05, 0.11, 0.17].map((step) => start + step);
    const holds = places.every((x) => {
      const values: Record<string, number> = { x, y: answer(x), V: slopeAt(answer, x, 1e-3), W: slopeAt((t) => slopeAt(answer, t, 1e-3), x, 1e-3) };
      const [left, right] = (sides as Expression[]).map((side) => valueOf(side, (name) => values[name] ?? NaN));
      return Math.abs(left - right) <= 1e-4 * Math.max(1, Math.abs(values.W), Math.abs(values.V), Math.abs(values.y));
    });
    return holds && isNear(answer(start), numberOf(value)) && (!slope || isNear(slopeAt(answer, start), numberOf(slope), 1e-4));
  });
});

it('has the right sums of series', () => {
  check(3, ({ q, a }) => {
    const [, first, inner] = /^求 \$\\sum_\{n=(\d)\}\^\{\\infty\}([^$]+)\$$/.exec(q) ?? [];
    const rule = inner && !inner.includes('!') ? ruleOf(inner, 'n') : null;
    const answer = numberOf(a);
    if (!rule || Number.isNaN(answer)) return null;
    let all = 0;
    for (let n = Number(first); n < 20000; n += 1) {
      const value = rule(n);
      if (!Number.isFinite(value)) break;
      all += value;
    }
    return isNear(all, answer, 1e-3);
  });
});
