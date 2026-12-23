import { describe, expect, it } from 'vitest';
import { percentChange, presetPeriods } from './comparePeriods';

describe('presetPeriods', () => {
  it('compares the same number of days', () => {
    expect(presetPeriods('monthVsLastMonth', '2026-03-31')).toEqual({
      aStart: '2026-03-01', aEnd: '2026-03-31', bStart: '2026-02-01', bEnd: '2026-02-28',
    });
    expect(presetPeriods('quarterVsLastQuarter', '2026-01-10')).toEqual({
      aStart: '2026-01-01', aEnd: '2026-01-10', bStart: '2025-10-01', bEnd: '2025-10-10',
    });
  });
});

describe('percentChange', () => {
  it('has no change without an older value', () => {
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(5, null)).toBeNull();
    expect(percentChange(null, 5)).toBeNull();
    expect(percentChange(0, 5)).toBe(-100);
    expect(percentChange(4, 3)).toBe(33.3);
  });
});
