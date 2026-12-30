import { describe, expect, it } from 'vitest';
import { isForgottenSession, sessionLogValues, sessionMinutes, usualMinutes } from './forgottenTimer';
import type { ImmersionSession } from './sessionTimer';

const START = Date.parse('2026-12-26T10:00:00.000Z');
const HOUR = 3_600_000;
const text = (hours: number) => new Date(START + hours * HOUR).toISOString();

/** A paused session. The last run comes after a break of `breakHours`. */
const session = (firstRun: number, breakHours: number, lastRun: number): ImmersionSession => ({
  userId: 'u',
  title: '猫の本',
  media: { contentId: 'b1', type: 'book', title: { contentTitleNative: '猫の本' }, isAdult: false },
  accumulatedMs: (firstRun + lastRun) * HOUR,
  runningSince: null,
  startedAt: START,
  pausedAt: START + (firstRun + breakHours + lastRun) * HOUR,
  lastRunMs: lastRun * HOUR,
});

describe('usualMinutes', () => {
  const logs = (mediaId: string, ...times: (number | undefined)[]) => times.map((time) => ({ mediaId, time }));

  it('takes the middle time of the title', () => {
    expect(usualMinutes([...logs('b1', 30, 500, 40), ...logs('b2', 90, 90, 90, 90)], 'b1')).toBe(40);
    expect(usualMinutes(logs('b1', 30, 50, 40, 60), 'b1')).toBe(45);
  });

  it('takes the type when the title has few logs with a time', () => {
    expect(usualMinutes([...logs('b1', 30, undefined, 0), ...logs('b2', 90, 80)], 'b1')).toBe(80);
  });

  it('gives nothing when no logs show it', () => {
    expect(usualMinutes(logs('b1', 30, 40), 'b1')).toBeNull();
  });
});

it('asks after 3 hours, and later when long sessions are usual', () => {
  expect(isForgottenSession(180, null)).toBe(false);
  expect(isForgottenSession(181, null)).toBe(true);
  expect(isForgottenSession(181, 45)).toBe(true);
  expect(isForgottenSession(300, 150)).toBe(false);
  expect(isForgottenSession(301, 150)).toBe(true);
});

describe('sessionLogValues', () => {
  it('keeps the language of the session', () => {
    expect(sessionLogValues({ ...session(1, 2, 7), language: 'zh' }).language).toBe('zh');
    expect(sessionLogValues(session(1, 2, 7)).language).toBeUndefined();
  });

  it('keeps all of the time and both moments', () => {
    const values = sessionLogValues(session(1, 2, 7));
    expect(values).toEqual({ hours: 8, minutes: 0, startedAt: text(0), endedAt: text(10) });
  });

  it('counts at least one minute', () => {
    expect(sessionMinutes(session(0, 0, 0))).toBe(1);
    expect(sessionLogValues(session(0, 0, 0))).toMatchObject({ hours: 0, minutes: 1, endedAt: text(0) });
  });

  it('moves the end back with the time', () => {
    expect(sessionLogValues(session(0, 0, 7), 90)).toEqual({ hours: 1, minutes: 30, startedAt: text(0), endedAt: text(1.5) });
    expect(sessionLogValues(session(1, 2, 7), 90).endedAt).toBe(text(3.5));
  });

  it('gives no end when the cut goes over a break', () => {
    expect(sessionLogValues(session(5, 1, 1), 90).endedAt).toBeUndefined();
    expect(sessionLogValues({ ...session(0, 0, 7), lastRunMs: undefined }, 90).endedAt).toBeUndefined();
  });
});
