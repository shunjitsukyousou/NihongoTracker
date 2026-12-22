import { expect, it } from 'vitest';
import { effectiveLogMinutes } from './immersionTime';

it('counts 24 minutes for each episode of a log without a time', () => {
  expect(effectiveLogMinutes({ type: 'anime', episodes: 2 })).toBe(48);
  expect(effectiveLogMinutes({ type: 'tv show', episodes: 2 })).toBe(48);
  expect(effectiveLogMinutes({ type: 'tv show', episodes: 2, time: 90 })).toBe(90);
  expect(effectiveLogMinutes({ type: 'video', episodes: 2 })).toBe(0);
});
