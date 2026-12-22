import { describe, expect, it } from 'vitest';
import { mixLogs } from './mixLogs';

const source = (days: number[], hasMore = false) => ({ items: days, dateOf: (day: number) => new Date(2026, 0, day), hasMore });
const days = (mixed: ReturnType<typeof mixLogs<number, number>>) => mixed.items.map(({ side, item }) => `${side} ${item}`);

describe('mixLogs', () => {
  it('sorts both lists by date', () => {
    const mixed = mixLogs(source([9, 3]), source([5, 1]));
    expect(days(mixed)).toEqual(['first 9', 'second 5', 'first 3', 'second 1']);
    expect([mixed.loadFirst, mixed.loadSecond]).toEqual([false, false]);
  });

  it('stops where a list can have more, and loads that one', () => {
    const mixed = mixLogs(source([9, 6], true), source([8, 2], true));
    expect(days(mixed)).toEqual(['first 9', 'second 8', 'first 6']);
    expect([mixed.loadFirst, mixed.loadSecond]).toEqual([true, false]);
  });

  it('continues past the end of a list that is complete', () => {
    expect(days(mixLogs(source([9]), source([8, 7], true)))).toEqual(['first 9', 'second 8', 'second 7']);
    expect(days(mixLogs(source([]), source([8])))).toEqual(['second 8']);
  });
});
