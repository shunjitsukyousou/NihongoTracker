import { describe, expect, it } from 'vitest';
import { calendarWeeks, monthLabels, studyStreak } from './studyCalendar';

describe('calendarWeeks', () => {
  it('ends with the week of today and leaves out the days after it', () => {
    const weeks = calendarWeeks('2026-12-31', 52);
    expect(weeks).toHaveLength(52);
    expect(weeks[0][0]).toBe('2026-01-04');
    expect(weeks[51]).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null]);
  });
});

describe('monthLabels', () => {
  it('names each month at its first week', () => {
    const labels = monthLabels(calendarWeeks('2026-12-31', 52));
    expect(labels).toHaveLength(12);
    expect(labels[0]).toEqual({ week: 0, name: 'Jan' });
    expect(labels[11]).toEqual({ week: 48, name: 'Dec' });
  });

  it('leaves out a month without place for its name', () => {
    const labels = monthLabels(calendarWeeks('2026-12-08', 52));
    expect(labels.map(({ name }) => name).slice(-1)).toEqual(['Nov']);
  });
});

describe('studyStreak', () => {
  const days = (...names: string[]) => names.map((day) => ({ day }));

  it('counts the days in a row', () => {
    expect(studyStreak(days('2026-12-20', '2026-12-21', '2026-12-22', '2026-12-30', '2026-12-31'), '2026-12-31')).toEqual({ current: 2, longest: 3 });
  });

  it('continues until the end of the next day', () => {
    expect(studyStreak(days('2026-12-29', '2026-12-30'), '2026-12-31').current).toBe(2);
    expect(studyStreak(days('2026-12-28', '2026-12-29'), '2026-12-31').current).toBe(0);
    expect(studyStreak([], '2026-12-31')).toEqual({ current: 0, longest: 0 });
  });
});
