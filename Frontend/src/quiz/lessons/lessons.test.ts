import { readFileSync } from 'node:fs';
import katex from 'katex';
import { expect, it } from 'vitest';
import { splitMath } from '../../utils/mathText';
import { splitBold } from '../cardText';
import { buildDeckIndex } from '../deckTree';
import { GENERATED_DECKS, idOf } from '../generators';
import { LESSONS_OF, lessonsOf, newLessons } from '.';
import { hasExample, readLessons, readLines } from './text';

const [MATH, PHYSICS] = ['57e000000000010000000000', '57e000000000020000000000'];
const FILES = [[MATH, 'math', 72], [PHYSICS, 'physics', 76], ['zh', 'chinese', 32]] as const;
const lessonsIn = (file: string) => readLessons(readFileSync(new URL(`./${file}.md`, import.meta.url), 'utf8'));
const indexOf = (channel: string) => buildDeckIndex(GENERATED_DECKS.filter((deck) => deck.channel === channel));

it('knows each name of the list', () => {
  const names = new Set(GENERATED_DECKS.map(({ name }) => name));
  expect([...LESSONS_OF.keys()].filter((name) => !names.has(name))).toEqual([]);
});

it.each(FILES)('uses each lesson of %s (%s)', (channel, file, count) => {
  const lessons = lessonsIn(file);
  expect(lessons.size).toBe(count);
  const index = indexOf(channel);
  const used = new Set([...index.byId.values()].filter(({ children }) => !children.length).flatMap(({ deck }) => lessonsOf(index, [deck._id])));
  expect([...used].sort()).toEqual([...lessons.keys()].sort());
});

it.each(FILES)('can show each line of %s (%s)', (channel, file) => {
  for (const [id, { title, text }] of lessonsIn(file)) {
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
  expect(lessonsOf(index, [id('circles')])).toEqual(['circle_standard', 'circle_general']);
  expect(lessonsOf(index, [id('csca')])).toEqual([]);
  expect(lessonsOf(index, [id('point-line-distance')])).toEqual([]);
  const answered = (quiz: string) => quiz === id('circle-radius');
  expect(newLessons(index, [id('circle-center')], answered)).toEqual([]);
  expect(newLessons(index, [id('circles')], answered)).toEqual(['circle_general']);
});

it('reads the lines of a lesson', () => {
  expect(readLines('## 要点\n\n- a：\n  ① b\n2. c')).toEqual([
    { kind: 'heading', text: '要点', isInside: false },
    { kind: 'item', mark: '•', text: 'a：', isInside: false },
    { kind: 'text', text: '① b', isInside: true },
    { kind: 'item', mark: '2.', text: 'c', isInside: false },
  ]);
});
