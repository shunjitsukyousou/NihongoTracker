import { describe, expect, it } from 'vitest';
import {
  addLine, changeGroup, changedParts, changeRow, checkForm, emptyForm, formOfLog, hasErrors, logOfForm, readRows, removeRow, setCount,
  photosToAdd, withResource, withSections, type FormData, type FormGroup, type LogForm,
} from './logForm';
import { buildTopicTree } from './topicTree';
import type { StemExercise, StemLog, StemLogRow, StemResourceDetail, StemTopic } from './types';

const topic = (id: string, parents: string[] = []) => ({ _id: id, name: id, parents, order: 1 }) as StemTopic;
const tree = buildTopicTree([
  topic('math'), topic('physics'), topic('sums', ['math']), topic('sets', ['math']), topic('motion', ['physics']),
]);
const resource = {
  _id: 'book', topics: ['sets'], lastSections: ['s1', 'gone'],
  sections: [
    { _id: 's1', parent: null, topics: ['sums'], name: 'One' },
    { _id: 's2', parent: null, topics: [], name: 'Two' },
  ],
} as unknown as StemResourceDetail;
const exercise = (sectionId: string | null, number: number, more: Partial<StemExercise> = {}) => ({
  _id: `${sectionId}/${number}`, where: { resourceId: 'book', sectionId, number, text: null }, topics: ['sums'],
  difficulty: 3, shares: null, unsure: false, note: '', lastResult: 'wrong', lastDate: '2026-12-01T12:00:00Z', ...more,
}) as StemExercise;
const data: FormData = { resource, exercises: [exercise('s1', 31), exercise('s1', 14)], tree, log: null };
const group: FormGroup = { id: 'g', topic: 'sums', sectionId: 's1', from: '' };
const start = (): LogForm => ({ ...withResource(emptyForm('2026-12-21'), resource), sections: ['s1'] });
const labels = (form: LogForm, from = data) => readRows(form, from).map((view) => view.label);

describe('numbers', () => {
  it('starts after the highest number of the section', () => {
    expect(labels(setCount(start(), group, 3))).toEqual(['32', '33', '34']);
    expect(labels(setCount(start(), { ...group, sectionId: 's2' }, 2))).toEqual(['1', '2']);
  });

  it('continues in the next group of the same section', () => {
    const form = setCount(setCount(start(), group, 2), { ...group, id: 'h', topic: 'sets' }, 2);
    expect(labels(form)).toEqual(['32', '33', '34', '35']);
  });

  it('keeps the other numbers when a row goes, and adds after the last one', () => {
    let form = setCount(start(), group, 3);
    form = removeRow(form, form.rows[1].key);
    expect(labels(form)).toEqual(['32', '34']);
    expect(labels(setCount(form, group, 3))).toEqual(['32', '34', '35']);
    expect(labels(setCount(form, group, 1))).toEqual(['32']);
  });

  it('numbers a group again from a first number', () => {
    let form = setCount(start(), group, 3);
    form = removeRow(changeRow(form, form.rows[2].key, { number: '50' }), form.rows[0].key);
    expect(labels(changeGroup(form, form.groups[0], { from: '7' }))).toEqual(['7', '8']);
  });
});

describe('sections and resources', () => {
  it('puts exercises without a section in the section of their topic', () => {
    const form = withSections(setCount({ ...start(), sections: [] }, { ...group, sectionId: null }, 1), ['s2', 's1'], resource);
    expect(form.groups[0].sectionId).toBe('s1');
    expect(labels(form)).toEqual(['32']);
  });

  it('leaves out a deleted section of the last log', () => {
    const form = { ...withResource(emptyForm('2026-12-21'), resource), hours: '1' };
    expect(logOfForm(form, [], data).sections).toEqual(['s1']);
  });
});

