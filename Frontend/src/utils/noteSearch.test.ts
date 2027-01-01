import { describe, expect, it } from 'vitest';
import { countStates, filterPages, NO_CATEGORY } from './noteSearch';

const page = (name: string, category: string | null, names: string[] = [], text = '') => ({
  name, names, text, category: category ? { id: category, name: category, color: 'info' } : null,
});
const pages = [page('汐見 凪', 'character', ['なぎ']), page('灯台', 'place', [], 'The ＬＡＭＰ turns'), page('Old', null)];
const names = (...filter: [string | null, string]) => filterPages(pages, ...filter).map(({ name }) => name);

describe('countStates', () => {
  it('counts only a list of theories', () => {
    expect(countStates([{ state: 'open' }, { state: 'wrong' }, { state: 'open' }])).toEqual({ open: 2, confirmed: 0, wrong: 1 });
    expect(countStates([{ state: 'open' }, { state: null }])).toBeNull();
    expect(countStates([])).toBeNull();
  });
});

describe('filterPages', () => {
  it('filters by category, also for pages without one', () => {
    expect(names(null, '')).toEqual(['汐見 凪', '灯台', 'Old']);
    expect(names('place', ' ')).toEqual(['灯台']);
    expect(names(NO_CATEGORY, '')).toEqual(['Old']);
  });

  it('searches the names, the readings, and the text', () => {
    expect(names(null, 'ナギ')).toEqual(['汐見 凪']);
    expect(names(null, 'lamp')).toEqual(['灯台']);
    expect(names('character', 'lamp')).toEqual([]);
  });
});
