import { describe, expect, it } from 'vitest';
import { findTyped, nextPlace } from './menuKeys';

describe('nextPlace', () => {
  it('moves one item and goes around at the ends', () => {
    expect(nextPlace('ArrowDown', 0, 3)).toBe(1);
    expect(nextPlace('ArrowDown', 2, 3)).toBe(0);
    expect(nextPlace('ArrowUp', 1, 3)).toBe(0);
    expect(nextPlace('ArrowUp', 0, 3)).toBe(2);
  });

  it('starts at an end when no item has the focus', () => {
    expect(nextPlace('ArrowDown', -1, 3)).toBe(0);
    expect(nextPlace('ArrowUp', -1, 3)).toBe(2);
  });

  it('goes to the ends with Home and End', () => {
    expect(nextPlace('Home', 1, 3)).toBe(0);
    expect(nextPlace('End', 1, 3)).toBe(2);
  });

  it('ignores other keys and an empty menu', () => {
    expect(nextPlace('a', 1, 3)).toBeNull();
    expect(nextPlace('ArrowDown', -1, 0)).toBeNull();
  });
});

describe('findTyped', () => {
  const labels = ['All', 'Anime', 'Manga', 'Movie', '日本語'];

  it('finds the start of a label', () => {
    expect(findTyped(labels, 'mo', 0)).toBe(3);
    expect(findTyped(labels, '日', 0)).toBe(4);
    expect(findTyped(labels, 'x', 0)).toBe(-1);
  });

  it('goes to the next label with the same letter', () => {
    expect(findTyped(labels, 'm', 0)).toBe(2);
    expect(findTyped(labels, 'mm', 2)).toBe(3);
    expect(findTyped(labels, 'a', 1)).toBe(0);
  });

  it('stays on an item that still matches', () => {
    expect(findTyped(labels, 'an', 1)).toBe(1);
  });
});
