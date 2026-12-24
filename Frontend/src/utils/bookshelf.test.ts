import { describe, expect, it } from 'vitest';
import { spineWidth, titleHours } from './bookshelf';

describe('the bookshelf', () => {
  it('measures a read title by its characters', () => {
    expect(titleHours({ type: 'vn', characters: 300_000, totalChars: 5, totalTime: 60 })).toBe(20);
    expect(titleHours({ type: 'book', totalChars: 150_000, totalTime: 60 })).toBe(10);
  });

  it('measures a watched title by its time', () => {
    // The characters of an anime are the ones of its subtitles.
    expect(titleHours({ type: 'anime', episodes: 10, episodeDuration: 30, characters: 900_000 })).toBe(5);
    expect(titleHours({ type: 'tv show', totalEpisodes: 5 })).toBe(2);
    expect(titleHours({ type: 'movie', runtime: 90, episodes: 1 })).toBe(1.5);
  });

  it('uses the time of the logs when the length is not known', () => {
    expect(titleHours({ type: 'manga', totalTime: 120 })).toBe(2);
    expect(titleHours({ type: 'movie', totalTime: 120 })).toBe(2);
    expect(titleHours({ type: 'game' })).toBe(0);
  });

  it('makes a longer title thicker, up to a limit', () => {
    const width = (characters?: number) => spineWidth({ type: 'vn', characters });
    expect([width(), width(100_000), width(500_000), width(9_000_000)]).toEqual([30, 45, 65, 96]);
  });
});
