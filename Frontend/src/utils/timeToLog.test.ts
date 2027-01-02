import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IAnkiDeck } from '../api/ankiApi';
import type { IPlaySession } from '../api/programsApi';
import { QUIZZES_ID } from '../stem/types';
import { deckToLog, newestDecks, quizToLog, sessionToLog, type WaitingDeck } from './timeToLog';

const session = (change: Partial<IPlaySession> = {}): IPlaySession => ({
  _id: 's1',
  program: 'vn:v1',
  mediaId: 'v1',
  type: 'vn',
  logType: null,
  media: { contentId: 'v1', type: 'vn', title: { contentTitleNative: '月姫' }, isAdult: false } as IPlaySession['media'],
  startedAt: '2026-12-26T10:00:00.000Z',
  lastSeenAt: '2026-12-26T11:40:00.000Z',
  seconds: 5400,
  open: false,
  ...change,
});

const deck = (change: Partial<WaitingDeck> = {}): WaitingDeck => ({
  _id: 'd1',
  name: '日本語',
  language: 'ja',
  loggedUntil: 100,
  createdAt: '2026-12-01T00:00:00.000Z',
  found: true,
  pending: { reviews: 12, time: 125_000, until: 300 },
  ...change,
});

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => '3' }));

describe('sessionToLog', () => {
  it('saves a title with its measured moments', () => {
    const item = sessionToLog(session({ characters: 9000, parts: [4000, 5000], lookups: 0 }))!;
    expect(item).toMatchObject({ key: 'play-session:s1', id: 's1', name: '月姫' });
    expect(item.log).toMatchObject({
      type: 'vn',
      mediaId: 'v1',
      description: '',
      time: 90,
      chars: 9000,
      pace: [4000, 5000],
      lookups: 0,
      startedAt: '2026-12-26T10:00:00.000Z',
      endedAt: '2026-12-26T11:40:00.000Z',
    });
    expect(item.log.language).toBeUndefined();
  });

  it('saves a custom program with its name and no title', () => {
    const { log } = sessionToLog(session({ type: 'custom', logType: 'reading', seconds: 10 }))!;
    expect(log).toMatchObject({ type: 'reading', description: '月姫', mediaTitle: '月姫', time: 1 });
    expect(log.mediaId).toBeUndefined();
  });

  it('keeps the volume that the form shows', () => {
    expect(sessionToLog(session({ type: 'manga' }))!.log.volume).toBe(3);
    expect(sessionToLog(session())!.log.volume).toBeUndefined();
  });

  it('leaves out an anime, because its log needs the episodes', () => {
    expect(sessionToLog(session({ type: 'anime' }))).toBeNull();
  });
});

describe('deckToLog', () => {
  it('saves the review time in the language of the deck', () => {
    const item = deckToLog(deck({ language: 'zh' }));
    expect(item).toMatchObject({ key: 'anki:d1:100', id: 'd1', until: 300 });
    expect(item.log).toMatchObject({ type: 'anki', description: '日本語', mediaTitle: '日本語', time: 2, language: 'zh' });
  });
});

describe('newestDecks', () => {
  const closed = (change: Partial<IAnkiDeck> = {}): IAnkiDeck => ({ ...deck(), found: null, pending: null, ...change });

  it('takes the newest time', () => {
    const newest = deck({ pending: { reviews: 20, time: 200_000, until: 400 } });
    expect(newestDecks([deck()], [newest])).toEqual([newest]);
  });

  it('keeps the shown time when Anki closed after it', () => {
    expect(newestDecks([deck()], [closed()])).toEqual([{ ...deck(), found: null }]);
  });

  it('leaves out what another window logged or removed', () => {
    expect(newestDecks([deck()], [closed({ loggedUntil: 300 })])).toEqual([]);
    expect(newestDecks([deck()], [deck({ loggedUntil: 300, pending: { reviews: 0, time: 0, until: 300 } })])).toEqual([]);
    expect(newestDecks([deck()], [])).toEqual([]);
  });
});

describe('quizToLog', () => {
  const time = {
    channel: 'zh', day: '2026-12-26', reports: ['r1', 'r2'], titles: ['Words', 'Tones'], seconds: 700,
  };
  const zone = { timezone: 'America/Sao_Paulo', dayStartHour: 0 };

  it('saves the quizzes of today in their language', () => {
    const item = quizToLog(time, '2026-12-26', zone);
    expect(item).toMatchObject({ key: 'quiz:r1', reports: ['r1', 'r2'], name: 'Words, Tones' });
    expect('log' in item && item.log).toMatchObject({ type: 'quiz', description: 'Words, Tones', time: 12, language: 'zh' });
  });

  it('keeps the day of older quizzes, and the real moments of a single one', () => {
    const item = quizToLog(time, '2026-12-28', zone);
    expect('log' in item && item.log).toMatchObject({ date: new Date('2026-12-26T15:00:00Z'), dayOnly: true });
    const moments = { startedAt: '2026-12-26T20:00:00.000Z', endedAt: '2026-12-26T20:12:00.000Z' };
    const single = quizToLog({ ...time, reports: ['r1'], ...moments }, '2026-12-28', zone);
    expect('log' in single && single.log).toMatchObject({ date: new Date(moments.startedAt), ...moments });
  });

  it('makes a STEM log with the topics of the quizzes', () => {
    const stem = { ...time, channel: '57e000000000000000000000' };
    const item = quizToLog({ ...stem, topics: ['roots', 'powers'] }, '2026-12-28', zone);
    expect('stemLog' in item && item.stemLog).toEqual({
      date: '2026-12-26T15:00:00.000Z', dayOnly: true, resourceId: QUIZZES_ID, topics: ['roots', 'powers'], minutes: 12,
      note: 'Quiz: Words, Tones',
    });
    // Without a topic that is left, the subject is better than no log.
    const bare = quizToLog({ ...stem, topics: [] }, '2026-12-28', zone);
    expect('stemLog' in bare && bare.stemLog.topics).toEqual([stem.channel]);
  });
});
