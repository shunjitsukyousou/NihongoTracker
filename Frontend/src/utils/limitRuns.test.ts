import { expect, it } from 'vitest';
import { limitRuns } from './limitRuns';

it('runs a few calls at a time, in order, and goes on after a failure', async () => {
  let running = 0;
  let most = 0;
  const started: number[] = [];
  const run = limitRuns(2, async (n: number) => {
    started.push(n);
    most = Math.max(most, (running += 1));
    await new Promise((done) => setTimeout(done, 1));
    running -= 1;
    if (n === 1) throw new Error('failed');
    return n;
  });
  const results = await Promise.allSettled([0, 1, 2, 3, 4].map((n) => run(n)));
  expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled', 'fulfilled']);
  expect(started).toEqual([0, 1, 2, 3, 4]);
  expect(most).toBe(2);
});
