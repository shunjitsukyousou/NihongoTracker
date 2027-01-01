import { describe, expect, it } from 'vitest';
import type { DayItem, StudyDay } from '../api/studyApi';
import type { StemLog } from '../stem/types';
import { dayAmounts, exerciseAmounts, itemAmounts, logAmounts, readingAmounts } from './logAmounts';

describe('logAmounts', () => {
  it('names only what the log counts', () => {
    expect(logAmounts({ episodes: 1, pages: 0 })).toEqual(['1 episode']);
    expect(logAmounts({ pages: 12, chars: 6000 })).toEqual(['12 pages', '6,000 characters']);
  });
});

describe('the amounts of a STEM log', () => {
  const log = (fields: object) => ({ exercises: [], pages: null, pageCount: null, units: null, resource: null, ...fields }) as unknown as StemLog;

  it('counts the exercises and the right ones', () => {
    expect(exerciseAmounts(log({ exercises: [{ result: 'right' }, { result: 'wrong' }] }))).toEqual(['2 exercises', '1 right']);
    expect(exerciseAmounts(log({}))).toEqual([]);
  });

  it('counts the pages and the videos', () => {
    expect(readingAmounts(log({ pages: { from: 3, to: 7 } }))).toEqual(['5 pages']);
    expect(readingAmounts(log({ units: 2, resource: { kind: 'video' } }))).toEqual(['2 videos']);
  });
});

describe('the amounts of a day', () => {
  const day = {
    day: '2027-01-01',
    languages: { minutes: 90, episodes: 3, pages: 10, chars: 12000, xp: 0 },
    stem: { minutes: 30, reviewMinutes: 5, reviews: 1, reviewsRight: 1, exercises: 4, right: 3, pages: 5, videos: 0, lectures: 2 },
  } satisfies StudyDay;

  it('adds the sides of the choice', () => {
    expect(dayAmounts(day, 'languages')).toEqual(['3 episodes', '10 pages', '12,000 characters']);
    expect(dayAmounts(day, 'stem')).toEqual(['5 pages', '4 exercises', '3 right', '2 lectures']);
    expect(dayAmounts(day, 'both')).toEqual(['3 episodes', '15 pages', '12,000 characters', '4 exercises', '3 right', '2 lectures']);
    expect(dayAmounts(undefined, 'both')).toEqual([]);
  });

  it('adds the logs and the review sessions', () => {
    const stem = { exercises: [{ result: 'wrong' }], pages: { from: 1, to: 3 }, units: 1, resource: { kind: 'video' } };
    const items = [
      { side: 'languages', log: { episodes: 1 } },
      { side: 'languages', log: { episodes: 2, chars: 500 } },
      { side: 'stem', log: stem },
      { side: 'stem', reviews: 2, right: 2 },
    ] as unknown as DayItem[];
    expect(itemAmounts(items)).toEqual(['3 episodes', '3 pages', '500 characters', '3 exercises', '2 right', '1 video']);
  });
});
