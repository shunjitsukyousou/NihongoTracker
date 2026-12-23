import { describe, expect, it } from 'vitest';
import { emptyForm, logOfForm, readRows, setCount, withNewKeys, withResource, type FormData } from './logForm';
import { buildTopicTree } from './topicTree';
import type { LogChange, SectionStatus, StemExercise, StemResourceDetail, StemTopic } from './types';
import { applyNumbers, applyStatuses, isWaitingId, matchesFilter, waitingLog, withWaitingExercises } from './waitingLogs';

const topic = (id: string, name: string, parents: string[] = []) => ({ _id: id, name, parents, order: 1 }) as StemTopic;
const tree = buildTopicTree([topic('math', 'Math'), topic('sums', 'Sums', ['math'])]);
const resource = {
  _id: 'book', xpMultiplier: 1.5, title: 'Cálculo', kind: 'textbook', image: null, topics: [], lastSections: ['s1'],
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

describe('the numbers of waiting logs', () => {
  const counts = { tried: 3, right: 1, count: 5, lastNumber: 5 };
  const book = {
    _id: 'book', minutes: 30, logs: 2, lastLogAt: '2026-12-21T12:00:00Z', lastSections: ['s0'],
    exercises: { tried: 4, right: 2, count: null, lastNumber: null },
    sections: [
      { _id: 's1', minutes: 20, exerciseCount: null, exercises: counts },
      { _id: 's2', minutes: 0, exerciseCount: 40, exercises: { tried: 0, right: 0, count: 40, lastNumber: null } },
    ],
  } as unknown as StemResourceDetail;

  it('adds the time, the new exercises, and the last section', () => {
    const [first, second] = log.view.exercises;
    const view = { ...log.view, exercises: [{ ...first, result: 'right' as const }, { ...second, source: 'redo' as const }] };
    const after = applyNumbers(book, [{ after: view }]);
    expect(after).toMatchObject({ minutes: 90, logs: 3, lastLogAt: '2026-12-22T12:00:00.000Z', lastSections: ['s1'] });
    expect(after.exercises).toEqual({ tried: 5, right: 3, count: null, lastNumber: null });
    expect(after.sections[0]).toMatchObject({ minutes: 80, exercises: { tried: 4, right: 2, count: 6, lastNumber: 6 } });
    expect(after.sections[1]).toEqual(book.sections[1]);
  });

  it('keeps the last section of a newer log, and other resources', () => {
    const newer = { ...book, lastLogAt: '2026-12-23T00:00:00Z' };
    expect(applyNumbers(newer, [{ after: log.view }])).toMatchObject({ minutes: 90, lastLogAt: newer.lastLogAt, lastSections: ['s0'] });
    expect(applyNumbers(book, [{ after: { ...log.view, resourceId: 'other' } }])).toBe(book);
  });

  it('takes a deleted log away, and moves an edited one', () => {
    const own = { ...log.view, date: '2026-12-20T12:00:00Z', minutes: 20 };
    const after = applyNumbers({ ...book, logs: 3 }, [{ before: own }]);
    expect(after).toMatchObject({ minutes: 10, logs: 2, lastLogAt: book.lastLogAt, lastSections: ['s0'] });
    expect(after.sections[0]).toMatchObject({ minutes: 0, exercises: { tried: 1, lastNumber: 5 } });
    expect(applyNumbers(book, [{ before: own, after: { ...own, minutes: 5 } }])).toMatchObject({ minutes: 15, logs: 2 });
  });
});

describe('the XP of a waiting log', () => {
  const known = (fields: object) =>
    ({ _id: 'e', where: { sectionId: 's1', number: 1 }, topics: ['sums'], difficulty: 4, lastDate: '2026-12-01T00:00:00Z', nextXp: 9, ...fields }) as StemExercise;
  const xp = (exercises: StemExercise[], results: ('right' | 'wrong')[]) => {
    const own = { ...data, exercises };
    const filled = setCount(withResource(emptyForm('2026-12-22'), resource), { id: 'g', topic: 'sums', sectionId: 's1', from: '1' }, results.length);
    filled.rows = filled.rows.map((row, index) => ({ ...row, difficulty: 3, result: results[index] }));
    const rows = readRows(filled, own);
    return waitingLog('b', logOfForm(filled, rows, own, new Date('2026-12-22T12:00:00Z')), filled, rows, own).view;
  };

  it('counts first tries by the rating and the level, and later ones by the answer of the server', () => {
    expect(xp([], ['right', 'wrong']).exercises.map((row) => row.xp)).toEqual([9, 0]);
    expect(xp([known({})], ['right', 'right']).xp).toBe(18);
  });

  it('gives no sum when a row is not certain', () => {
    expect(xp([known({ nextXp: 0 })], ['right', 'right']).xp).toBe(0);
    expect(xp([known({ lastDate: '2026-12-23T00:00:00Z' })], ['right']).xp).toBe(0);
    expect(xp([known({ nextXp: 0 })], ['wrong', 'right']).xp).toBe(9);
  });
});
