import { expect, it } from 'vitest';
import type { PaperQuestion } from '../api/quizApi';
import { buildDeckIndex } from './deckTree';
import { GENERATED_DECKS } from './generators';
import { LESSONS_OF } from './lessons';
import { chosenIn, mockReport, mockScore, movedTo, numberAt, startMock } from './mock';
import { answerText, paperExam, questionsOfType, quizzesFor, type OpenPaper } from './papers';

const MATH = '57e000000000010000000000';
const question = (fields: Partial<PaperQuestion>): PaperQuestion => ({
  text: 'What is it?', options: null, answer: 1, passage: null, points: 2, solution: 'So it is.', note: '', topic: 'Sums', type: 'Sum', lesson: '',
  isOfficial: true, hasFigure: false, ...fields,
});
const paper: OpenPaper = {
  _id: 'a'.repeat(24), channel: MATH, title: 'November', date: '2026-11-15', minutes: 60, count: 3, seal: null, passages: { moon: 'The moon.' },
  questions: [question({}), question({ answer: null }), question({ options: ['Moon', 'Box'], passage: 'moon', points: 2.5, type: 'Word' })],
};

it('makes an exam of the questions with a known answer', () => {
  const exam = paperExam(paper);
  expect(exam.questions.map(({ number, isSheet, card }) => [number, isSheet, card.answers[0], card.passage])).toEqual([
    [1, true, 'B', undefined],
    [3, false, 'Box', 'The moon.'],
  ]);
  let run = startMock({ id: 'x', channel: MATH, rule: 'math' }, exam, 0);
  expect(numberAt(run, 1)).toBe(3);
  run = chosenIn(movedTo(chosenIn(run, 'B'), 1, 1000), 'Moon');
  const report = mockReport(run, 2000)!;
  expect(report).toMatchObject({ title: 'November', paper: paper._id, total: 2 });
  expect(report.answers.map(({ place, answer, typed, right, generated }) => [place, answer, typed, right, generated])).toEqual([
    [1, 'B', 'B', true, undefined],
    [3, 'B. Box', 'A. Moon', false, undefined],
  ]);
  expect(mockScore(report)).toMatchObject({ points: 2, maxPoints: 4.5 });
});

it('shows the right choice', () => {
  expect(paper.questions.map(answerText)).toEqual(['B', null, 'B. Box']);
});

it('finds the questions of a type only in open papers', () => {
  const sealed = { ...paper, _id: 'b', seal: 'hidden' as const, questions: undefined };
  expect(questionsOfType([sealed, paper], 'Word').map(({ number }) => number)).toEqual([3]);
});

it('finds quizzes for each lesson', () => {
  for (const channel of [MATH, '57e000000000020000000000', 'zh']) {
    const index = buildDeckIndex(GENERATED_DECKS.filter((deck) => deck.channel === channel));
    const names = new Set([...index.byId.values()].map(({ deck }) => deck.name));
    const lessons = new Set([...LESSONS_OF].filter(([name]) => names.has(name)).flatMap(([, ids]) => ids));
    for (const lesson of lessons) expect(quizzesFor(index, lesson), lesson).not.toHaveLength(0);
  }
  expect(quizzesFor(buildDeckIndex([]), '')).toEqual([]);
});
