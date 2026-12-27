import { describe, expect, it } from 'vitest';
import type { IMediaDocument } from '../types';
import { planText, planTonight, readFreeMinutes } from './tonight';

const speeds = { charsPerHour: 10000 };
const title = (type: IMediaDocument['type'], values: Partial<IMediaDocument> = {}): IMediaDocument => ({
  contentId: '1',
  title: { contentTitleNative: '題' },
  type,
  isAdult: false,
  ...values,
});

describe('planTonight', () => {
  it('offers the episodes that fit', () => {
    const anime = title('anime', { episodes: 12, episodeDuration: 24, totalEpisodes: 3 });
    expect(planTonight(anime, 60, speeds)).toEqual({ minutes: 48, isRest: false, episodes: 2 });
    expect(planTonight({ ...anime, totalEpisodes: 11 }, 60, speeds)).toEqual({ minutes: 24, isRest: true, episodes: 1 });
    expect(planTonight(anime, 20, speeds)).toBe(null);
    expect(planTonight({ ...anime, totalEpisodes: 12 }, 60, speeds)).toBe(null);
  });

  it('offers a part of a long book, with the speed of the owner in it', () => {
    const book = title('book', { characters: 100000, totalChars: 5000 });
    expect(planTonight(book, 60, speeds)).toEqual({ minutes: 60, isRest: false, chars: 10000 });
    expect(planTonight({ ...book, charsPerHour: 6000 }, 60, speeds)?.chars).toBe(6000);
    expect(planTonight({ ...book, totalChars: 95000 }, 60, speeds)).toEqual({ minutes: 30, isRest: true, chars: 5000 });
  });

  it('uses the length of Jiten when the title has none', () => {
    const plan = planTonight(title('vn'), 60, { ...speeds, characterCounts: { 'vn:1': 5000 } });
    expect(plan?.isRest).toBe(true);
  });

  it('never offers half a movie', () => {
    expect(planTonight(title('movie', { runtime: 100 }), 90, speeds)).toBe(null);
    expect(planTonight(title('movie', { runtime: 100 }), 120, speeds)).toEqual({ minutes: 100, isRest: true });
  });

  it('leaves out a title without a known length', () => {
    for (const type of ['vn', 'anime', 'movie', 'video'] as const) expect(planTonight(title(type), 600, speeds)).toBe(null);
  });
});

it('says what fits', () => {
  expect(planText({ minutes: 48, isRest: false, episodes: 2 })).toBe('A part of it: 2 episodes, about 48 min');
  expect(planText({ minutes: 90, isRest: true, chars: 12345 })).toBe('Fits to the end: 12,300 characters, about 1 h 30 min');
  expect(planText({ minutes: 100, isRest: true })).toBe('Fits to the end: about 1 h 40 min');
});

it('reads the free time', () => {
  expect(readFreeMinutes('45')).toBe(45);
  for (const text of ['', '0', '-5', '1.5', 'abc', '2000']) expect(readFreeMinutes(text)).toBe(null);
});
