import { describe, expect, it } from 'vitest';
import type { IAnkiDeck } from '../api/ankiApi';
import type { IPlaySession } from '../api/programsApi';
import { ankiStart, hasMeasuredTime, logStartState, playSessionStart, readLogStart, titleStart } from './logStart';

const title = { contentId: '7', type: 'anime' as const, title: { contentTitleNative: '猫の話' }, isAdult: false };

it('keeps only the fields of a title that the form reads', () => {
  const start = titleStart({ ...title, episodeDuration: 12, ...{ description: [{ description: 'long' }], totalXp: 5 } });
  expect(JSON.parse(JSON.stringify(start))).toEqual({ title: { ...title, episodeDuration: 12 } });
  expect(hasMeasuredTime(start)).toBe(false);
});

it('reads the start of its own page only', () => {
  const start = titleStart(title);
  expect(readLogStart(logStartState(start))).toBe(start);
  expect(readLogStart(null)).toBeUndefined();
  expect(readLogStart({ from: '/' })).toBeUndefined();
});

describe('playSessionStart', () => {
  const session = {
    _id: 's1',
    type: 'vn',
    mediaId: 'v1',
    media: { ...title, contentId: 'v1', type: 'vn' },
    logType: null,
    startedAt: '2026-12-20T10:00:00.000Z',
    lastSeenAt: '2026-12-20T11:30:00.000Z',
    seconds: 5400,
    characters: 9000,
    parts: [500, 500],
    open: false,
  } as unknown as IPlaySession;

  it('has the title and the measured amounts', () => {
    const start = playSessionStart(session);
    expect(start.title?.contentId).toBe('v1');
    expect(start.values).toMatchObject({ hours: 1, minutes: 30, chars: 9000, pace: [500, 500], startedAt: session.startedAt });
    const part = { sessionId: 's1', seconds: 5400, characters: 9000, until: session.lastSeenAt };
    expect([start.measuredBy, start.saveKey]).toEqual([{ kind: 'program', ...part }, 'play-session:s1']);
    expect(hasMeasuredTime(start)).toBe(true);
  });

  it('has the name of a program without a title', () => {
    const start = playSessionStart({ ...session, type: 'custom', logType: 'game' } as IPlaySession);
    expect(start.title).toBeUndefined();
    expect(start.values).toMatchObject({ type: 'game', description: '猫の話' });
  });
});

describe('ankiStart', () => {
  const deck = { _id: 'd', name: 'Mining', language: 'ja', loggedUntil: 100, pending: { until: 300, time: 900_000, reviews: 9 } } as IAnkiDeck;

  it('names the reviews that the log covers', () => {
    const start = ankiStart(deck);
    expect(start.values).toEqual({ type: 'anki', description: 'Mining', language: 'ja', hours: 0, minutes: 15 });
    expect([start.measuredBy, start.saveKey]).toEqual([{ kind: 'anki', deckId: 'd', until: 300 }, 'anki:d:100']);
  });

  it('lets a second log pass without new reviews', () => {
    const start = ankiStart({ ...deck, pending: null });
    expect([start.measuredBy, start.saveKey]).toEqual([{ kind: 'anki', deckId: 'd', until: null }, undefined]);
    expect(hasMeasuredTime(start)).toBe(false);
  });
});
