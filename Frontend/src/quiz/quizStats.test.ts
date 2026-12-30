import { expect, it } from 'vitest';
import { quizBuckets, rightPercent, sumDays } from './quizStats';

const day = (name: string, answers: number, right: number) => ({ day: name, quizzes: 1, answers, right, firstTry: right, seconds: answers * 3 });

it('adds the days, and gives the part of the right answers', () => {
  const sums = sumDays([day('2026-12-01', 10, 5), day('2026-12-03', 20, 19)]);
  expect(sums).toEqual({ quizzes: 2, answers: 30, right: 24, firstTry: 24, seconds: 90 });
  expect(rightPercent(sums)).toBe(80);
  expect(rightPercent(sumDays([]))).toBeNull();
});

it('puts the days into the parts of the chart, also the empty ones', () => {
  const days = [day('2026-12-01', 10, 5), day('2026-12-03', 20, 19)];
  expect(quizBuckets(days, '2026-12-01', '2026-12-03').map(({ sums }) => sums.answers)).toEqual([10, 0, 20]);
  const months = quizBuckets(days, '2026-09-01', '2026-12-31');
  expect(months.map(({ sums }) => sums.quizzes)).toEqual([0, 0, 0, 2]);
});
