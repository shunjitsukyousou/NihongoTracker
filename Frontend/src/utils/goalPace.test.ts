import { describe, expect, it } from 'vitest';
import { daysPerTitle, goalTimeframePace } from './goalPace';

const base = {
  totalTarget: 1_000_000,
  totalProgress: 0,
  remainingTarget: 1_000_000,
  remainingDays: 7,
  requiredPerTimeframe: 0,
  timeframeProgress: 0
};

describe('goalTimeframePace', () => {
  it('treats a goal reached before its due date as done for today', () => {
    // 1.0M reached with a week left: the backend sends requiredPerTimeframe 0.
    const pace = goalTimeframePace({
      ...base,
      totalProgress: 1_000_000,
      remainingTarget: 0,
      timeframeProgress: 14_100
    });

    expect(pace).toEqual({
      completed: true,
      requirement: 0,
      remaining: 0,
      percentage: 100
    });
  });

  it('never goes negative when progress is far above the target', () => {
    const pace = goalTimeframePace({
      ...base,
      totalProgress: 3_500_000,
      remainingTarget: 0,
      remainingDays: 0,
      timeframeProgress: 2_000_000
    });

    expect(pace.requirement).toBe(0);
    expect(pace.remaining).toBe(0);
    expect(pace.percentage).toBe(100);
  });

  it('marks a goal completed on its last day as done', () => {
    const pace = goalTimeframePace({
      ...base,
      totalProgress: 1_000_000,
      remainingTarget: 0,
      remainingDays: 0,
      timeframeProgress: 50_000
    });

    expect(pace.completed).toBe(true);
    expect(pace.remaining).toBe(0);
  });

  it('keeps the backend pace for goals not yet reached', () => {
    const pace = goalTimeframePace({
      ...base,
      totalProgress: 300_000,
      remainingTarget: 700_000,
      requiredPerTimeframe: 87_500,
      timeframeProgress: 43_750
    });

    expect(pace).toEqual({
      completed: false,
      requirement: 87_500,
      remaining: 43_750,
      percentage: 50
    });
  });

  it('falls back to remaining / days when the backend sends no pace', () => {
    const pace = goalTimeframePace({
      ...base,
      totalProgress: 300_000,
      remainingTarget: 700_000,
      timeframeProgress: 0
    });

    expect(pace.requirement).toBe(100_000);
    expect(pace.percentage).toBe(0);
  });
});

describe('daysPerTitle', () => {
  const year = { requiredPerTimeframe: 10 / 365, remainingTarget: 10, remainingDays: 364 };

  it('gives the days for each title that is left', () => {
    expect(daysPerTitle(year)).toBe(36);
    expect(daysPerTitle({ ...year, remainingTarget: 2, remainingDays: 2 })).toBe(1);
  });

  it('gives nothing when a period needs a full title, or the goal is over', () => {
    expect(daysPerTitle({ ...year, requiredPerTimeframe: 2 })).toBeNull();
    expect(daysPerTitle({ ...year, requiredPerTimeframe: 0 })).toBeNull();
  });
});
