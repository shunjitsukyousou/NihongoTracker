import { describe, expect, it } from 'vitest';
import { answered, changed, conceptTopics, restoredRun, reviewGroups, sessionXp, skipped, startSession, undone, type Answer } from './reviewSession';
import { pauseWatch, resumeWatch, setWatch, startWatch, watchMs } from './stopwatch';
import type { StemExercise, UntriedExercise } from './types';

const exercise = (id: string, dueOn: string | null, resourceId: string | null = 'a') =>
  ({ _id: id, dueOn, lastResult: 'wrong', where: { resourceId }, resourceTitle: resourceId && `Book ${resourceId}` }) as StemExercise;
const answer = (of: StemExercise): Answer => ({ exercise: of, result: 'right', seconds: 5, attemptId: 'x', xp: 4, date: '' });
const ids = (list: { _id: string }[]) => list.map(({ _id }) => _id).join('');

it('groups the due exercises by resource', () => {
  const reviews = [
    exercise('1', '2026-12-20', 'b'), exercise('2', '2026-12-18', 'b'), exercise('3', '2026-12-23', 'b'),
    exercise('4', '2026-12-22', null), exercise('5', null, 'a'),
    { ...exercise('6', '2026-12-21', null), answer: 'A' }, { ...exercise('7', '2026-12-30', null), answer: 'A' },
  ];
  const newCards = [{ _id: '8', tries: 0, answer: 'A' } as UntriedExercise];
  const read = (cards: UntriedExercise[]) =>
    reviewGroups({ exercises: reviews, newCards: cards }, '2026-12-22').map((group) => [group.title, ids(group.exercises), group.late]);
  const books = [['Book b', '12', 4], ['Without a resource', '4', 0]];
  expect(read(newCards)).toEqual([...books, ['Formula cards', '68', 1]]);
  expect(read([])).toEqual([...books, ['Formula cards', '6', 1]]);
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

it('keeps an exercise without a try apart', () => {
  const untried = { _id: '2', tries: 0, note: '' } as UntriedExercise;
  const session = changed(startSession([exercise('1', null), untried]), '1', { note: 'New' });
  expect(session.queue.map(({ note }) => note)).toEqual(['New', '']);
  expect(changed(session, '2', { note: 'New' }).queue[1]).toBe(untried);
});

it('gives the topics of the mistakes with a concept', () => {
  const of = (topics: string[], cause: Answer['cause']) => ({ ...answer({ ...exercise('1', null), topics }), cause });
  expect(conceptTopics([of(['a', 'b'], 'concept'), of(['b'], 'concept'), of(['c'], 'misread'), of(['d'], null)])).toEqual(['a', 'b']);
});

it('adds the XP', () => {
  const one = answer(exercise('1', null));
  expect(sessionXp([one, { ...one, result: 'wrong', xp: 0 }])).toBe(4);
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
