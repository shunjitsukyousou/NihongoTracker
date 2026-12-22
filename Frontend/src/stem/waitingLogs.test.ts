import { describe, expect, it } from 'vitest';
import { emptyForm, logOfForm, readRows, setCount, withNewKeys, withResource, type FormData } from './logForm';
import { buildTopicTree } from './topicTree';
import type { StemExercise, StemResourceDetail, StemTopic } from './types';
import { isWaitingId, matchesFilter, waitingLog, withWaitingExercises } from './waitingLogs';

const topic = (id: string, name: string, parents: string[] = []) => ({ _id: id, name, parents, order: 1 }) as StemTopic;
const tree = buildTopicTree([topic('math', 'Math'), topic('sums', 'Sums', ['math'])]);
const resource = {
  _id: 'book', title: 'Cálculo', kind: 'textbook', image: null, topics: [], lastSections: ['s1'],
  sections: [{ _id: 's1', parent: null, topics: ['sums'], name: 'Limits', status: 'in-progress' }],
} as unknown as StemResourceDetail;
const data: FormData = { resource, exercises: [{ where: { sectionId: 's1', number: 4 } } as StemExercise], tree, log: null };
const form = setCount(
  { ...withResource(emptyForm('2026-12-22'), resource), hours: '1', note: 'Hard' },
  { id: 'g', topic: 'sums', sectionId: 's1', from: '' }, 2,
);
form.rows = form.rows.map((row) => ({ ...row, difficulty: 3, timeMinutes: '2' }));
const views = readRows(form, data);
const log = waitingLog('a', logOfForm(form, views, data, new Date('2026-12-22T12:00:00Z')), form, views, data);

describe('a log that waits on the phone', () => {
  it('looks like a log of the server', () => {
    expect(isWaitingId(log.view._id)).toBe(true);
    expect(log.view).toMatchObject({ minutes: 60, sectionNames: ['Limits'], allTopics: ['sums', 'math'], resource: { title: 'Cálculo' } });
    expect(log.view.exercises.map((row) => [row.where.number, row.seconds, row.sectionName])).toEqual([[5, 120, 'Limits'], [6, 120, 'Limits']]);
  });

  it('follows the filters of the lists', () => {
    expect(matchesFilter(log, { resource: 'book', topic: 'math', from: '2026-12-22T00:00:00Z', to: '2026-12-23T00:00:00Z' })).toBe(true);
    expect(matchesFilter(log, { search: 'hard calculo SUMS' })).toBe(true);
    for (const filter of [{ resource: 'other' }, { section: 's2' }, { topic: 'x' }, { from: '2026-12-23T00:00:00Z' }, { to: '2026-12-22T12:00:00Z' }, { search: 'hard xyz' }])
      expect(matchesFilter(log, filter), JSON.stringify(filter)).toBe(false);
  });

  it('moves the next number, and a repeated exercise sends all its values', () => {
    const next = { ...data, exercises: withWaitingExercises(data.exercises, [log]) };
    const group = { id: 'g', topic: 'sums', sectionId: 's1', from: '' };
    const blank = withResource(emptyForm('2026-12-22'), resource);
    expect(readRows(setCount(blank, group, 1), next)[0].label).toBe('7');
    // The first log can still be discarded, so the second one must work without it.
    const again = setCount(blank, { ...group, from: '5' }, 1);
    expect(logOfForm(again, readRows(again, next), next).exercises).toMatchObject([{ topics: ['sums'], difficulty: 3 }]);
  });

  it('opens in the form with keys that no other row has', () => {
    const opened = withNewKeys(form);
    const keys = [...opened.rows, ...setCount(opened, opened.groups[0], 4).rows.slice(2)].map((row) => row.key);
    expect(new Set(keys).size).toBe(4);
    expect(opened.rows[0]).toMatchObject({ difficulty: 3, timeMinutes: '2' });
  });
});
