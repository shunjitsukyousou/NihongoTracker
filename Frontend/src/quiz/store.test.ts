import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const items = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  });
});

import { startRun } from './run';
import { answerQuestion, beginRun, countLastAsRight, endQuestion, useQuizStore } from './store';

const cards = ['駅', '後', '前'].map((question) => ({ deckId: 'd', question, answers: ['えき'], note: '' }));

beforeEach(() => {
  useQuizStore.setState({ chats: {}, run: null });
  beginRun(startRun({ id: 'r', channel: 'ja', title: 'N5', rule: 'ja', cards }, 1000), 1000);
});

it('counts the question on the screen as missed after a stop', () => {
  answerQuestion('えき', 2000);
  answerQuestion('えぎ', 3000);
  endQuestion('stopped', 4000);
  const { run, chats } = useQuizStore.getState();
  expect(run).toBeNull();
  const [result, report] = chats.ja.slice(-2);
  expect(result).toMatchObject({ kind: 'result', outcome: 'stopped', right: 1, done: 2 });
  expect(report).toMatchObject({
    kind: 'report', id: 'r', report: { answers: [{ right: true }, { question: '後', right: false, typed: 'えぎ', seconds: 2 }] },
  });
});

it('keeps a report after a stop at the first question', () => {
  endQuestion('stopped', 2000);
  expect(useQuizStore.getState().chats.ja.slice(-1)[0]).toMatchObject({ kind: 'report', report: { answers: [{ right: false }] } });
});

const results = () => useQuizStore.getState().chats.ja.filter((message) => message.kind === 'result');

it('counts a typo as right in a running quiz', () => {
  expect(countLastAsRight('ja')).toBeNull();
  answerQuestion('えぎ', 2000);
  endQuestion('timeout', 3000);
  answerQuestion('えき', 4000);
  expect(countLastAsRight('ja')).toMatchObject({ answer: { question: '駅', typed: 'えぎ' }, reportId: null });
  expect(results()).toMatchObject([{ right: 1, done: 1, isCorrected: true }, { right: 2, done: 2, isCorrected: false }]);
  expect(useQuizStore.getState().run?.answers).toMatchObject([{ right: true }, { right: true }]);
  expect(countLastAsRight('ja')).toBeNull();
});

it('counts a typo of the last question as right in the report, and leaves earlier quizzes', () => {
  endQuestion('stopped', 2000);
  beginRun(startRun({ id: 'second', channel: 'ja', title: 'N5', rule: 'ja', cards }, 3000), 3000);
  endQuestion('skipped', 4000);
  endQuestion('stopped', 5000);
  expect(countLastAsRight('ja'), 'nobody answered the question of the stop').toMatchObject({ answer: { question: '駅' }, reportId: 'second' });
  expect(countLastAsRight('ja'), 'an earlier quiz stays').toBeNull();
  const reports = useQuizStore.getState().chats.ja.filter((message) => message.kind === 'report');
  expect(reports).toMatchObject([
    { report: { answers: [{ right: false }] } }, { report: { answers: [{ right: true }, { right: false }] } },
  ]);
  expect(results()).toMatchObject([{ right: 0 }, { right: 1, isCorrected: true }, { right: 1 }]);
});
