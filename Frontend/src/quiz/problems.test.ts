import { beforeEach, describe, expect, it } from 'vitest';
import { buildDeckIndex } from './deckTree';
import { problemsText } from './problems';
import { isOver, limitMs, questionMs, scoreOf, settled, startRun, withTimeLimit, type QuizRun } from './run';
import { answerQuestion, beginRun, countLastAsRight, endQuestion, reportResult, useQuizStore } from './store';

const card = (question: string) => ({ deckId: 'd', question, answers: ['a'], note: '' });
const start = (mode?: QuizRun['mode']) =>
  startRun({ id: 'r', channel: 'ja', title: 'T', rule: 'ja', mode, cards: ['1', '2', '3', '4', '5', '6'].map(card) }, 0);

describe('a quiz without a time limit', () => {
  it('waits for each answer, and the server still gets a time that it takes', () => {
    const run = withTimeLimit(start(), false, 1000);
    expect(limitMs(run)).toBe(Infinity);
    expect(questionMs(run, 61_000)).toBe(60_000);
    expect(settled(run, 'skipped', 5_000_000).answers[0].seconds).toBe(600);
  });

  it('does not end after some slow skips', () => {
    let run = withTimeLimit(start(), false, 0);
    for (let at = 1; at <= 5; at += 1) run = settled(run, 'skipped', at * 60_000);
    expect(isOver(run)).toBe(false);
  });

  it('gives the question its whole time when the limit comes back, and a test keeps the limit', () => {
    const run = withTimeLimit(withTimeLimit(start(), false, 0), true, 90_000);
    expect(questionMs(run, 91_000)).toBe(1000);
    expect(limitMs(withTimeLimit(start('test'), false, 0))).toBe(16_000);
  });
});

describe('a wrong question', () => {
  beforeEach(() => useQuizStore.setState({ chats: {}, run: null }));
  const chat = () => useQuizStore.getState().chats.ja;
  const results = () => chat().flatMap((message) => (message.kind === 'result' ? [message] : []));

  it('does not count, while the quiz runs and after it', () => {
    beginRun({ ...start(), cards: [card('1'), card('2')] }, 0);
    endQuestion('skipped', 1000);
    expect(reportResult('ja', results()[0].id, 'Old answer')).toBeNull();
    expect(useQuizStore.getState().run?.answers[0].problem).toBe('Old answer');
    expect(countLastAsRight('ja')).toBeNull();
    endQuestion('skipped', 2000);
    const report = () => chat().flatMap((message) => (message.kind === 'report' ? [message.report] : []))[0];
    expect(scoreOf(report())).toMatchObject({ right: 0, total: 1 });
    expect(reportResult('ja', results()[1].id, '')).toBe('r');
    expect(report().answers.map(({ problem }) => problem)).toEqual(['Old answer', '']);
    expect(scoreOf(report())).toEqual({ right: 0, total: 0, percent: 0 });
  });

  it('leaves the total of a test', () => {
    beginRun({ ...start('test'), decks: ['d'], cards: [card('1'), card('2')] }, 0);
    answerQuestion('b', 1000);
    reportResult('ja', results()[0].id, '');
    answerQuestion('a', 2000);
    const report = chat().flatMap((message) => (message.kind === 'report' ? [message.report] : []))[0];
    expect(scoreOf(report)).toEqual({ right: 1, total: 1, percent: 100, isPassed: true });
  });

  it('is a text to copy, with only the parts that it has', () => {
    const answer = { ...card('$1+1$'), answer: '$3$', typed: '2', right: false, tries: 1, seconds: 1, problem: 'It is 2' };
    const index = buildDeckIndex([{ _id: 'd', channel: 'ja', name: 'add', title: 'Sums', instructions: '', cards: 0, createdAt: '', updatedAt: '' }]);
    expect(problemsText([{ report: 'r', place: 0, endedAt: '2026-12-31T10:00:00Z', answer }], index)).toBe(
      'Quiz: add (Sums)\nQuestion: $1+1$\nAnswer: $3$\nTyped: 2\nProblem: It is 2\nDate: 2026-12-31',
    );
  });
});
