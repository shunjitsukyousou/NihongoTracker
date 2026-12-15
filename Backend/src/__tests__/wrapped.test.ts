import { describe, expect, it } from 'vitest';
import {
  longestDayStreak,
  percentileOf,
  startOfYearInZone,
} from '../services/wrapped.service.js';

describe('startOfYearInZone', () => {
  it('returns local midnight on January 1', () => {
    expect(startOfYearInZone(2026, 'UTC').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z'
    );
    expect(startOfYearInZone(2026, 'America/Bogota').toISOString()).toBe(
      '2026-01-01T05:00:00.000Z'
    );
    expect(startOfYearInZone(2026, 'Asia/Tokyo').toISOString()).toBe(
      '2025-12-31T15:00:00.000Z'
    );
  });
});

describe('longestDayStreak', () => {
  it('counts the longest run of consecutive days', () => {
    expect(
      longestDayStreak([
        '2026-01-01',
        '2026-01-02',
        '2026-01-04',
        '2026-01-05',
        '2026-01-06',
      ])
    ).toBe(3);
  });

  it('handles month ends, duplicates, and empty input', () => {
    expect(longestDayStreak(['2026-02-28', '2026-03-01', '2026-03-01'])).toBe(
      2
    );
    expect(longestDayStreak([])).toBe(0);
  });
});

describe('percentileOf', () => {
  it('returns the share of values below the value', () => {
    expect(percentileOf([10, 20, 30, 40], 30)).toBe(50);
    expect(percentileOf([10, 20, 30, 40], 50)).toBe(100);
  });

  it('returns null without data or XP', () => {
    expect(percentileOf([], 10)).toBeNull();
    expect(percentileOf([10], 0)).toBeNull();
  });
});
