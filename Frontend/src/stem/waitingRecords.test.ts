import { AxiosError } from 'axios';
import { describe, expect, it } from 'vitest';
import type { StemLog, StemResource, StemResourceDetail, StemSection, StemTopic } from './types';
import {
  applyToResource, applyToResources, applyToTopics, changedFields, checkTopic, checkTopicDelete, createdIds, createdResource, isGone,
  newRecordId, requestOf, usesOneOf, type CountedRecord, type WaitingRecord,
} from './waitingRecords';

const counted = (record: WaitingRecord): CountedRecord => ({ record, status: 'pending' });
const topic = (id: string, level: number, ...parents: string[]) => ({ _id: id, name: id, parents, level, order: 1 }) as StemTopic;
const topics = [topic('math', 1), topic('algebra', 2, 'math'), topic('groups', 3, 'algebra')];
const section = (id: string, order: number, status: StemSection['status'], parent: string | null = null) =>
  ({ _id: id, resourceId: 'book', name: id, order, status, parent, exercises: { tried: 0, right: 0, count: null, lastNumber: null } }) as StemSection;
const book = {
  _id: 'book', title: 'Book', level: 3, xpMultiplier: 1,
  sections: [section('chapter', 1, 'in-progress'), section('one', 2, 'done', 'chapter'), section('two', 3, 'in-progress', 'chapter')],
} as StemResourceDetail;
const statuses = (resource: StemResourceDetail) => resource.sections.map(({ name, status }) => `${name}: ${status}`);

it('makes IDs that the server accepts', () => {
  expect(newRecordId()).toMatch(/^[0-9a-f]{24}$/);
  expect(newRecordId()).not.toBe(newRecordId());
});

describe('topics', () => {
  it('adds, moves, and deletes topics', () => {
    const after = applyToTopics(topics, [
      counted({ kind: 'topic', action: 'create', id: 'rings', name: 'Rings', body: { name: ' Rings ', parents: ['algebra'] } }),
      counted({ kind: 'topic', action: 'change', id: 'rings', name: 'Rings', body: { color: '#112233' } }),
      counted({ kind: 'topic', action: 'delete', id: 'algebra', name: 'algebra' }),
    ]);
    expect(after.map(({ _id, level, parents }) => [_id, level, parents])).toEqual([
      ['math', 1, []], ['groups', 2, ['math']], ['rings', 2, ['math']],
    ]);
    expect(after[2]).toMatchObject({ name: 'Rings', color: '#112233', order: 2, offlineStatus: 'pending' });
  });

  it('finds the errors that the server would find later', () => {
    expect(() => checkTopic(topics, { name: ' Groups ', parents: ['algebra'] })).toThrow('already');
    expect(() => checkTopic(topics, { name: 'Groups', parents: ['math'] })).not.toThrow();
    expect(() => checkTopic(topics, topics[2])).not.toThrow();
    expect(() => checkTopicDelete(topics, topics[0])).toThrow('has fields');
    expect(() => checkTopicDelete(topics, topics[1])).not.toThrow();
  });
});

describe('resources and sections', () => {
  const create: WaitingRecord = { kind: 'resource', action: 'create', id: '6a000000aaaaaaaaaaaaaaaa', name: 'New', body: { title: 'New', kind: 'course', level: 2 } };

  it('shows a new resource in the list and on its page', () => {
    expect(applyToResources([book as StemResource], [counted(create)])[0]).toMatchObject({ title: 'New', kind: 'course', status: 'active' });
    expect(createdResource(create.id, [counted(create)])).toMatchObject({ title: 'New', sections: [] });
    expect(createdResource('other', [counted(create)])).toBeNull();
    // The computer has it, but its answer did not arrive.
    expect(applyToResources([{ ...book, _id: create.id }], [counted(create)])).toHaveLength(1);
  });

  it('shows another level without XP that the phone cannot know', () => {
    const change = counted({ kind: 'resource', action: 'change', id: 'book', name: 'Book', body: { level: 5 } });
    expect(applyToResource(book, change)).toMatchObject({ level: 5, xpMultiplier: 0, title: 'Book' });
  });

  it('lets a chapter follow its sections', () => {
    const change = (id: string, status: StemSection['status']) => counted({ kind: 'section', action: 'change', id, name: id, body: { status } });
    expect(statuses(applyToResource(book, change('two', 'done')))[0]).toBe('chapter: done');
    expect(statuses(applyToResource(book, change('chapter', 'not-started')))[0]).toBe('chapter: not-started');
    const gone = counted({ kind: 'section', action: 'delete', id: 'two', name: 'two' });
    expect(statuses(applyToResource(book, gone))).toEqual(['chapter: done', 'one: done']);
    const added = counted({ kind: 'section', action: 'create', id: 'new', name: 'New', resourceId: 'book', body: { name: 'New', parent: 'chapter' } });
    expect(applyToResource(book, added).sections.map(({ name }) => name)).toEqual(['chapter', 'one', 'two', 'New']);
  });

  it('keeps the sections of a deleted chapter', () => {
    const after = applyToResource(book, counted({ kind: 'section', action: 'delete', id: 'chapter', name: 'chapter' }));
    expect(after.sections.map(({ name, parent }) => [name, parent])).toEqual([['one', null], ['two', null]]);
  });

  it('reads a table of contents with the IDs of its lines', () => {
    const record: WaitingRecord = {
      kind: 'section', action: 'createAll', id: 'a', name: 'Table of contents', resourceId: 'book', body: { text: 'A\n  B\nC', ids: ['a', 'b', 'c'] },
    };
    const after = applyToResource({ ...book, sections: [] }, counted(record));
    expect(after.sections.map(({ _id, name, parent }) => [_id, name, parent])).toEqual([['a', 'A', null], ['b', 'B', 'a'], ['c', 'C', null]]);
    expect(applyToResource(after, counted(record))).toBe(after);
    expect(createdIds({ type: 'stemRecord', payload: { ...record } })).toEqual(['a', 'b', 'c']);
  });
});

it('sends only what differs', () => {
  expect(changedFields(book, { title: 'Book', level: 4, link: null })).toEqual({ level: 4 });
  const { title, ...others } = { title: 'New', link: null };
  expect(changedFields({ title: 'Old', link: 'https://a' }, { title, ...others })).toEqual({ title: 'New', link: null });
});

it('writes the requests', () => {
  expect(requestOf({ kind: 'section', action: 'create', id: 's', name: 'S', resourceId: 'book', body: { name: 'S' } }))
    .toEqual({ method: 'post', url: 'stem/resources/book/sections', data: { _id: 's', name: 'S' } });
  expect(requestOf({ kind: 'log', action: 'delete', id: 'l', name: 'Log', before: {} as StemLog })).toEqual({ method: 'delete', url: 'stem/logs/l' });
});

it('knows what depends on a new record, and what is deleted', () => {
  expect(usesOneOf({ payload: { log: { resourceId: 'book' } } }, ['book'])).toBe(true);
  expect(usesOneOf({ payload: { log: {} } }, [])).toBe(false);
  const error = (code: string) => new AxiosError('', '', undefined, null, { status: 404, data: { code } } as never);
  const change = { type: 'stemRecord', payload: { kind: 'resource', action: 'change', id: 'book' } } as const;
  expect(isGone(change, error('stem.resourceNotFound'))).toBe(true);
  // The topic of the change is missing, not the resource.
  expect(isGone(change, error('stem.topicNotFound'))).toBe(false);
  expect(isGone({ ...change, payload: { ...change.payload, action: 'create' } }, error('stem.resourceNotFound'))).toBe(false);
});
