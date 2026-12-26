import { expect, test } from 'vitest';
import { readChanges } from './titleUpdate';

test('sorts the changes of a title', () => {
  const { pictures, values, hasOthers } = readChanges([
    { field: 'genres', old: [], new: ['Drama'] },
    { field: 'episodes', old: null, new: 1200 },
    { field: 'contentImage', old: 'a.jpg', new: 'b.jpg' },
    { field: 'airingEndDate', old: '2020-06-01T00:00:00Z', new: '2020-07-01' },
    { field: 'contentTitleNative', old: '猫', new: '猫物語' },
    { field: 'isAdult', old: false, new: true },
  ]);
  expect(pictures).toEqual([{ label: 'Cover', old: 'a.jpg', new: 'b.jpg' }]);
  expect(values).toEqual([
    { label: 'Original title', old: '猫', new: '猫物語' },
    { label: 'Episodes', old: 'None', new: '1,200' },
    { label: 'Last episode', old: '2020-06-01', new: '2020-07-01' },
    { label: 'Adult content', old: 'No', new: 'Yes' },
  ]);
  expect(hasOthers).toBe(true);
  expect(readChanges([])).toEqual({ pictures: [], values: [], hasOthers: false });
});
