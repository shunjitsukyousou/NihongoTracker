import { describe, expect, it } from 'vitest';
import type { TimetableDay } from '../api/studyApi';
import type { StemGoal } from '../stem/types';
import type { IImmersionForecast } from '../types';
import { daysText, itemName, keptSoFar, planOffers } from './timetable';

const item = (isKept: boolean) => ({ id: 'a', days: [1], minutes: 30, done: isKept ? 30 : 0, isKept });

describe('timetable', () => {
  it('names the days in the order of the week', () => {
    expect(daysText([0, 1, 5], 1)).toBe('Mon, Fri, Sun');
    expect(daysText([0, 1, 5], 0)).toBe('Sun, Mon, Fri');
    expect(daysText([0, 1, 2, 3, 4, 5, 6], 1)).toBe('Each day');
  });

  it('names what an item counts', () => {
    const plan = { id: 'a', days: [1], minutes: 30 };
    expect(itemName(plan)).toBe('All languages');
    expect(itemName({ ...plan, language: 'ja', type: 'anime' })).toBe('Anime in Japanese');
    expect(itemName({ ...plan, language: 'zh' })).toBe('Chinese');
    expect(itemName({ ...plan, type: 'vn', mediaId: 'v1', media: null })).toBe('Visual Novel');
    expect(itemName({ ...plan, stem: true })).toBe('STEM');
    expect(itemName({ ...plan, stem: true, topic: 't', name: 'Algebra' })).toBe('Algebra');
  });

  it('counts the open items of today and of later days not as missed', () => {
    const days: TimetableDay[] = [
      { day: '2026-03-02', items: [item(true), item(false)] },
      { day: '2026-03-03', items: [item(true), item(false)] },
      { day: '2026-03-04', items: [item(false)] },
    ];
    expect(keptSoFar(days, '2026-03-03')).toEqual({ kept: 2, planned: 3 });
  });

  it('offers the daily amounts of the plans with a time', () => {
    const forecast = (id: string, estimatedMinutes: number | null, remainingDays = 4) =>
      ({
        _id: id,
        mediaId: id,
        mediaType: 'vn',
        mediaTitle: id,
        targetDate: '2026-03-10T23:59:59.000Z',
        progress: { estimatedMinutes, remainingDays },
      }) as IImmersionForecast;
    const goal = (id: string, fields: object) =>
      ({ _id: id, metric: 'minutes', topic: null, resource: null, resourceTitle: null, dates: { perDay: 25, end: '2026-03-20' }, ...fields }) as StemGoal;
    const offers = planOffers(
      [forecast('v1', 90), forecast('v2', null), forecast('v3', 90)],
      [goal('g1', { topic: 't' }), goal('g2', { metric: 'exercises' }), goal('g3', { dates: null }), goal('g4', { resource: 'r', resourceTitle: 'Book' })],
      () => 'Algebra',
      [{ days: [1], minutes: 30, type: 'vn', mediaId: 'v3' }]
    );
    expect(offers.map(({ name, until, item }) => [name, until, item.minutes])).toEqual([
      ['v1', '2026-03-10', 23],
      ['Algebra', '2026-03-20', 25],
      ['Book', '2026-03-20', 25],
    ]);
  });
});
