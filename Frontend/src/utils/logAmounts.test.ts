import { describe, expect, it } from 'vitest';
import type { StemLog } from '../stem/types';
import { exerciseAmounts, logAmounts, readingAmounts } from './logAmounts';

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
