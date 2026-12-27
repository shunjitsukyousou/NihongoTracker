import { expect, it } from 'vitest';
import { bestHour, rightByHour, speedByHour, type TimedLog } from './bestHours';

const logs = (count: number, chars: number, time: number, hours: TimedLog['hours']) =>
  Array.from({ length: count }, () => ({ chars, time, hours }));

it('splits a log between its hours, and leaves out the hours with few logs', () => {
  const speeds = speedByHour([
    ...logs(5, 6000, 30, [[21, 0.5], [22, 0.5]]),
    ...logs(5, 1000, 20, [[21, 1]]),
    ...logs(4, 9000, 60, [[9, 1]]),
    ...logs(9, 9000, 60, []),
    ...logs(5, 0, 60, [[7, 1]]),
  ]);
  // 9 PM has 15,000 characters of the first logs and 5,000 of the others, in 75 and 100 minutes.
  expect(speeds[21]).toBe(Math.round((20000 * 60) / 175));
  expect(speeds[22]).toBe(12000);
  expect([speeds[9], speeds[7]]).toEqual([null, null]);
  expect(bestHour(speeds)).toEqual({ hour: 22, value: 12000 });
});

it('needs an hour of reading', () => {
  expect(speedByHour(logs(5, 1000, 11, [[8, 1]]))[8]).toBeNull();
  expect(speedByHour(logs(5, 1000, 12, [[8, 1]]))[8]).toBe(5000);
});

it('has the right answers of the hours with enough tries', () => {
  expect(rightByHour([{ right: 9, all: 9 }, { right: 8, all: 12 }])).toEqual([null, 67]);
});

it('finds no best hour when only one has a value', () => {
  expect(bestHour([null, 5, null])).toBeNull();
  expect(bestHour([3, 5, 5])).toEqual({ hour: 1, value: 5 });
});