describe('sections that are done', () => {
  const done = { ...resource, sections: resource.sections.map((section) => ({ ...section, status: section._id === 's1' ? 'done' : 'in-progress' })) } as StemResourceDetail;
  const send = (form: LogForm) => logOfForm(form, [], { ...data, resource: done }).doneSections;

  it('sends them only after a change', () => {
    const form = { ...start(), sections: ['s1', 's2'] };
    expect(send(form)).toBeUndefined();
    expect(send({ ...form, done: { s2: true } })).toEqual(['s1', 's2']);
    expect(send({ ...form, done: { s1: false } })).toEqual([]);
    expect(send({ ...form, sections: ['s1'], done: { s2: true } })).toBeUndefined();
  });
});

describe('an exercise that has a try', () => {
  const form = changeGroup(setCount(start(), group, 1), group, { from: '14' });
  const [view] = readRows(form, data);

  it('shows the saved values and sends only the result', () => {
    expect(view.before?.lastResult).toBe('wrong');
    expect(view.difficulty).toBe(3);
    expect(hasErrors(checkForm(form, [view], data))).toBe(false);
    expect(logOfForm(form, [view], data).exercises).toEqual([{ where: { sectionId: 's1', number: 14 }, result: 'right' }]);
  });

  it('gives a change the row of now', () => {
    const photo = (key: string) => ({ key, kind: 'work' as const, file: new Blob(), preview: '' });
    const add = (current: LogForm, key: string) =>
      changeRow(current, form.rows[0].key, (row) => ({ photos: [...row.photos, photo(key)] }));
    expect(add(add(form, 'a'), 'b').rows[0].photos.map(({ key }) => key)).toEqual(['a', 'b']);
  });

  it('sends a field that the user changes', () => {
    const changed = changeRow(form, form.rows[0].key, { difficulty: 5, unsure: true });
    expect(logOfForm(changed, readRows(changed, data), data).exercises![0]).toMatchObject({ difficulty: 5, unsure: true });
  });
});

describe('a line of exercises', () => {
  const add = (form: LogForm, numbers: number[], wrong: number[] = [], from = data) =>
    addLine(form, { numbers, wrong }, 's1', from) as LogForm;
  const results = (form: LogForm, from = data) => readRows(form, from).map((view) => [view.number, view.row.result]);

  it('adds rows, and gives an old row only its result', () => {
    const form = add(add(start(), [1, 2, 3], [2]), [3, 4], [3]);
    expect(results(form)).toEqual([[1, 'right'], [2, 'wrong'], [3, 'wrong'], [4, 'right']]);
    expect(form.groups).toHaveLength(1);
    expect(labels(setCount(form, form.groups[0], 5))).toEqual(['1', '2', '3', '4', '5']);
  });

  it('keeps the numbers that the other rows show', () => {
    const before = setCount(setCount(start(), group, 2), { ...group, id: 'h', topic: 'sets' }, 1);
    expect(labels(before)).toEqual(['32', '33', '34']);
    expect(labels(add(before, [40, 41])).sort()).toEqual(['32', '33', '34', '40', '41']);
  });

  it('gives an exercise the skills of its section by their ranges, and keeps the ones of an old exercise', () => {
    const [section, ...others] = resource.sections;
    const ranges = { sums: { from: 1, to: 2 } };
    const ranged = { ...data, resource: { ...resource, sections: [{ ...section, topics: ['sums', 'sets'], ranges }, ...others] } };
    const form = add(start(), [2, 3, 14], [], ranged);
    expect(readRows(form, ranged).map((view) => view.topics)).toEqual([['sums', 'sets'], ['sets'], ['sums']]);
    expect(logOfForm(form, readRows(form, ranged), ranged).exercises!.map((row) => row.topics)).toEqual([['sums', 'sets'], ['sets'], undefined]);
  });

  it('stops at the limit of a log', () => {
    const all = Array.from({ length: 200 }, (_, index) => index + 1);
    const form = add(start(), all);
    expect(add(form, [1], [1]).rows[0].result).toBe('wrong');
    expect(add(form, [201])).toEqual({ error: 'A log has at most 200 exercises.' });
  });
});

