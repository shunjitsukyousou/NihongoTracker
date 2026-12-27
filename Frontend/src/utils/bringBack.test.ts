import { describe, expect, it } from 'vitest';
import type { BackupItems, BackupLogItem, BackupLogVersion, BackupTitle } from '../api/bringBackApi';
import { backupLogChanges } from '../stem/backupLog';
import type { BackupLog } from '../stem/types';
import { amountText, logChanges, missingText, routeChanges, searchItems, splitItems, statusChanges } from './bringBack';

const dateText = (date: string, dayOnly?: boolean) => (dayOnly ? date.slice(0, 10) : date.slice(0, 16));
const version = (log: Partial<BackupLogVersion>) =>
  ({ type: 'anime', description: '', date: '2026-12-01T10:00:00Z', routeName: null, ...log }) as BackupLogVersion;
const item = (id: string, backup: Partial<BackupLogVersion>, now: Partial<BackupLogVersion> | null = null): BackupLogItem => ({
  _id: id,
  backup: version(backup),
  now: now && version(now),
});
const study: BackupLog = {
  date: '2026-12-01T10:00:00Z', dayOnly: true, resource: null, sections: [], topics: ['Algebra'],
  minutes: 90, pages: null, pageCount: null, units: 0, note: '', tries: [],
};

const title: BackupTitle = {
  type: 'anime',
  mediaId: '7',
  media: { title: { contentTitleNative: '猫', contentTitleEnglish: 'Cat' } } as BackupTitle['media'],
  logs: [item('gone', {}), item('other', { episodes: 3 }, { episodes: 2 })],
  status: { now: { status: 'dropped' }, backup: { status: 'completed' } },
  routes: [],
  missing: { logs: 1, status: false, routes: 0, endings: 0, nicknames: false },
};
const items: BackupItems = {
  titles: [title, { ...title, mediaId: '8', media: null, logs: [], missing: { ...title.missing, logs: 0 } }],
  logs: [item('radio', { type: 'audio', description: 'Radio' })],
  stem: [{ _id: 'study', backup: study, now: { ...study, minutes: 5 } }],
};

describe('splitItems', () => {
  it('puts a title in both lists when it lost one log and another changed', () => {
    const { missing, changed } = splitItems(items);
    expect(missing.map(({ key }) => key)).toEqual(['anime/7', 'radio']);
    expect(changed.map(({ key }) => key)).toEqual(['status anime/7', 'status anime/8', 'other', 'study']);
  });

  it('puts the titles first, and then the logs of both sides by date', () => {
    const newer = { ...study, date: '2026-12-05T10:00:00Z' };
    const { missing } = splitItems({ ...items, stem: [{ _id: 'newer', backup: newer, now: null }] });
    expect(missing.map(({ key }) => key)).toEqual(['anime/7', 'newer', 'radio']);
  });

  it('finds an item by each of its titles', () => {
    const { missing, changed } = splitItems(items);
    expect(searchItems(missing, ' cat ').map(({ key }) => key)).toEqual(['anime/7']);
    expect(searchItems(changed, 'algebra').map(({ key }) => key)).toEqual(['study']);
    expect(searchItems(missing, ' ')).toHaveLength(2);
  });
});

describe('the texts of the items', () => {
  it('names what is missing and the amounts', () => {
    expect(missingText({ logs: 2, status: true, routes: 1, endings: 0, nicknames: true })).toBe('2 logs, status, 1 route, nicknames');
    expect(amountText(version({ episodes: 1, time: 24, pages: 0 }))).toBe('1 episode, 24 min');
  });

  it('shows only the fields of a log that differ', () => {
    const tag = { _id: 't', user: 'u', name: 'Rewatch', color: '#fff' };
    const now = version({ episodes: 2, language: 'zh', dayOnly: true });
    expect(logChanges(now, version({ episodes: 3, pass: 2, tags: [tag] }), dateText)).toEqual([
      { label: 'Date', now: '2026-12-01', backup: '2026-12-01T10:00' },
      { label: 'Episodes', now: '2', backup: '3' },
      { label: 'Language', now: 'Chinese', backup: 'Japanese' },
      { label: 'Repeat', now: 'None', backup: '1' },
      { label: 'Tags', now: 'None', backup: 'Rewatch' },
    ]);
  });

  it('shows the changes of a status and a route', () => {
    expect(statusChanges({ status: 'in_progress' }, { status: 'completed', hiddenFromList: false, score: 8 }, dateText)).toEqual([
      { label: 'Status', now: 'In progress', backup: 'Completed' },
      { label: 'Your score', now: 'None', backup: '8' },
    ]);
    expect(routeChanges({ name: 'Umi', type: 'main' }, { name: 'Sora', type: 'main', spoiler: 0 })).toEqual([
      { label: 'Name', now: 'Umi', backup: 'Sora' },
    ]);
  });

  it('shows the tries of a STEM log', () => {
    const where = { resourceId: null, sectionId: 's', number: 4, text: null };
    const tries: BackupLog['tries'] = [{ where, sectionName: '1.2', result: 'wrong', seconds: 180, cause: 'concept' }];
    expect(backupLogChanges(study, { ...study, minutes: 5, tries }, dateText)).toEqual([
      { label: 'Time', now: '1 h 30 min', backup: '5 min' },
      { label: 'Tries', now: 'None', backup: '1.2 Exercise 4: wrong (Concept, 3 min)' },
    ]);
  });
});
