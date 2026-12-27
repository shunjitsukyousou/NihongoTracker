import { describe, expect, it } from 'vitest';
import { coldTitles, pickRandomMedia } from './immersionList';

type Status = 'planning' | 'in_progress' | 'paused' | 'dropped' | 'completed' | null;
const item = (contentId: string, mediaStatus: Status = null, extra: { type?: 'vn' | 'video'; isCompleted?: boolean } = {}) => ({
  type: extra.type ?? ('vn' as const),
  contentId,
  mediaStatus,
  isCompleted: extra.isCompleted ?? false,
});

describe('pickRandomMedia', () => {
  const list = [item('a', 'planning'), item('b', 'in_progress'), item('c', 'dropped'), item('d', 'paused'), item('e')];
  const done = item('f', null, { isCompleted: true });
  const channel = item('g', null, { type: 'video' });

  it('draws only from the scope', () => {
    expect(pickRandomMedia(list, 'planning', null, () => 0.99)?.contentId).toBe('a');
    const backlog = new Set([0, 0.3, 0.6, 0.99].map((r) => pickRandomMedia([...list, done, channel], 'backlog', null, () => r)?.contentId));
    expect(backlog).toEqual(new Set(['a', 'b', 'd', 'e']));
  });

  it('counts logged titles without a status as backlog', () => {
    expect(pickRandomMedia([item('e'), done], 'backlog', null, () => 0.99)?.contentId).toBe('e');
    expect(pickRandomMedia([item('e')], 'planning')).toBe(null);
  });

  it('changes the title on a new pick when it can', () => {
    expect(pickRandomMedia(list, 'backlog', 'vn:a', () => 0)?.contentId).toBe('b');
    expect(pickRandomMedia(list, 'planning', 'vn:a', () => 0)?.contentId).toBe('a');
  });

  it('returns null for an empty scope', () => {
    expect(pickRandomMedia([item('c', 'dropped'), done, channel], 'backlog')).toBe(null);
  });
});

it('finds the titles where nothing happened for four weeks', () => {
  const now = Date.parse('2026-06-29T12:00:00Z');
  const list = [
    { id: 'edge', quietSince: '2026-06-01T12:00:00Z' },
    { id: 'recent', quietSince: '2026-06-01T12:00:01Z' },
    { id: 'none', quietSince: null },
    { id: 'old', quietSince: '2025-01-01T00:00:00Z' },
    { id: 'missing' },
  ];
  expect(coldTitles(list, now).map((item) => item.id)).toEqual(['old', 'edge']);
});