describe('checks', () => {
  const errorsOf = (form: LogForm, from = data) => checkForm(form, readRows(form, from), from);

  it('needs no difficulty for a new exercise, and sends none', () => {
    const form = setCount(start(), group, 1);
    expect(hasErrors(errorsOf(form))).toBe(false);
    expect(logOfForm(form, readRows(form, data), data).exercises).toEqual([
      { where: { sectionId: 's1', number: 32 }, result: 'right', topics: ['sums'] },
    ]);
  });

  it('refuses the same number twice', () => {
    let form = setCount(start(), group, 2);
    form = changeRow(form, form.rows[0].key, { number: '33' });
    expect(Object.values(errorsOf(form).rows)).toEqual(Array(2).fill('This number is twice in the log.'));
  });

  it('needs time or an exercise, and a topic', () => {
    const errors = errorsOf(emptyForm('2026-02-30'), { ...data, resource: null, exercises: [] });
    expect(errors.time && errors.topics && errors.date).toBeTruthy();
    expect(errorsOf({ ...start(), hours: '1', minutes: '30' })).toEqual({ rows: {} });
    expect(errorsOf({ ...start(), hours: '25' }).time).toBeTruthy();
    expect(errorsOf({ ...start(), hours: '1', pageFrom: '9', pageTo: '3' }).pages).toBeTruthy();
  });

  it('needs a text for a wrong exercise without a resource', () => {
    const own = { ...data, resource: null, exercises: [] };
    let form = setCount({ ...emptyForm('2026-12-21'), topics: ['sums'] }, { ...group, sectionId: null }, 1);
    form = changeRow(form, form.rows[0].key, { difficulty: 2 });
    expect(hasErrors(errorsOf(form, own))).toBe(false);
    form = changeRow(form, form.rows[0].key, { result: 'wrong' });
    expect(Object.values(errorsOf(form, own).rows)[0]).toMatch(/Write where/);
  });
});

it('sends a ratio only for two subjects', () => {
  let form = setCount(start(), group, 1);
  form = changeRow(form, form.rows[0].key, { difficulty: 2, topics: ['sums', 'motion'], shares: { math: 70, physics: 30 } });
  expect(logOfForm(form, readRows(form, data), data).exercises![0].shares).toEqual({ math: 70, physics: 30 });
  form = changeRow(form, form.rows[0].key, { topics: ['sums'] });
  expect(logOfForm(form, readRows(form, data), data).exercises![0]).not.toHaveProperty('shares');
});

