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
import { answerQuestion, beginRun, endQuestion, useQuizStore } from './store';

const cards = ['駅', '後', '前'].map((question) => ({ deckId: 'd', question, answers: ['えき'], note: '' }));

beforeEach(() => {
  useQuizStore.setState({ chats: {}, run: null });
  beginRun(startRun({ id: 'r', channel: 'ja', title: 'N5', instructions: '', rule: 'ja', cards }, 1000), 1000);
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
