import { describe, expect, it } from 'vitest';
import type { NextTitle } from '../api/upNextApi';
import { rewardCard } from './rewards';

describe('rewardCard', () => {
  it('names a fast session with its title and the one before', () => {
    const media = { type: 'vn', contentId: 'v1', title: { contentTitleNative: '本v1' } } as NextTitle;
    const session = { logId: 'a', day: '2026-03-02', charsPerHour: 12000, minutes: 40, media, description: '' };
    const card = rewardCard({
      kind: 'record',
      record: 'speed',
      language: 'ja',
      now: session,
      before: { ...session, logId: 'b', day: '2026-02-01', charsPerHour: 11500 },
    });
    expect(card).toMatchObject({
      id: 'speed:a',
      name: 'Fastest reading session in Japanese',
      badge: '12,000 characters per hour',
      description: '本v1',
      note: 'Before: 11,500, Feb 1, 2026',
    });
  });

  it('names a round total', () => {
    const media = { type: 'vn', contentId: 'v1', title: { contentTitleNative: '本v1' } } as NextTitle;
    expect(rewardCard({ kind: 'milestone', id: 'chars:zh', amount: 1_000_000, total: 'chars', language: 'zh' })).toMatchObject({
      id: 'chars:zh:1000000',
      name: '1,000,000 characters',
      description: 'Everything you read in Chinese',
      size: 'large',
    });
    expect(rewardCard({ kind: 'milestone', id: 'title:vn:v1', amount: 50, total: 'title', media })).toMatchObject({
      name: '50 hours in one title',
      description: '本v1',
      size: 'medium',
    });
  });

  it('names a day and a week', () => {
    const day = { from: '2026-03-02', to: '2026-03-02', minutes: 200 };
    expect(rewardCard({ kind: 'record', record: 'day', now: day, before: null })).toMatchObject({
      name: 'Longest day of study',
      badge: '3 h 20 min',
      description: 'Mar 2, 2026',
      note: undefined,
    });
    const week = { from: '2026-03-02', to: '2026-03-08', minutes: 1200 };
    const card = rewardCard({ kind: 'record', record: 'week', now: week, before: { ...week, from: '2026-01-05', minutes: 1140 } });
    expect(card).toMatchObject({ description: 'Mar 2, 2026 to Mar 8, 2026', note: 'Before: 19 h, week of Jan 5, 2026' });
  });

  it('tells the rule of a secret achievement only below its text', () => {
    expect(rewardCard({ kind: 'achievement', key: 'streak_7', rarity: 'common' })).toMatchObject({
      heading: 'Achievement unlocked',
      name: 'One Week Strong',
      badge: 'Common',
      note: undefined,
      icon: 'flame',
      size: 'small',
    });
    expect(rewardCard({ kind: 'achievement', key: 'secret_loyal', rarity: 'secret' })).toMatchObject({
      name: 'Loyal',
      note: 'Log every day for a week after you broke a streak.',
      size: 'large',
    });
  });
});
