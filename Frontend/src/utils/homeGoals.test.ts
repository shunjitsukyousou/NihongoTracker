import { describe, expect, it } from 'vitest';
import type { StemGoal } from '../stem/types';
import type { IDailyGoalsResponse, ILongTermGoal } from '../types';
import { homeGoals } from './homeGoals';

const topicName = (id: string) => ({ math: 'Math' })[id];
const day = { date: '', time: 0, chars: 0, episodes: 0, pages: 0, completed: { time: false, chars: false, episodes: false, pages: false } };
const immersion = (goals: IDailyGoalsResponse['goals'], goalProgress: Record<string, number>): IDailyGoalsResponse => ({
  goals, goalProgress, todayProgress: day, weeklyProgress: day,
});
const stem = (goal: Partial<StemGoal>): StemGoal => ({
  _id: 's', metric: 'minutes', topic: null, resource: null, resourceTitle: null, dates: null, period: 'daily', target: 60, progress: 45, ...goal,
});

describe('homeGoals', () => {
  it('shows the goals of today for all sides', () => {
    const { period, goals } = homeGoals({
      topicName,
      study: [{ _id: 'b', period: 'daily', target: 180, languages: 70, stem: 45, progress: 115 }],
      immersion: immersion([{ _id: 'r', type: 'chars', mediaType: 'reading', target: 5000, isActive: true }], { r: 6000 }),
      stem: [stem({ topic: 'math' }), stem({ _id: 'w', period: 'weekly' })],
    });
    expect(period).toBe('daily');
    expect(goals.map(({ side, name, text }) => `${side}: ${name}, ${text}`)).toEqual([
      'both: All study, 1 h 55 min of 3 h',
      'languages: Reading, 6,000 of 5,000 characters',
      'stem: Math, 45 min of 1 h',
    ]);
    expect(goals[1].percent).toBe(100);
  });

  it('shows the goals of the week when today has none', () => {
    const { period, goals } = homeGoals({ topicName, stem: [stem({ period: 'weekly', metric: 'exercises', target: 20, progress: 5 })] });
    expect(period).toBe('weekly');
    expect(goals).toEqual([{ id: 's', side: 'stem', name: 'STEM', text: '5 of 20 exercises', percent: 25 }]);
  });

  it('keeps the goals of the chosen language and the ones for all languages', () => {
    const goals = [
      { _id: '1', type: 'time', target: 60, isActive: true, language: 'zh' },
      { _id: '2', type: 'time', target: 60, isActive: true, language: 'ja' },
      { _id: '3', type: 'time', target: 60, isActive: true },
      { _id: '4', type: 'time', target: 60, isActive: false },
    ] as IDailyGoalsResponse['goals'];
    expect(homeGoals({ topicName, language: 'zh', immersion: immersion(goals, {}) }).goals.map(({ id }) => id)).toEqual(['1', '3']);
  });

  it('shows what today needs for a goal with a date', () => {
    const dates = { start: '2026-12-01', end: '2026-12-31', hasStarted: true, daysLeft: 8, perDay: 30, today: 20, isOnTrack: true };
    const book = stem({ resource: 'x', resourceTitle: 'Spivak', target: 600, progress: 300, dates });
    expect(homeGoals({ topicName, stem: [book] }).goals[0]).toMatchObject({ name: 'Spivak', text: '20 min of 30 min' });
    expect(homeGoals({ topicName, stem: [{ ...book, dates: { ...dates, hasStarted: false } }] }).goals).toEqual([]);
    expect(homeGoals({ topicName, stem: [{ ...book, progress: 600 }] }).goals).toEqual([]);
  });

  it('shows titles only in a period that needs a full one', () => {
    const progress = {
      goalId: 't', totalProgress: 2, requiredPerTimeframe: 10 / 365, remainingDays: 364, remainingTarget: 10,
      isOnTrack: true, timeframeName: 'today', progressToday: 0, progressThisWeek: 1,
    };
    const goal: ILongTermGoal = {
      _id: 't', type: 'titles', mediaType: 'vn', totalTarget: 12, startDate: '2026-01-01', targetDate: '2026-12-31',
      displayTimeframe: 'daily', isActive: true, progress,
    };
    expect(homeGoals({ topicName, longTerm: [goal] }).goals).toEqual([]);
    const weekly: ILongTermGoal = { ...goal, displayTimeframe: 'weekly', progress: { ...progress, requiredPerTimeframe: 2 } };
    expect(homeGoals({ topicName, longTerm: [weekly] }).goals[0]).toMatchObject({ name: 'Visual Novel', text: '1 of 2 titles', percent: 50 });
    const all = immersion([{ _id: 'w', type: 'titles', cadence: 'weekly', target: 1, isActive: true }], { w: 0 });
    expect(homeGoals({ topicName, immersion: all }).goals[0]).toMatchObject({ name: 'Finished titles', text: '0 of 1 title' });
  });
});
