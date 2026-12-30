import { describe, expect, it } from 'vitest';
import { readCommand, readOrder } from './commands';
import {
  answered, conquestOf, currentCard, isOver, pausedForBreak, pausedRun, pickCards, questionMs, reportOf, resumedRun, scoreOf, settled, startRun,
} from './run';

const cards = ['駅', '後', '電車', '友達', '天気', '学生'].map((question) => ({
  deckId: 'd', question, answers: ['えき'], note: '',
}));
const start = () => startRun({ id: 'r', channel: 'ja', title: 'N5', rule: 'ja', cards }, 1000);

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

  it('pauses for a break that starts after it, also during a later question', () => {
    const { run } = answered(start(), 'eki', 3000);
    expect(pausedForBreak(run, 2000).since).toBeNull();
    expect(pausedForBreak(run, 500)).toBe(run);
    // The old start of the break still arrives after the owner continues.
    const resumed = resumedRun(pausedForBreak(run, 4000), 9000);
    expect(pausedForBreak(resumed, 4000)).toBe(resumed);
    expect(pausedForBreak(resumed, 9500).since).toBeNull();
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

describe('a test', () => {
  const test = () => ({ ...start(), mode: 'test' as const, decks: ['b', 'a'] });

  it('gives one try for each question', () => {
    const { run, isRight } = answered(test(), 'えぎ', 2000);
    expect(isRight).toBe(false);
    expect(run.answers).toMatchObject([{ right: false, typed: 'えぎ', tries: 1, seconds: 1 }]);
    expect(currentCard(run)?.question).toBe('後');
  });

  it('counts the questions after a stop as missed', () => {
    const run = settled(answered(test(), 'えき', 2000).run, 'stopped', 3000);
    const report = reportOf(run, 3000);
    expect(report).toMatchObject({ kind: 'test', decks: ['b', 'a'], total: 6 });
    expect(scoreOf(report)).toEqual({ right: 1, total: 6, percent: 17, isPassed: false });
    expect(scoreOf(reportOf(settled(start(), 'skipped', 2000), 2000)), 'a practice has no pass mark').toEqual({ right: 0, total: 1, percent: 0 });
  });

  it('passes with 80 percent', () => {
    const answers = Array.from({ length: 5 }, (_, index) => ({ right: index > 0 }) as never);
    const report = { channel: 'ja', title: '', startedAt: '', endedAt: '', answers, kind: 'test' as const, total: 5 };
    expect(scoreOf(report).isPassed).toBe(true);
    expect(scoreOf({ ...report, total: 6 }).isPassed).toBe(false);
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
  expect(readCommand('！ＱＵＩＺ　N5')).toEqual({ kind: 'start', names: ['n5'], count: null, mode: 'practice' });
  expect(readCommand('!quiz n5 20')).toEqual({ kind: 'start', names: ['n5'], count: 20, mode: 'practice' });
  expect(readCommand('!quiz mistakes all')).toEqual({ kind: 'start', names: ['mistakes'], count: null, mode: 'practice' });
  expect(readCommand('!quiz n5 0')).toEqual({ kind: 'unknown', text: '0' });
  expect(readCommand('!quiz n5 inferno')).toEqual({ kind: 'unknown', text: 'inferno' });
  expect(readCommand('!reports')).toEqual({ kind: 'reports' });
  expect(readCommand('!help')).toEqual({ kind: 'unknown', text: '!help' });
  expect([readOrder('S'), readOrder('stop'), readOrder('sa')]).toEqual(['skip', 'stop', null]);
});

it('keeps the state of a conquest in its report', () => {
  const conquest = { round: 'one', conquered: 3, total: 5 };
  let run = startRun({ id: 'r', channel: 'ja', title: 'N5', rule: 'ja', mode: 'conquest', decks: ['d'], conquest, cards: cards.slice(0, 2) }, 1000);
  run = answered(answered(run, 'えぎ', 2000).run, 'えき', 3000).run;
  expect(conquestOf(reportOf(run, 3000))).toEqual({ done: 3, total: 5, isOver: false });
  const report = reportOf(answered(run, 'えき', 4000).run, 4000);
  expect(report).toMatchObject({ kind: 'conquest', decks: ['d'], ...conquest });
  expect(conquestOf(report)).toEqual({ done: 4, total: 5, isOver: false });
  expect(conquestOf({ ...report, conquered: 4 })?.isOver).toBe(true);
  expect(scoreOf(report).isPassed).toBeUndefined();
  expect(conquestOf(reportOf(start(), 2000))).toBeNull();
});
