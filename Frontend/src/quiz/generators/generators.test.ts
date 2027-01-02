import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { keyboardForm, splitMath } from '../../utils/mathText';
import { isCardRight } from '../answers';
import { passes, readSet } from '../checks';
import { splitFigures } from '../figures';
import { readExpression, valueOf, variablesOf, type Expression } from '../expression';
import { GENERATED_DECKS, generatorOf, idOf, isGenerator, makeProblem, makeProblems } from '.';

/** The same numbers for each run of the tests. */
function seeded(seed: number) {
  let state = seed + 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

/** Quizzes that show a formula and ask for something else than its value. */
const ASKS_MORE = ['coterminal-degrees', 'coterminal-radians', 'angle-quadrant', 'one-wave', 'complex-quadrant', 'complex-argument', 'solution-count', 'power-domain'];

const isComplexQuiz = (name: string) => /complex|-of-i$|plus-i/.test(name);
type Pair = [number, number];

/** The value with i as the imaginary unit. */
function complexValue(expression: Expression): Pair {
  if (expression.kind === 'number') return [expression.value, 0];
  if (expression.kind === 'variable') return [0, 1];
  const times = ([a, b]: Pair, [c, d]: Pair): Pair => [a * c - b * d, a * d + b * c];
  if (expression.kind === 'negative') return times([-1, 0], complexValue(expression.of));
  if (expression.kind === 'call') {
    const [a, b] = complexValue(expression.of);
    return [expression.name === 'abs' ? Math.hypot(a, b) : Math.sqrt(a), 0];
  }
  const [left, right] = [complexValue(expression.left), complexValue(expression.right)];
  if (expression.kind === '+') return [left[0] + right[0], left[1] + right[1]];
  if (expression.kind === '*') return times(left, right);
  if (expression.kind === '^') return Array.from({ length: right[0] }).reduce<Pair>((all) => times(all, left), [1, 0]);
  const [a, b] = times(left, [right[0], -right[1]]);
  return [a / (right[0] ** 2 + right[1] ** 2), b / (right[0] ** 2 + right[1] ** 2)];
}

/** The question as a text from the keyboard, when all of it is one formula. */
function formulaOf(question: string) {
  const parts = splitMath(question);
  return parts.length === 1 && parts[0].kind === 'inline' && !/binom|sum|vec/.test(question) ? keyboardForm(question, true) : null;
}

/** Places on both sides of each end that a question can have. Use one `expect` for all of them, because a call for each one takes minutes. */
const GRID = Array.from({ length: 1441 }, (_, place) => (place - 720) / 24);
const at = (expression: Expression, x: number) => valueOf(expression, () => x);

const generators = GENERATED_DECKS.filter(({ _id }) => isGenerator(_id));
const RUNS = 40;
const problems = (id: string) => Array.from({ length: RUNS }, (_, seed) => makeProblem(id, seeded(seed * 7919 + 1))!);
/** Fails with a text. The loops use this, because a call of `expect` for each of a million texts takes half a minute. */
const must = (isRight: boolean, problem: string) => {
  if (!isRight) expect.fail(problem);
};
/** The server refuses a longer text in a report. */
const MAX_TEXT = 600;

describe('the quizzes of the app', () => {
  it('have IDs and names that a command and a report can use', () => {
    const ids = GENERATED_DECKS.map(({ _id }) => _id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[\da-f]{24}$/.test(id))).toBe(true);
    const names = GENERATED_DECKS.map(({ channel, name }) => `${channel} ${name}`);
    expect(names.filter((name, place) => names.indexOf(name) !== place)).toEqual([]);
    const reserved = ['mistakes', 'all', 'test', 'conquest', 'restart', 'hardcore', 'inferno'];
    expect(GENERATED_DECKS.filter(({ name }) => !/^[a-z][a-z\d-]{1,24}$/.test(name) || reserved.includes(name)).map(({ name }) => name)).toEqual([]);
    expect(GENERATED_DECKS.filter(({ title }) => title.length > 60)).toEqual([]);
  });

  it('have Chinese texts, and only names of functions in Latin letters', () => {
    const allowed = /^(?:arcsin|arccos|arctan|sec|csc|cot|rho|kpi|CSCA|BC|sin|cos|tan|cbrt|sqrt|log|ln|lg|pi|inf|none|par|perp|out|on|in|bac|kx|by|ax|mx|ny|bi|kn|kb|mn|tb|AC|ABCD|ABD|OA|OB|cm|theta|delta|km|kg|rad|Hz|Pa|Wb|ohm|AC|BD|ab|bc|cd)$/;
    const words = (text: string) => (text.replace(/\$[^$]*\$/g, ' ').match(/[A-Za-z]{2,}/g) ?? []).filter((word) => !allowed.test(word));
    const texts = GENERATED_DECKS.flatMap(({ _id, title, instructions }) => {
      const made = isGenerator(_id) ? problems(_id).flatMap(({ question, note }) => [splitFigures(question).text, note]) : [];
      return [title, instructions, ...made];
    });
    expect([...new Set(texts.flatMap(words))]).toEqual([]);
    expect(texts.filter((text) => /\\text\{[^}]*[a-z]/.test(text))).toEqual([]);
  });

  it('keep their IDs, because the reports have them', () => {
    expect(idOf('57e000000000010000000000', 'log-sum')).toBe('3d5e0f81d652bf1c2854688b');
  });

  it('ask each quiz of a mix equally often, without the same question twice', () => {
    const ids = generators.slice(0, 5).map(({ _id }) => _id);
    const cards = makeProblems(ids, 20, seeded(3));
    expect(ids.map((id) => cards.filter(({ deckId }) => deckId === id).length)).toEqual([4, 4, 4, 4, 4]);
    expect(new Set(cards.map(({ deckId, question }) => deckId + question)).size).toBe(20);
    expect(makeProblems([], 5)).toEqual([]);
  });
});

