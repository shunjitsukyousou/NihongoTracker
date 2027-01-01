import { describe, expect, it } from 'vitest';
import { keyboardForm } from '../../../utils/mathText';
import { passes, readSet } from '../../checks';
import { readExpression, valueOf } from '../../expression';
import { drawFigure, splitFigures } from '../../figures';
import { GENERATED_DECKS, makeProblem } from '..';

const idOf = (name: string) => GENERATED_DECKS.find((deck) => deck.name === name)!._id;
const some = (name: string, count = 150) => Array.from({ length: count }, () => makeProblem(idOf(name))!);
const formulas = (text: string) => [...text.matchAll(/\$([^$]+)\$/g)].map((match) => match[1]);
const ruleOf = (latex: string) => {
  const read = readExpression(keyboardForm(`$${latex}$`, true));
  if (!read) throw new Error(latex);
  return (x: number) => valueOf(read, () => x);
};
const STEP = Math.PI / 720;

describe('the trigonometric equations', () => {
  const names = ['sin-equation', 'cos-equation', 'tan-equation', 'trig-equation-linear', 'trig-equation-multiple', 'trig-equation-shift', 'sin-quadratic-equation',
    'cos-quadratic-equation', 'trig-equation-mixed', 'trig-equation-product', 'trig-equation-double', 'trig-equation-ratio', 'trig-equation-wave'];
  const general = ['sin-equation-all', 'cos-equation-all', 'tan-equation-all', 'trig-equation-inner-all'];

  it.each([...names, ...general])('%s has all solutions', (name) => {
    for (const { question, answers } of some(name)) {
      const [left, right] = question.replace(/\$/g, '').split('=').map(ruleOf);
      // Each solution is a multiple of pi/720 here.
      const found = Array.from({ length: 1440 }, (_, place) => place * STEP).filter((x) => Math.abs(left(x) - right(x)) < 1e-9);
      expect(found.length, question).toBeGreaterThan(0);
      if (names.includes(name)) expect(passes('list', found.map((x) => `${x / Math.PI}*pi`).join(','), answers[0]), `${question}: ${answers[0]}`).toBe(true);
      else expect(passes('periodic', found.map((x) => `${x / Math.PI}*pi+2kpi`).join(','), answers[0]), `${question}: ${answers[0]}`).toBe(true);
    }
  });

  it('counts the solutions', () => {
    for (const { question, answers } of some('trig-solution-count')) {
      const [equation, range] = formulas(question);
      const [left, right] = equation.split('=').map(ruleOf);
      const end = ruleOf(/,(.*)\\right/.exec(range)![1])(0);
      let count = 0;
      const total = 40000;
      const level = right(0);
      const values = Array.from({ length: total + 1 }, (_, place) => left((end * place) / total) - level);
      for (let place = 1; place < total; place += 1) {
        const [before, now, after] = [values[place - 1], values[place], values[place + 1]];
        const isZero = Math.abs(now) < 1e-10;
        if (isZero || (place > 1 && Math.abs(before) >= 1e-10 && before * now < 0) || (Math.abs(now) < 1e-7 && Math.abs(now) < Math.abs(before) && Math.abs(now) < Math.abs(after))) count += 1;
      }
      expect(count, question).toBe(Number(answers[0].replace(/\$/g, '')));
    }
  });
});

/** Says if an x is in an interval with k in its ends. Reads the answer only once for all x. */
function intervalsOf(answer: string) {
  const [, open, low, high, close] = /^\$\\left([[(])(.*),(.*)\\right([\])])\$$/.exec(answer)!;
  const ends = [low, high].map((end) => readExpression(keyboardForm(`$${end}$`, true))!);
  const intervals = Array.from({ length: 25 }, (_, place) => ends.map((end) => valueOf(end, () => place - 12)));
  return (x: number) => intervals.some(([from, to]) => (Math.abs(x - from) < 1e-9 ? open === '[' : Math.abs(x - to) < 1e-9 ? close === ']' : from < x && x < to));
}
// The ends are multiples of pi/72, and these places are between them too.
const PLACES = Array.from({ length: 289 }, (_, place) => ((place - 144) * Math.PI) / 144);

describe('the trigonometric inequalities', () => {
  const compare = (text: string) => {
    const [, left, sign, right] = /^(.*?)(\\ge|\\le(?!ft)|>|<)(.*)$/.exec(text)!;
    const [a, b] = [ruleOf(left), ruleOf(right)];
    return (x: number) => {
      const difference = a(x) - b(x);
      if (Math.abs(a(x)) > 1e9) return false;
      if (Math.abs(difference) < 1e-9) return sign.startsWith('\\');
      return difference > 0 === (sign === '\\ge' || sign === '>');
    };
  };
  it.each(['sin-inequality', 'cos-inequality'])('%s', (name) => {
    for (const { question, answers } of some(name)) {
      const [holds, set] = [compare(formulas(question)[0]), readSet(keyboardForm(answers[0], true))!];
      const places = PLACES.filter((place) => place > -1e-9 && place < 2 * Math.PI - 1e-9);
      expect(places.filter((x) => set.has(x) !== holds(x)), `${question}: ${answers[0]} is wrong for these x`).toEqual([]);
      expect(set.has(2 * Math.PI)).toBe(false);
    }
  });
  it.each(['sin-inequality-all', 'cos-inequality-all', 'tan-inequality-all', 'trig-inequality-inner'])('%s', (name) => {
    for (const { question, answers } of some(name)) {
      const holds = compare(formulas(question)[0]);
      const isInside = intervalsOf(answers[0]);
      expect(PLACES.filter((x) => isInside(x) !== holds(x)), `${question}: ${answers[0]} is wrong for these x`).toEqual([]);
    }
  });
  it('trig-root-domain', () => {
    for (const { question, answers } of some('trig-root-domain')) {
      const inside = ruleOf(/^y=\\sqrt\{(.*)\}$/.exec(formulas(question)[0])![1]);
      const isInside = intervalsOf(answers[0]);
      expect(PLACES.filter((x) => isInside(x) !== (inside(x) > -1e-9)), `${question}: ${answers[0]} is wrong for these x`).toEqual([]);
    }
  });
});

