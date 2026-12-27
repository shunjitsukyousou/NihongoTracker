import { expect, test } from 'vitest';
import { filterTexts, readDraft, toDraft } from './listFilter';

const EMPTY = { search: '', types: [], statuses: [], languages: [], genres: [], minHours: null, maxHours: null };

test('reads the hours of the form', () => {
  expect(readDraft(toDraft())).toEqual({ filter: EMPTY });
  expect(readDraft({ ...toDraft(), search: ' 猫 ', minHours: '2,5', maxHours: '10' })).toEqual({
    filter: { ...EMPTY, search: '猫', minHours: 2.5, maxHours: 10 },
  });
  expect(readDraft({ ...toDraft(), maxHours: 'ten' })).toHaveProperty('error');
  expect(readDraft({ ...toDraft(), minHours: '10', maxHours: '2' })).toHaveProperty('error');
});

test('gives a saved filter back to the form', () => {
  const filter = { ...EMPTY, genres: ['Drama'], maxHours: 10 };
  expect(readDraft(toDraft(filter))).toEqual({ filter });
});

test('says what a filter asks for', () => {
  expect(filterTexts({ ...EMPTY, types: ['vn', 'game'], statuses: ['unset'], languages: ['zh'], maxHours: 10 })).toEqual([
    'Visual Novel or Video Game', 'No status', 'Chinese', 'Up to 10 h',
  ]);
  expect(filterTexts({ ...EMPTY, search: '猫', minHours: 0, maxHours: 2 })).toEqual(['"猫"', '0 to 2 h']);
  expect(filterTexts({ ...EMPTY, minHours: 50 })).toEqual(['From 50 h']);
  expect(filterTexts(EMPTY)).toEqual([]);
});
