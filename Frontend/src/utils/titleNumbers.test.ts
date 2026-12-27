import { describe, expect, it } from 'vitest';
import { numberRows, passChangeText, passNumbers, titleNumbers } from './titleNumbers';

const rule = { timezone: 'UTC', dayStartHour: 0, weekStartsOn: 1 as const };
const log = (day: number, time: number | undefined, chars: number | undefined, pass?: number) => ({
  type: 'vn' as const, date: `2026-03-0${day}T12:00:00Z`, time, chars, pass,
});

describe('titleNumbers', () => {
  it('adds each pass apart, and leaves a log without characters out of the speed', () => {
    const [first, second] = passNumbers([log(5, 30, 6000, 2), log(1, 60, 6000), log(3, 60, 6000), log(3, 45, undefined)], rule);
    expect(first).toEqual({
      pass: 1, minutes: 165, chars: 12000, episodes: 0, pages: 0, speed: 6000, days: 2, firstDay: '2026-03-01', lastDay: '2026-03-03',
    });
    expect(second).toMatchObject({ pass: 2, speed: 12000, days: 1 });
  });

  it('counts the time of a log without a date, but not its day', () => {
    expect(titleNumbers([{ ...log(1, 60, 6000), unknownDate: true }], rule)).toMatchObject({ minutes: 60, days: 0, firstDay: null });
  });
});

describe('passChangeText', () => {
  it('compares the last pass with the first one', () => {
    const passes = [{ pass: 1, speed: 6000 }, { pass: 2, speed: null }, { pass: 3, speed: 9000 }];
    expect(passChangeText('vn', passes)).toBe('Reread 2 was 50% faster than the first read');
    expect(passChangeText('vn', passes.slice(1))).toBeNull();
    expect(passChangeText('game', [passes[0], { pass: 2, speed: 6010 }])).toBe('Replay 1 was as fast as the first play');
  });
});

describe('numberRows', () => {
  it('leaves out what no column has', () => {
    const rows = numberRows(passNumbers([log(1, 60, 6000), log(4, 30, undefined), log(2, 60, undefined, 2)], rule));
    expect(rows).toEqual([
      { label: 'Time', values: ['1.5 h', '1 h'] },
      { label: 'Characters per hour', values: ['6,000', '-'] },
      { label: 'Characters', values: ['6,000', '-'] },
      { label: 'Days with a log', values: ['2', '1'] },
      { label: 'Days from first to last', values: ['4', '1'] },
      { label: 'First day', values: ['Mar 1, 2026', 'Mar 2, 2026'] },
      { label: 'Last day', values: ['Mar 4, 2026', 'Mar 2, 2026'] },
    ]);
  });
});
