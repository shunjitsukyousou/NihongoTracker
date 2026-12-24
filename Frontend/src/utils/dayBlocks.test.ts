import { describe, expect, it } from 'vitest';
import type { DayItem } from '../api/studyApi';
import { planDay } from './dayBlocks';

const [FROM, TO] = ['2026-03-01T07:00:00.000Z', '2026-03-02T07:00:00.000Z'];
const at = (time: string, day = '01') => `2026-03-${day}T${time}:00.000Z`;
const item = (startedAt: string | null, endedAt: string | null): DayItem => ({ side: 'stem', minutes: 30, startedAt, endedAt, savedAt: null });
const plan = (...items: DayItem[]) => planDay(items, FROM, TO, 20);
const places = (...items: DayItem[]) => plan(...items).blocks.map(({ start, end, lane, lanes }) => [start, end, lane, lanes]);

describe('planDay', () => {
  it('counts minutes from the start of the day, and shows the hours with blocks', () => {
    const day = plan(item(at('09:30'), at('10:00')), item(at('20:00'), at('21:10')));
    expect(day.blocks.map(({ start, end }) => [start, end])).toEqual([[150, 180], [780, 850]]);
    expect(day.hours).toEqual({ first: 2, last: 15 });
  });

  it('puts blocks at the same time beside each other', () => {
    expect(places(item(at('08:00'), at('09:00')), item(at('08:30'), at('10:00')), item(at('09:15'), at('09:45')))).toEqual([
      [60, 120, 0, 2],
      [90, 180, 1, 2],
      [135, 165, 0, 2],
    ]);
    expect(places(item(at('08:00'), at('09:00')), item(at('09:00'), at('10:00')))).toEqual([
      [60, 120, 0, 1],
      [120, 180, 0, 1],
    ]);
  });

  it('keeps room for a block that is too short to read', () => {
    expect(places(item(at('08:00'), at('08:01')), item(at('08:10'), at('08:40')))).toEqual([
      [60, 61, 0, 2],
      [70, 100, 1, 2],
    ]);
    expect(plan(item(at('07:55'), at('07:55'))).hours).toEqual({ first: 0, last: 2 });
  });

  it('cuts a block of two days at the ends of the day', () => {
    expect(places(item(at('06:00'), at('07:30')), item(at('06:30', '02'), at('08:00', '02')))).toEqual([
      [0, 30, 0, 1],
      [1410, 1440, 0, 1],
    ]);
  });

  it('gives the items without a start and an end apart', () => {
    const untimed = item(null, null);
    expect(plan(untimed)).toEqual({ blocks: [], hours: { first: 0, last: 0 }, others: [untimed] });
  });
});
