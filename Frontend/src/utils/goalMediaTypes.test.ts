import { expect, it } from 'vitest';
import { keptMediaType, mediaTypesForGoal } from './goalMediaTypes';

it('offers a goal in titles only the types that the owner can finish', () => {
  expect(mediaTypesForGoal('titles')).toEqual(['light-novel', 'anime', 'vn', 'manga', 'movie', 'tv show', 'game', 'book']);
  expect(mediaTypesForGoal('time')).toContain('audio');
  expect(keptMediaType('titles', 'vn')).toBe('vn');
  expect(keptMediaType('titles', 'audio')).toBeNull();
  expect(keptMediaType('time', undefined)).toBeNull();
});
