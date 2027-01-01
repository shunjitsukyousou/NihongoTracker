import katex from 'katex';
import { expect, it } from 'vitest';
import { splitMath } from '../../utils/mathText';
import { splitBold } from '../cardText';
import { buildDeckIndex } from '../deckTree';
import { GENERATED_DECKS, idOf } from '../generators';
import { LESSONS_OF, lessonsOf, newLessons } from '.';
import { hasExample, loadLessons, readLines } from './text';

const [MATH, PHYSICS] = ['57e000000000010000000000', '57e000000000020000000000'];
const SUBJECTS = [[MATH, 'math', 489], [PHYSICS, 'physics', 76], ['zh', 'chinese', 32]] as const;
const indexOf = (channel: string) => buildDeckIndex(GENERATED_DECKS.filter((deck) => deck.channel === channel));

it('knows each name of the list', () => {
  const names = new Set(GENERATED_DECKS.map(({ name }) => name));
  expect([...LESSONS_OF.keys()].filter((name) => !names.has(name))).toEqual([]);
});

it.each(SUBJECTS)('uses each lesson of %s (%s)', async (channel, _, count) => {
  const lessons = await loadLessons(channel);
  expect(lessons.size).toBe(count);
  const index = indexOf(channel);
  const used = new Set([...index.byId.values()].filter(({ children }) => !children.length).flatMap(({ deck }) => lessonsOf(index, [deck._id])));
  expect([...used].sort()).toEqual([...lessons.keys()].sort());
});

it.each(SUBJECTS)('can show each line of %s (%s)', async (channel) => {
  for (const [id, { title, text }] of await loadLessons(channel)) {
    expect(text, id).toMatch(/^## 要点/);
    expect(text, id).toContain('## 易错');
    if (channel === 'zh') expect(hasExample(text), id).toBe(true);
    for (const { text: line } of [{ text: title }, ...readLines(text)]) {
      for (const part of splitBold(line).flatMap((styled) => splitMath(styled.text))) {
        if (part.kind === 'text') expect(part.text, `${id}: ${line}`).not.toMatch(/\*\*|\$|\\/);
        else expect(() => katex.renderToString(part.text, { throwOnError: true }), `${id}: ${part.text}`).not.toThrow();
      }
    }
  }
});

it('offers a lesson only before the first quiz that needs it', () => {
  const index = indexOf(MATH);
  const id = (name: string) => idOf(MATH, name);
  expect(lessonsOf(index, [id('circle-general-center')])).toEqual(['circle_general']);
  expect(lessonsOf(index, [id('circles')])).toEqual(['circle_standard', 'circle_general', 'line_circle']);
  expect(lessonsOf(index, [id('csca')])).toEqual([]);
  expect(lessonsOf(indexOf(PHYSICS), [idOf(PHYSICS, 'speed-units')])).toEqual([]);
  const answered = (quiz: string) => quiz === id('circle-radius');
  expect(newLessons(index, [id('circle-center')], answered)).toEqual([]);
  expect(newLessons(index, [id('circles')], answered)).toEqual(['circle_general', 'line_circle']);
});

it('reads the lines of a lesson', () => {
  expect(readLines('## 要点\n\n- a：\n  ① b\n2. c')).toEqual([
    { kind: 'heading', text: '要点', isInside: false },
    { kind: 'item', mark: '•', text: 'a：', isInside: false },
    { kind: 'text', text: '① b', isInside: true },
    { kind: 'item', mark: '2.', text: 'c', isInside: false },
  ]);
});
