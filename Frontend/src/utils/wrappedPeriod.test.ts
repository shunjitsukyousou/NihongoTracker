import { describe, expect, it } from 'vitest';
import { periodBars, periodKey, periodText, periodTitle, startedMonths } from './wrappedPeriod';

const year = { year: 2026, month: null };
const month = { year: 2026, month: 2 };

describe('the period of a card', () => {
  it('has a name for a year and for a month', () => {
    expect([periodText(year), periodTitle(year), periodKey(year)]).toEqual(['2026', 'Wrapped 2026', '2026']);
    expect([periodText(month), periodTitle(month), periodKey(month)]).toEqual([
      'February 2026',
      'Recap February 2026',
      '2026-02',
    ]);
  });

  it('offers only the months that started', () => {
    const today = '2026-02-01';
    expect(startedMonths(2026, today).map((other) => other.label)).toEqual(['January', 'February']);
    expect(startedMonths(2025, today)).toHaveLength(12);
  });

  it('draws the months of a year and the days of a month', () => {
    const monthly = Array.from({ length: 12 }, () => ({ vn: 1 }));
    const daily = Array.from({ length: 28 }, (_, index) => ({ vn: index }));
    expect(periodBars(year, monthly, [])[11]).toEqual({ label: 'Dec', parts: { vn: 1 } });
    const days = periodBars(month, monthly, daily);
    expect(days).toHaveLength(28);
    expect(days.filter((day) => day.label).map((day) => day.label)).toEqual(['1', '5', '10', '15', '20', '25']);
    expect(days[27].parts).toEqual({ vn: 27 });
  });
});
