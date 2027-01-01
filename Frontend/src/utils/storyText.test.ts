import { expect, it } from 'vitest';
import { momentText } from './storyText';

it('names the moments', () => {
  const day = '2024-01-01';
  const texts = [
    momentText({ kind: 'level', day, level: 20 }),
    momentText({ kind: 'total', total: 'hours', day, amount: 1000 }),
    momentText({ kind: 'total', total: 'streak', day, amount: 30 }),
    momentText({ kind: 'total', total: 'chars', day, amount: 1_000_000, language: 'ja' }),
    momentText({ kind: 'total', total: 'finished', day, amount: 10, media: null }),
    momentText({ kind: 'total', total: 'title', day, amount: 100, media: null }),
  ];
  expect(texts).toEqual([
    'Level 20',
    '1,000 hours of immersion',
    '30 days in a row',
    '1,000,000 characters read in Japanese',
    '10 titles finished',
    '100 hours in one title',
  ]);
});