describe.each(generators.map(({ name, _id }) => ({ name, id: _id })))('$name', ({ id }) => {
  it('makes problems that can be read and answered', () => {
    const cards = problems(id);
    const checked = new Set<string>();
    for (const { question, answers, note, seconds, check } of cards) {
      must(!splitFigures(question).text.includes('[figure'), `a picture that cannot be drawn: ${question}`);
      must(seconds > 0, `no time for ${question}`);
      for (const text of [question, note, ...answers]) {
        must(text.length <= MAX_TEXT, `too long: ${text}`);
        must((text.match(/\$/g) ?? []).length % 2 === 0, `a $ without its pair: ${text}`);
        for (const { kind, text: part } of splitMath(text)) {
          must(kind !== 'text' || !part.includes('$'), `a $ outside a formula: ${text}`);
          if (kind !== 'text' && !checked.has(part)) katex.renderToString(part, { throwOnError: true, strict: 'error' });
          checked.add(part);
        }
      }
      for (const text of [question, ...answers]) {
        must(!/NaN|undefined|Infinity|null|\[object|\d{12}|\d\.\d{7}/.test(text), `a value is missing: ${text}`);
        must(!/\+-|--|\+\+|\+\s*[=)]|(?<![\d.,_^])1[a-z](?![a-z])/.test(text), `a sign or a factor of 1: ${text}`);
      }
      for (const answer of answers) {
        // A word can have a letter such as Ω, which somebody types as it is.
        const typed = generatorOf(id)!.kind === 'word' ? answer : keyboardForm(answer);
        must(isCardRight(typed, { question, answers: [answer], note, check }, 'stem'), `${question} does not take ${typed}`);
      }
    }
    expect(new Set(cards.map(({ question }) => question)).size, 'different questions').toBeGreaterThanOrEqual(6);
  });

  it('has the right answer when the question is a formula that the app can compute', () => {
    const { name, kind } = generatorOf(id)!;
    if (ASKS_MORE.includes(name) || !['number', 'value', 'expanded', 'factored', 'reduced'].includes(kind)) return;
    for (const { question, answers } of problems(id)) {
      const formula = formulaOf(question);
      if (!formula || /=|cdots|square|log_\{a\}/.test(question)) continue;
      const [asked, answer] = [readExpression(formula), readExpression(keyboardForm(answers[0], true))];
      if (!asked || !answer) continue;
      if (isComplexQuiz(name)) {
        const [[a, b], [c, d]] = [complexValue(asked), complexValue(answer)];
        expect(Math.hypot(a - c, b - d) / Math.max(1, Math.hypot(c, d)), `${question} is ${answers[0]}`).toBeLessThan(1e-9);
      } else expect(passes('value', question, answers[0]), `${question} is ${answers[0]}`).toBe(true);
    }
  });

  it('has the right numbers in an inequality, an equation, a domain, or a range', () => {
    const { name, kind } = generatorOf(id)!;
    if (ASKS_MORE.includes(name)) return;
    for (const { question, answers } of problems(id)) {
      const text = `${question} is ${answers[0]}`;
      const about = /^函数 \$y=([^$]+)\$ 的(定义域|值域)$/.exec(question);
      if (about) {
        const [rule, set] = [readExpression(keyboardForm(`$${about[1]}$`, true)), readSet(keyboardForm(answers[0], true))];
        if (!rule || !set) continue;
        if (about[2] === '定义域') expect(GRID.filter((x) => Number.isFinite(at(rule, x)) !== set.has(x)), `${text}, wrong for these x`).toEqual([]);
        else {
          const values = [...GRID, -2000, 2000].map((x) => at(rule, x)).filter(Number.isFinite);
          expect(values.every((value) => set.has(value) || set.ends.some((end) => Math.abs(end - value) < 1e-7)), text).toBe(true);
          for (const end of set.ends) expect(Math.min(...values.map((value) => Math.abs(value - end))), `${text}, end ${end}`).toBeLessThan(0.02);
        }
        continue;
      }
      const formula = formulaOf(question);
      const sides = formula?.split(/(<=|>=|<|>|=)/);
      if (sides?.length !== 3) continue;
      const [left, right] = [readExpression(sides[0]), readExpression(sides[2])];
      if (!left || !right || variablesOf(left).concat(variablesOf(right)).some((letter) => letter !== 'x')) continue;
      if (kind === 'set') {
        const set = readSet(keyboardForm(answers[0], true));
        const wrong = GRID.filter((x) => {
          const [a, b] = [at(left, x), at(right, x)];
          const isEqual = Math.abs(a - b) < 1e-9;
          const holds = Number.isFinite(a) && Number.isFinite(b) && (isEqual ? sides[1].includes('=') : sides[1].startsWith('<') === a < b);
          return set!.has(x) !== holds;
        });
        expect(wrong, `${text}, wrong for these x`).toEqual([]);
      // `bruteForce.test.ts` looks for the solutions of an equation that has none.
      } else if (sides[1] === '=' && variablesOf(left).length && (kind === 'number' || kind === 'list') && !answers[0].includes('varnothing')) {
        const typed = keyboardForm(answers[0], true).replace(/^\(\((.*±.*)\)\/\((.*)\)\)$/, '(($1)/($2))');
        const solutions = (typed.includes('±') ? [typed.replace('±', '+'), typed.replace('±', '-')] : typed.split(',')).map(readExpression);
        for (const solution of solutions) {
          const x = at(solution!, 0);
          expect(Math.abs(at(left, x) - at(right, x)), `${text}, x = ${x}`).toBeLessThan(1e-7);
        }
      }
    }
  });
});
