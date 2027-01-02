import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  for (const name of ['sessionStorage', 'localStorage']) {
    const items = new Map<string, string>();
    vi.stubGlobal(name, {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
  }
});

import { startRun } from './run';
import { answerQuestion, beginRun, countLastAsRight, endQuestion, keepStart, stopAfterQuestion, useQuizStore } from './store';

const cards = ['駅', '後', '前'].map((question) => ({ deckId: 'd', question, answers: ['えき'], note: '' }));

beforeEach(() => {
  useQuizStore.setState({ chats: {}, run: null });
  beginRun(startRun({ id: 'r', channel: 'ja', title: 'N5', rule: 'ja', cards }, 1000), 1000);
});

it('ends after the question on the screen when the owner stops', () => {
  answerQuestion('えき', 2000);
  const before = useQuizStore.getState().chats.ja;
  stopAfterQuestion();
  expect(useQuizStore.getState().chats.ja, 'the question stays').toBe(before);
  answerQuestion('えぎ', 3000);
  expect(useQuizStore.getState().run, 'a wrong answer leaves the question open').toMatchObject({ isStopping: true, tries: 1 });
  answerQuestion('えき', 4000);
  const { run, chats } = useQuizStore.getState();
  expect(run).toBeNull();
  const [result, report] = chats.ja.slice(-2);
  expect(result).toMatchObject({ kind: 'result', outcome: 'right', right: 2, done: 2 });
  expect(report).toMatchObject({
    kind: 'report', id: 'r', report: { answers: [{ right: true }, { question: '後', right: true, tries: 2, seconds: 2 }] },
  });
});

it('keeps the running quiz and an unsaved report after a restart of the app', async () => {
  answerQuestion('えき', 2000);
  beginRun(startRun({ id: 'zh', channel: 'zh', title: 'HSK', rule: 'zh', cards }, 1000), 1000);
  answerQuestion('えき', 2000);
  stopAfterQuestion();
  endQuestion('skipped', 3000);
  beginRun(startRun({ id: 'r', channel: 'ja', title: 'N5', rule: 'ja', cards }, 4000), 4000);
  answerQuestion('えき', 5000);
  sessionStorage.removeItem('quizChats');
  await useQuizStore.persist.rehydrate();
  const { run, chats } = useQuizStore.getState();
  expect(run).toMatchObject({ id: 'r', since: null, answers: [{ right: true }] });
  expect(chats.zh.slice(-1)[0]).toMatchObject({ kind: 'report', id: 'zh', state: 'failed' });
});

it('keeps the last start of each channel after the end of a quiz', () => {
  keepStart('ja', { kind: 'start', names: ['a', 'b'], count: 5, mode: 'conquest', isRestart: true });
  keepStart('math', { kind: 'start', names: ['c'], count: null, mode: 'practice' });
  answerQuestion('えき', 2000);
  stopAfterQuestion();
  endQuestion('skipped', 3000);
  // A repeat must not restart the conquest.
  expect(useQuizStore.getState().lastStarts.ja).toEqual({ kind: 'start', names: ['a', 'b'], count: 5, mode: 'conquest' });
  expect(useQuizStore.getState().lastStarts.math.names).toEqual(['c']);
});

it.each(['skipped', 'timeout'] as const)('ends a stopped quiz when its question is %s', (outcome) => {
  stopAfterQuestion();
  endQuestion(outcome, 2000);
  expect(useQuizStore.getState().run).toBeNull();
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
  stopAfterQuestion();
  endQuestion('skipped', 2000);
  beginRun(startRun({ id: 'second', channel: 'ja', title: 'N5', rule: 'ja', cards }, 3000), 3000);
  endQuestion('skipped', 4000);
  stopAfterQuestion();
  answerQuestion('えき', 5000);
  expect(countLastAsRight('ja')).toMatchObject({ answer: { question: '駅' }, reportId: 'second' });
  expect(countLastAsRight('ja'), 'an earlier quiz stays').toBeNull();
  const reports = useQuizStore.getState().chats.ja.filter((message) => message.kind === 'report');
  expect(reports).toMatchObject([
    { report: { answers: [{ right: false }] } }, { report: { answers: [{ right: true }, { right: true }] } },
  ]);
  expect(results()).toMatchObject([{ right: 0 }, { right: 1, isCorrected: true }, { right: 2 }]);
});

it('goes on after a wrong answer in a test, and a typo still counts as right', () => {
  stopAfterQuestion();
  endQuestion('skipped', 2000);
  beginRun(startRun({ id: 'test', channel: 'ja', title: 'N5', rule: 'ja', mode: 'test', decks: ['d'], cards }, 3000), 3000);
  answerQuestion('えぎ', 4000);
  const [result, question] = useQuizStore.getState().chats.ja.slice(-2);
  expect(result).toMatchObject({ kind: 'result', outcome: 'wrong', right: 0, done: 1 });
  expect(question).toMatchObject({ kind: 'question', title: 'Test: N5', number: 2 });
  expect(countLastAsRight('ja')).toMatchObject({ answer: { question: '駅' }, reportId: null });
});

it('ends a quiz from the map with the way back, also after a repeat', () => {
  const origin = { to: '/stem/map/geometry?at=ellipse', name: 'Ellipse' };
  beginRun(startRun({ id: 'map', channel: 'ja', title: 'N5', rule: 'ja', cards: cards.slice(0, 1), origin }, 3000), 3000);
  keepStart('ja', { kind: 'start', names: ['a'], count: 1, mode: 'practice', origin });
  endQuestion('skipped', 4000);
  expect(useQuizStore.getState().chats.ja.slice(-2)).toMatchObject([{ kind: 'report', id: 'map' }, { kind: 'return', ...origin }]);
  expect(countLastAsRight('ja')?.reportId, 'the report is still the last one').toBe('map');
  expect(useQuizStore.getState().lastStarts.ja.origin).toEqual(origin);
});
