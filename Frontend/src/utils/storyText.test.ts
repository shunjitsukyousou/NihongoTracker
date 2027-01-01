import { expect, it } from 'vitest';
import type { TitleCard } from '../types';
import { momentText, totalParts } from './storyText';

const day = '2024-01-01';

it('names the totals', () => {
  expect(totalParts({ kind: 'total', total: 'hours', day, amount: 1000 })).toEqual({ amount: '1,000', unit: 'hours of immersion' });
  expect(totalParts({ kind: 'total', total: 'streak', day, amount: 30 })).toEqual({ amount: '30', unit: 'days in a row' });
  expect(totalParts({ kind: 'total', total: 'chars', day, amount: 5_000_000, language: 'ja' })).toEqual({
    amount: '5M',
    unit: 'characters read in Japanese',
  });
});

it('names the moments with a title', () => {
  expect(momentText({ kind: 'total', total: 'finished', day, amount: 10, media: null })).toBe('10 titles finished');
  expect(momentText({ kind: 'total', total: 'title', day, amount: 100, media: null })).toBe('100 hours in one title');
  const log = { kind: 'firstLog', day, type: 'vn', description: null, media: null } as const;
  expect([null, 2024].map((year) => momentText({ ...log, year }))).toEqual(['First log', 'First log of 2024']);
  const finish = { kind: 'firstFinished', day, type: 'anime', media: { mediaId: '7', type: 'anime' } as TitleCard } as const;
  expect([null, 2024].map((year) => momentText({ ...finish, year }))).toEqual(['First Anime finished', 'First Anime finished in 2024']);
});