describe('a saved log', () => {
  const row = (number: number, more: Partial<StemLogRow> = {}) => ({
    attemptId: `a${number}`, exerciseId: `s1/${number}`, result: 'wrong', source: 'first', seconds: 75, cause: null,
    where: { resourceId: 'book', sectionId: 's1', number, text: null }, topics: ['sums'], difficulty: 3, shares: null,
    unsure: true, note: 'old', ...more,
  }) as StemLogRow;
  const log = {
    _id: 'log', resourceId: 'book', sections: ['s1', 'gone'], sectionNames: ['One', 'Gone'], topics: [], minutes: 95,
    pages: null, pageCount: 4, units: 0, note: 'n', exercises: [row(14), row(31)], allTopics: ['sums', 'math'],
  } as unknown as StemLog;
  const saved = { ...data, log };
  const send = (form: LogForm) => logOfForm(form, readRows(form, saved), saved);

  it('sends the problem only after a change, and finds the exercise of each new photo', () => {
    const photo = (key: string) => ({ key, kind: 'problem' as const, file: new Blob(), preview: `blob:${key}` });
    let form = formOfLog(log, '2026-12-01');
    expect(send(form).exercises![0]).not.toHaveProperty('problem');
    form = changeRow(form, form.rows[0].key, { problem: ' 2 + 2 ', photos: [photo('old')] });
    form = setCount(form, form.groups[0], 3);
    form = changeRow(form, form.rows[2].key, { photos: [photo('new')] });
    expect(send(form).exercises![0]).toMatchObject({ problem: '2 + 2' });
    // The order of the saved rows can differ from the one of the form, but not for new rows.
    const answer = { ...log, exercises: [row(14), row(31), row(32)] } as StemLog;
    expect(photosToAdd(readRows(form, saved), answer).map(({ exerciseId, photo: { key } }) => [exerciseId, key])).toEqual([
      ['s1/14', 'old'], ['s1/32', 'new'],
    ]);
  });

  it('sends the same log when nothing changes', () => {
    const form = formOfLog(log, '2026-12-01');
    expect(send(form)).toEqual({
      resourceId: 'book', sections: ['s1', 'gone'], topics: [], minutes: 95, pages: null, pageCount: 4, units: 0, note: 'n',
      exercises: [{ attemptId: 'a14', result: 'wrong' }, { attemptId: 'a31', result: 'wrong' }],
    });
    expect(hasErrors(checkForm(form, readRows(form, saved), saved))).toBe(false);
  });

  it('moves a row to another number with its values', () => {
    let form = formOfLog(log, '2026-12-01');
    form = changeRow(form, form.rows[0].key, { number: '15', timeSeconds: '' });
    expect(readRows(form, saved)[0].difficulty).toBe(3);
    expect(send(form).exercises![0]).toEqual({
      attemptId: 'a14', where: { sectionId: 's1', number: 15 }, result: 'wrong', seconds: 60,
    });
  });

  it('sends why a try went wrong only after a change', () => {
    const marked = { ...log, exercises: [row(14, { cause: 'concept' }), row(31)] } as StemLog;
    const first = (change: Partial<LogForm['rows'][number]>) => {
      const form = formOfLog(marked, '2026-12-01');
      const from = { ...data, log: marked };
      const changed = changeRow(form, form.rows[0].key, change);
      return logOfForm(changed, readRows(changed, from), from).exercises![0];
    };
    expect(first({})).toEqual({ attemptId: 'a14', result: 'wrong' });
    expect(first({ cause: 'misread' })).toEqual({ attemptId: 'a14', result: 'wrong', cause: 'misread' });
    expect(first({ cause: null })).toEqual({ attemptId: 'a14', result: 'wrong', cause: null });
    expect(first({ result: 'right' })).toEqual({ attemptId: 'a14', result: 'right' });
  });

  it('gets its numbers back after another resource and back', () => {
    const first = formOfLog(log, '2026-12-01');
    const away = withResource(first, { _id: 'other', lastSections: null }, first);
    expect(readRows(away, { ...saved, exercises: [] }).map((view) => view.label)).toEqual(['1', '2']);
    expect(send(withResource(away, resource, first))).toEqual(send(first));
  });

  it('adds new rows after the saved ones', () => {
    const form = formOfLog(log, '2026-12-01');
    expect(labels(setCount(form, form.groups[0], 3), saved)).toEqual(['14', '31', '32']);
  });

  it('finds the parts that changed', () => {
    const form = formOfLog(log, '2026-12-01');
    const parts = (changed: LogForm) => changedParts(log, send(changed));
    expect(parts(form)).toEqual({});
    expect(parts({ ...form, note: 'new' })).toEqual({ note: 'new' });
    expect(parts({ ...form, pageKind: 'range', pageFrom: '1', pageTo: '2' })).toEqual({ pages: { from: 1, to: 2 }, pageCount: null });
    expect(Object.keys(parts(changeRow(form, form.rows[0].key, { result: 'right' })))).toEqual(['resourceId', 'sections', 'exercises']);
    expect(parts(removeRow(form, form.rows[0].key)).exercises).toHaveLength(1);
  });
});
