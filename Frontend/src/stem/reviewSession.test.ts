import { describe, expect, it } from 'vitest';
import { answered, restoredRun, reviewGroups, sessionXp, skipped, startSession, undone, type Answer } from './reviewSession';
import { pauseWatch, resumeWatch, setWatch, startWatch, watchMs } from './stopwatch';
import type { StemExercise } from './types';

const exercise = (id: string, dueOn: string | null, resourceId: string | null = 'a') =>
  ({ _id: id, dueOn, where: { resourceId }, resourceTitle: resourceId && `Book ${resourceId}` }) as StemExercise;
const answer = (of: StemExercise): Answer => ({ exercise: of, result: 'right', seconds: 5, attemptId: 'x', xp: 4, date: '' });
const ids = (list: { _id: string }[]) => list.map(({ _id }) => _id).join('');

it('groups the due exercises by resource', () => {
  const groups = reviewGroups([
    exercise('1', '2026-12-20', 'b'), exercise('2', '2026-12-18', 'b'), exercise('3', '2026-12-23', 'b'),
    exercise('4', '2026-12-22', null), exercise('5', null, 'a'),
  ], '2026-12-22');
  expect(groups.map((group) => [group.title, ids(group.exercises), group.late])).toEqual([['Book b', '12', 4], ['Without a resource', '4', 0]]);
});

it('answers, skips, and takes answers back in reverse', () => {
  const [one, two, three] = ['1', '2', '3'].map((id) => exercise(id, '2026-12-22'));
  let session = skipped(startSession([one, two, three]));
  expect(ids(session.queue)).toBe('231');
  session = answered(answered(session, answer(two)), answer(three));
  expect(ids(session.queue)).toBe('1');
  session = undone(session);
  expect([ids(session.queue), session.answers.length]).toEqual(['31', 1]);
  session = undone(undone(session));
  expect([ids(session.queue), session.answers.length]).toEqual(['231', 0]);
  expect(skipped(startSession([])).queue).toEqual([]);
});

it('continues a saved session with the exercises that are still due', () => {
  const [one, two, three] = ['1', '2', '3'].map((id) => exercise(id, '2026-12-22'));
  const watch = startWatch(1000);
  const run = { session: answered(startSession([one, two, three]), answer(one)), watch };
  expect(restoredRun(run, [three, two], 9000)).toEqual(run);
  const other = restoredRun(run, [three], 9000)!;
  expect([ids(other.session.queue), other.session.answers.length, other.watch.since]).toEqual(['3', 1, 9000]);
  expect(restoredRun(run, [], 9000)).toBeNull();
});

it('adds the XP, and counts the right answers that wait for it', () => {
  const one = answer(exercise('1', null));
  expect(sessionXp([one, { ...one, xp: null }, { ...one, result: 'wrong', xp: null }])).toEqual({ xp: 4, waiting: 1 });
});

describe('a stopwatch', () => {
  it('counts only while it runs', () => {
    const paused = pauseWatch(startWatch(1000), 6000);
    expect(watchMs(paused, 90_000)).toBe(5000);
    expect(watchMs(resumeWatch(paused, 100_000), 101_000)).toBe(6000);
  });

  it('continues from a time that the user sets', () => {
    expect(watchMs(setWatch(startWatch(0), 60_000, 500_000), 503_000)).toBe(63_000);
    expect(watchMs(setWatch(pauseWatch(startWatch(0), 10), 60_000, 500_000), 503_000)).toBe(60_000);
  });
});
