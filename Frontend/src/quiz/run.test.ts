import { describe, expect, it } from 'vitest';
import { readCommand, readOrder } from './commands';
import { answered, currentCard, isOver, pausedRun, pickCards, questionMs, reportOf, resumedRun, settled, startRun } from './run';

const cards = ['駅', '後', '電車', '友達', '天気', '学生'].map((question) => ({
  deckId: 'd', question, answers: ['えき'], note: '',
}));
const start = () => startRun({ id: 'r', channel: 'ja', title: 'N5', instructions: '', rule: 'ja', cards }, 1000);

describe('a run', () => {
  it('shows the next question at the moment of the answer', () => {
    const { run, isRight } = answered(start(), 'eki', 3500);
    expect(isRight).toBe(true);
    expect(run.answers).toEqual([
      { deckId: 'd', question: '駅', answer: 'えき', note: '', typed: 'eki', right: true, tries: 1, seconds: 2.5 },
    ]);
    expect(currentCard(run)?.question).toBe('後');
    expect(questionMs(run, 3500)).toBe(0);
    expect(questionMs(run, 4000)).toBe(500);
  });

  it('keeps the question after a wrong answer, and its time', () => {
    const wrong = answered(start(), 'えぎ', 3000);
    expect(wrong.isRight).toBe(false);
    expect(currentCard(wrong.run)?.question).toBe('駅');
    expect(questionMs(wrong.run, 3000)).toBe(2000);
    const late = settled(wrong.run, 'timeout', 60_000);
    expect(late.answers[0]).toMatchObject({ right: false, typed: 'えぎ', tries: 1, seconds: 16 });
    expect(answered(wrong.run, 'えき', 4000).run.answers[0]).toMatchObject({ right: true, tries: 2 });
  });

  it('does not count the time of a pause', () => {
    const paused = pausedRun(start(), 3000);
    expect(questionMs(paused, 90_000)).toBe(2000);
    expect(pausedRun(paused, 90_000)).toBe(paused);
    expect(questionMs(resumedRun(paused, 90_000), 91_000)).toBe(3000);
  });

  it('ends after the last card, or when nobody answers', () => {
    let run = start();
    for (let at = 1; at <= 5; at += 1) {
      expect(isOver(run)).toBe(false);
      run = settled(run, 'timeout', 1000 + at * 16_000);
    }
    expect(isOver(run)).toBe(true);
    let skipped = start();
    for (let at = 1; at <= 5; at += 1) skipped = settled(skipped, 'skipped', 1000 + at * 1000);
    expect(isOver(skipped)).toBe(false);
    expect(isOver(settled(skipped, 'skipped', 9000))).toBe(true);
  });

  it('reports the questions that ended', () => {
    const report = reportOf(settled(start(), 'skipped', 2000), 5000);
    expect(report).toMatchObject({ channel: 'ja', title: 'N5', startedAt: '1970-01-01T00:00:01.000Z', endedAt: '1970-01-01T00:00:05.000Z' });
    expect(report.answers).toHaveLength(1);
  });
});

it('picks each card at most once', () => {
  const numbers = Array.from({ length: 50 }, (_, index) => index);
  expect([...pickCards(numbers, null)].sort((a, b) => a - b)).toEqual(numbers);
  expect(new Set(pickCards(numbers, 10)).size).toBe(10);
  expect(pickCards(numbers, 80)).toHaveLength(50);
  expect(pickCards([1, 2, 3], null, () => 0)).toEqual([2, 3, 1]);
});

it('reads commands', () => {
  expect(readCommand('えき')).toBeNull();
  expect(readCommand('!quiz')).toEqual({ kind: 'list' });
  expect(readCommand('！ＱＵＩＺ　N5')).toEqual({ kind: 'start', name: 'n5', count: null });
  expect(readCommand('!quiz n5 20')).toEqual({ kind: 'start', name: 'n5', count: 20 });
  expect(readCommand('!quiz mistakes all')).toEqual({ kind: 'start', name: 'mistakes', count: null });
  expect(readCommand('!quiz n5 0')).toEqual({ kind: 'unknown', text: '0' });
  expect(readCommand('!quiz n5 conquest')).toEqual({ kind: 'unknown', text: 'conquest' });
  expect(readCommand('!reports')).toEqual({ kind: 'reports' });
  expect(readCommand('!help')).toEqual({ kind: 'unknown', text: '!help' });
  expect([readOrder('S'), readOrder('stop'), readOrder('sa')]).toEqual(['skip', 'stop', null]);
});
