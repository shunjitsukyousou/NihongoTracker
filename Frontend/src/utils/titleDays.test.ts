import { describe, expect, it } from 'vitest';
import { calendarMonths, titleDays } from './titleDays';

const rule = { timezone: 'America/Sao_Paulo', dayStartHour: 4, weekStartsOn: 1 as const };

describe('titleDays', () => {
  it('adds the logs of each day after the hour when a day starts', () => {
    const { days, undated } = titleDays(
      [
        // 02:00 on March 3 in Sao Paulo, which still counts for March 2.
        { type: 'vn', date: '2026-03-03T05:00:00Z', time: 30, chars: 4000, pass: 2 },
        { type: 'vn', date: '2026-03-02T15:00:00Z', time: 60, chars: 9000 },
        { type: 'vn', date: '2026-02-01T15:00:00Z', time: 45 },
        { type: 'vn', date: '2026-02-05T15:00:00Z', time: 10, unknownDate: true },
      ],
      rule,
    );
    expect(undated).toBe(1);
    expect(days.map(({ day }) => day)).toEqual(['2026-02-01', '2026-03-02']);
    expect(days[1]).toMatchObject({ minutes: 90, chars: 13000, passes: [1, 2] });
  });

  it('counts the usual time of an episode', () => {
    expect(titleDays([{ type: 'anime', date: '2026-03-02T15:00:00Z', episodes: 2 }], rule).days[0]).toMatchObject({
      minutes: 48,
      episodes: 2,
    });
  });
});

describe('calendarMonths', () => {
  it('has only the months with a day, from the first day of the week', () => {
    // March 1 of 2026 is a Sunday.
    const months = calendarMonths(['2025-12-31', '2026-03-02', '2026-03-09'], 1);
    expect(months.map(({ month }) => month)).toEqual(['2025-12', '2026-03']);
    expect(months[1]).toMatchObject({ blanks: 6 });
    expect(months[1].days).toHaveLength(31);
    expect(calendarMonths(['2026-03-02'], 0)[0].blanks).toBe(0);
  });
});