describe('the graphs', () => {
  it.each([
    ['sin-rise-intervals', 1], ['sin-fall-intervals', -1], ['cos-rise-intervals', 1], ['cos-fall-intervals', -1], ['wave-rise', 1], ['squares-wave-rise', 1], ['tan-rise-intervals', 1],
  ] as const)('%s', (name, sign) => {
    for (const { question, answers } of some(name)) {
      const rule = ruleOf(formulas(question)[0].replace('y=', ''));
      const places = PLACES.map((x) => x + 0.003).filter((x) => Math.abs(rule(x)) < 40);
      const changes = (x: number) => (rule(x + 1e-6) - rule(x - 1e-6)) * sign > 0;
      const isInside = intervalsOf(answers[answers.length - 1]);
      expect(places.filter((x) => isInside(x) !== changes(x)), `${question}: ${answers[0]} is wrong for these x`).toEqual([]);
    }
  });

  it.each(['trig-axes-all', 'trig-centers-all', 'wave-top-place', 'tan-undefined-all'])('%s', (name) => {
    for (const { question, answers } of some(name)) {
      const rule = ruleOf(formulas(question)[0].replace('y=', ''));
      const side = question.includes('最大') ? 1 : -1;
      const most = name === 'wave-top-place' ? Math.max(...PLACES.map((place) => side * rule(place))) : NaN;
      const isRight = (x: number) => {
        const pairs = [0.1, 0.23, 0.41].map((step) => [rule(x - step), rule(x + step)]);
        if (name === 'trig-axes-all') return pairs.every(([a, b]) => Math.abs(a - b) < 1e-7);
        if (name === 'trig-centers-all') return pairs.every(([a, b]) => Math.abs(a + b) < 1e-6 * Math.max(1, Math.abs(a)));
        if (name === 'tan-undefined-all') return Math.abs(rule(x)) > 1e9;
        return side * rule(x) > most - 1e-9;
      };
      const found = Array.from({ length: 1440 }, (_, place) => place * STEP).filter(isRight);
      expect(passes('periodic', found.map((x) => `${x / Math.PI}*pi+2kpi`).join(','), answers[0]), `${question}: ${answers[0]}`).toBe(true);
    }
  });

  it.each(['squares-wave-top', 'trig-quadratic-top', 'sin-cos-sum-range'])('%s', (name) => {
    for (const { question, answers } of some(name)) {
      const rule = ruleOf(formulas(question)[0].replace('y=', ''));
      const values = Array.from({ length: 20000 }, (_, place) => rule((place * Math.PI) / 10000));
      const best = question.includes('最大') ? Math.max(...values) : Math.min(...values);
      expect(Math.abs(ruleOf(answers[0].replace(/\$/g, ''))(0) - best), `${question}: ${answers[0]}`).toBeLessThan(1e-5);
    }
  });

  it('trig-range-part', () => {
    for (const { question, answers } of some('trig-range-part')) {
      const [rule, range] = [ruleOf(formulas(question)[0].replace('y=', '')), readSet(keyboardForm(`$${formulas(question)[1]}$`, true))!];
      const set = readSet(keyboardForm(answers[0], true))!;
      const [from, to] = range.ends;
      const values = Array.from({ length: 7201 }, (_, place) => rule(from + ((to - from) * place) / 7200));
      expect([Math.min(...values), Math.max(...values)].map((value) => Math.round(value * 1e5) + 0), question).toEqual(set.ends.map((value) => Math.round(value * 1e5) + 0));
    }
  });

  it('draws the function of the answer', () => {
    for (const { question, answers } of some('graph-formula')) {
      const [spec] = splitFigures(question).figures;
      expect(drawFigure(spec), spec).not.toBeNull();
      const [, high, low, start, ...marks] = spec.split(' ');
      const rule = ruleOf(answers[0].replace(/\$|y=/g, ''));
      const wave = (quarter: number) => (Number(high) + Number(low)) / 2 + ((Number(high) - Number(low)) / 2) * Math.sin((quarter * Math.PI) / 2);
      expect(rule(0)).toBeCloseTo(wave(Number(start) / 90), 9);
      for (const mark of marks) {
        const [quarter, x] = mark.split(':');
        const place = valueOf(readExpression(x.replace('π', 'pi'))!, () => NaN);
        for (const step of [0, 0.01]) expect(rule(place + step), question).toBeCloseTo(wave(Number(quarter)) + (rule(place + step) - rule(place)), 9);
        expect(rule(place)).toBeCloseTo(wave(Number(quarter)), 9);
      }
    }
  });
});
