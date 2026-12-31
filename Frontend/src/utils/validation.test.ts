import { expect, it } from 'vitest';
import type { ILog } from '../types';
import { validateLogData } from './validation';

const blank = { mediaName: '猫の話', watchedEpisodes: 0, hours: 0, minutes: 0, readChars: 0, readPages: 0 };
const touched = { type: true, mediaName: true, episodes: true, hours: true, minutes: true, chars: true, pages: true };
const errorsOf = (type: ILog['type'], values: Partial<typeof blank>, measuredMinutes?: number) =>
  Object.keys(validateLogData({ ...blank, type, ...values }, touched, measuredMinutes).errors);

it('takes a light novel, free reading, or manga with only pages', () => {
  for (const type of ['light-novel', 'reading', 'manga'] as const) {
    expect(errorsOf(type, { readPages: 20 })).toEqual([]);
    expect(errorsOf(type, {})).toEqual(['activity']);
  }
  expect(errorsOf('vn', { readPages: 20 })).toEqual(['activity']);
});

it('takes a game with only characters', () => {
  expect(errorsOf('game', { readChars: 5000 })).toEqual([]);
  expect(errorsOf('game', {})).toEqual(['activity']);
});

it('needs an amount for a TV show and a book', () => {
  expect(errorsOf('tv show', {})).toEqual(['episodes']);
  expect(errorsOf('tv show', { watchedEpisodes: 1 })).toEqual([]);
  expect(errorsOf('tv show', { minutes: 40 })).toEqual([]);
  expect(errorsOf('book', {})).toEqual(['activity']);
});

it('takes a time above one day only when a timer measured it', () => {
  expect(errorsOf('game', { hours: 26 })).toEqual(['time']);
  expect(errorsOf('game', { hours: 26 }, 26 * 60)).toEqual([]);
  expect(errorsOf('game', { hours: 27 }, 26 * 60)).toEqual(['time']);
});
