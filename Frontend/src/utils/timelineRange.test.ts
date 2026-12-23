import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { timelineRange } from './timelineRange';

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 1, 1, 12) }));
afterEach(() => void vi.useRealTimers());

it('gives whole periods, with weeks from Monday', () => {
  // February 1 is a Sunday.
  expect(timelineRange('week')).toEqual({ start: '2026-01-26', end: '2026-02-01' });
  expect(timelineRange('month')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  expect(timelineRange('year')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  expect(timelineRange('all')).toEqual({});
  expect(timelineRange('custom', '2026-01-05')).toEqual({ start: '2026-01-05', end: undefined });
});
