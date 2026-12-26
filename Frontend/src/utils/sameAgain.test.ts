import { describe, expect, it } from 'vitest';
import type { ILog } from '../types';
import { sameAgain, titleAgain } from './sameAgain';

const log = (change: Partial<ILog> = {}): ILog =>
  ({ _id: 'a', type: 'anime', mediaId: '7', episodes: 1, time: 24, date: '2026-12-20T10:00:00.000Z', ...change }) as ILog;

describe('sameAgain', () => {
  it('says what a repeat saves', () => {
    expect(sameAgain(log(), 3, 12)).toMatchObject({ amounts: { episodes: 1, time: 24 }, text: '+1 episode, 24 min' });
    expect(sameAgain(log({ type: 'tv show', episodes: 4, time: 180 }), 4, undefined)?.text).toBe('+4 episodes, 3 h');
    expect(sameAgain(log({ time: undefined }), 1, 12)).toMatchObject({ amounts: { episodes: 1, time: undefined }, text: '+1 episode' });
  });

  it('repeats only logs with episodes', () => {
    expect(sameAgain(log({ episodes: 0 }), 3, 12)).toBeNull();
    expect(sameAgain(log({ type: 'vn' }), 3, 12)).toBeNull();
  });

  it('never passes the length of the title', () => {
    expect(sameAgain(log(), 11, 12)).not.toBeNull();
    expect(sameAgain(log(), 12, 12)).toBeNull();
    expect(sameAgain(log({ episodes: 5 }), 8, 12)).toBeNull();
  });

  it('does not repeat a log of an earlier watch', () => {
    expect(sameAgain(log(), undefined, 12)).toBeNull();
  });
});

describe('titleAgain', () => {
  const open = { pass: 1, episodes: 12, isCompleted: false };
  const old = log({ _id: 'z', episodes: 6 });
  const last = log({ _id: 'b', date: '2026-12-21T10:00:00.000Z' });

  it('takes the last log by its date', () => {
    expect(titleAgain([old, last], open)?.last).toBe(last);
    expect(titleAgain([last, old], open)?.last).toBe(last);
  });

  it('gives nothing for a finished title or a title without logs', () => {
    expect(titleAgain([old, last], { ...open, isCompleted: true })).toBeNull();
    expect(titleAgain([], open)).toBeNull();
  });

  it('counts only the current watch', () => {
    const done = log({ _id: 'c', episodes: 12, pass: 1 });
    const again = log({ _id: 'd', pass: 2, date: '2026-12-22T10:00:00.000Z' });
    expect(titleAgain([done], { ...open, pass: 2 })).toBeNull();
    expect(titleAgain([done, again], { ...open, pass: 2 })?.last).toBe(again);
  });
});
