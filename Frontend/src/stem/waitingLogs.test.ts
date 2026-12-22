import { describe, expect, it } from 'vitest';
import { emptyForm, logOfForm, readRows, setCount, withNewKeys, withResource, type FormData } from './logForm';
import { buildTopicTree } from './topicTree';
import type { LogChange, SectionStatus, StemExercise, StemResourceDetail, StemTopic } from './types';
import { applyStatuses, isWaitingId, matchesFilter, waitingLog, withWaitingExercises } from './waitingLogs';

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

describe('the sections of waiting logs', () => {
  const section = (id: string, parent: string | null, status: SectionStatus) => ({ _id: id, parent, status });
  const book = (...statuses: SectionStatus[]) =>
    ({ _id: 'book', sections: ['chapter', 'one', 'two', 'alone'].map((id, index) =>
      section(id, ['one', 'two'].includes(id) ? 'chapter' : null, statuses[index] ?? 'not-started')) }) as unknown as StemResourceDetail;
  const of = (resource: StemResourceDetail, ...logs: LogChange[]) =>
    applyStatuses(resource, logs.map((log) => ({ resourceId: 'book', ...log }))).sections.map(({ status }) => status);

  it('starts and finishes sections, and the chapter follows', () => {
    const [first, second] = [{ sections: ['one'], doneSections: ['one'] }, { sections: ['two'], doneSections: ['two'] }];
    expect(of(book(), { sections: ['one', 'alone'] })).toEqual(['in-progress', 'in-progress', 'not-started', 'in-progress']);
    expect(of(book(), first)).toEqual(['in-progress', 'done', 'not-started', 'not-started']);
    expect(of(book(), first, second)).toEqual(['done', 'done', 'done', 'not-started']);
    expect(of(book('done', 'done', 'done'), { sections: ['two'], doneSections: [] })).toEqual(['in-progress', 'done', 'in-progress', 'not-started']);
  });

  it('keeps a done section, a chapter that the user set, and other resources', () => {
    expect(of(book('done', 'done'), { sections: ['one'] })).toEqual(['done', 'done', 'not-started', 'not-started']);
    expect(of(book('done'), { sections: ['alone'] })).toEqual(['done', 'not-started', 'not-started', 'in-progress']);
    const same = book();
    expect(applyStatuses(same, [{ resourceId: 'other', sections: ['one'] }])).toBe(same);
  });
});
