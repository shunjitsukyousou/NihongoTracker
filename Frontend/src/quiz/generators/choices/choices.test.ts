import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { splitMath } from '../../../utils/mathText';
import { chosenOption, isCardRight, letterOf } from '../../answers';
import { passes } from '../../checks';
import { buildDeckIndex } from '../../deckTree';
import { splitFigures } from '../../figures';
import { examQuizzes } from '../../mockPaper';
import { GENERATED_DECKS, generatorOf, idOf } from '..';
import { makeChoiceProblem } from '.';
import { askFor } from './words';

/** The same numbers for each run of the tests. */
function seeded(seed: number) {
  let state = seed + 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

const RUNS = 5;
const quizzes = ['57e000000000010000000000', '57e000000000020000000000'].flatMap((channel) =>
  examQuizzes(channel, buildDeckIndex(GENERATED_DECKS.filter((deck) => deck.channel === channel))).map((id) => ({ id, name: generatorOf(id)!.name })));
const made = new Map(quizzes.map(({ id }) => [id, Array.from({ length: RUNS }, (_, seed) => makeChoiceProblem(id, seeded(seed * 7919 + 1)))]));

/** They have no three good wrong answers, so an exam with choices leaves them out. */
const WITHOUT = [
  'acceleration-possible', 'ampere-possible', 'at-key-places', 'conic-foci-axis', 'curve-or-line', 'ellipse-axis', 'has-current', 'hyperbola-axis',
  'is-total-reflection', 'perpendicular-check', 'same-function-domain', 'scalar-or-vector', 'sum-does-it-fit', 'throw-arrows', 'trig-sign', 'trig-sign-radians',
];

describe('the choices', () => {
  it('leave out only these quizzes', () => {
    expect(quizzes.filter(({ id }) => made.get(id)!.every((card) => !card)).map(({ name }) => name).sort()).toEqual(WITHOUT);
  });

  it('have one right answer and no two with the same meaning', () => {
    const checked = new Set<string>();
    for (const { id, name } of quizzes) {
      const { kind } = generatorOf(id)!;
      for (const card of made.get(id)!) {
        if (!card) continue;
        const { question, options = [], answers, note } = card;
        const about = `${name}: ${question} => ${options.join(' | ')}`;
        expect(options, about).toHaveLength(4);
        expect(options.map((option, place) => [chosenOption(option, options, 'stem') === place, chosenOption(letterOf(place), options, 'stem') === place]).flat(), about).not.toContain(false);
        expect(options.filter((option) => isCardRight(option, card, 'stem')), about).toEqual(answers);
        if (kind !== 'word' && kind !== 'number') {
          const plain = options.map((option) => option.replace(/^\$|\$$/g, ''));
          const same = plain.flatMap((one, place) => plain.slice(place + 1).filter((other) => passes(kind, other, one)));
          expect(same, about).toEqual([]);
        }
        for (const text of [question, note, ...options]) {
          expect(text.length, about).toBeLessThanOrEqual(text === note ? 2000 : 600);
          expect(text, about).not.toMatch(/NaN|undefined|Infinity|null|\[object|\d{12}|\d\.\d{7}/);
          for (const { kind: part, text: formula } of splitMath(splitFigures(text).text)) {
            if (part !== 'text' && !checked.has(formula)) katex.renderToString(formula, { throwOnError: true, strict: 'error' });
            checked.add(formula);
          }
        }
        for (const option of options) expect(option, about).not.toMatch(/\[figure|\+-|--|\+\+|\+\s*[=)]|(?<![\d.,_^])1[a-z](?![a-z])/);
      }
    }
  }, 60_000);

  it('come with what the question asks for, without how to type it', () => {
    expect(askFor('输入长轴长。', '$x^2+\\frac{y^2}{4}=1$')).toBe('求长轴长。');
    expect(askFor('输入最小的正数 x。', '求 $y=\\sin x$ 的对称轴')).toBe('求最小的正数 x。');
    expect(askFor('哪个量不变？输入“压强”“体积”或“温度”（也可输入 p / V / T）。', '')).toBe('哪个量不变？');
    expect(askFor('输入数值。', '$5!$')).toBe('');
    expect(askFor('输入 a。', '求 $a$')).toBe('');
  });

  it('keep the letters of a picture', () => {
    const id = idOf('57e000000000020000000000', 'curve-velocity');
    expect(makeChoiceProblem(id, seeded(1))!.options).toEqual(['a', 'b', 'c', 'd']);
  });
});
