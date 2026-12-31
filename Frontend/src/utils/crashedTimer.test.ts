import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readTimer, type ProblemTimer } from '../stem/problemTimer';
import {
  countCrash,
  crashPause,
  getSessionState,
  isProblemTimer,
  pauseTimerAtCrash,
  sessionElapsedMs,
  type ImmersionSession,
  type SessionTimerState,
} from './sessionTimer';

const MINUTE = 60_000;
const START = Date.parse('2026-12-31T10:00:00.000Z');
const at = (minutes: number) => START + minutes * MINUTE;
/** The app stopped after 40 minutes and started again after 100. */
const crash = { at: at(40), restartedAt: at(100) };

const immersion = (values: Partial<ImmersionSession> = {}): ImmersionSession => ({
  userId: 'u',
  title: '猫の本',
  media: { contentId: 'b1', type: 'book', title: { contentTitleNative: '猫の本' }, isAdult: false },
  accumulatedMs: 0,
  runningSince: at(0),
  startedAt: at(0),
  ...values,
});
const problems = (events: ProblemTimer['events'] = []): ProblemTimer => ({
  kind: 'stem', userId: 'u', title: '', resourceId: null, sectionId: null, sectionName: null, topicId: null,
  number: 1, startedAt: at(0), events,
});

const minutesAt = (state: SessionTimerState | null, now: number) =>
  (isProblemTimer(state) ? readTimer(state, now).totalMs : sessionElapsedMs(state as ImmersionSession, now)) / MINUTE;

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
});
const keep = (state: SessionTimerState) => localStorage.setItem('nihongo:session-timer', JSON.stringify(state));

describe.each([
  ['an immersion session', immersion(), immersion({ accumulatedMs: 10 * MINUTE, runningSince: at(20) })],
  ['the problem timer', problems(), problems([{ type: 'pause', at: at(10) }, { type: 'resume', at: at(20) }])],
])('a crash with %s', (_, whole, withBreak) => {
  it('pauses it where the app stopped', () => {
    keep(whole);
    const paused = pauseTimerAtCrash(crash);
    expect(minutesAt(paused, at(130))).toBe(40);
    expect(crashPause(paused, crash)).toBe(at(40));
    expect(pauseTimerAtCrash(crash), 'another window').toEqual(paused);
  });

  it('counts the time since then when the owner wants it', () => {
    keep(withBreak);
    expect(minutesAt(pauseTimerAtCrash(crash), at(130))).toBe(30);
    const counted = countCrash(crash);
    expect(minutesAt(counted, at(130))).toBe(120);
    expect(crashPause(counted, crash)).toBeNull();
  });
});

it('keeps no time of a run that started after the last sign of life', () => {
  keep(immersion({ accumulatedMs: 5 * MINUTE, runningSince: at(40.2) }));
  expect(minutesAt(pauseTimerAtCrash(crash), at(130))).toBe(5);
  keep(problems([{ type: 'pause', at: at(5) }, { type: 'resume', at: at(40.2) }]));
  expect(minutesAt(pauseTimerAtCrash(crash), at(130))).toBe(5);
});

it('leaves a timer that the crash did not stop', () => {
  for (const state of [
    immersion({ runningSince: at(101) }),
    immersion({ runningSince: null, accumulatedMs: 1, pausedAt: at(30) }),
    problems([{ type: 'pause', at: at(30) }]),
    problems([{ type: 'pause', at: at(30) }, { type: 'resume', at: at(101) }]),
  ]) {
    keep(state);
    expect(pauseTimerAtCrash(crash)).toEqual(state);
    expect(crashPause(getSessionState(), crash)).toBeNull();
    expect(countCrash(crash)).toEqual(state);
  }
});
