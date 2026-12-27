import { expect, it } from 'vitest';
import { yearNote } from './yearRows';

it('marks the first year and this one', () => {
  expect([2024, 2025, 2026].map((year) => yearNote(year, '2024-03-04', '2026-12-27'))).toEqual(['since Mar 4', '', 'so far']);
  expect(yearNote(2026, '2026-03-04', '2026-12-27')).toBe('since Mar 4');
  expect(yearNote(2024, '2024-01-01', '2026-12-27')).toBe('');
  expect(yearNote(2026, null, '2026-12-27')).toBe('so far');
});
