import { describe, expect, it } from 'vitest';
import { currentPassLogs, logsByPass, passLogsIn, passName, repeatCountText, repeatingLabel, statusText, withTrack } from './repeats';

describe('repeats', () => {
  it('names a repeat after the type', () => {
    expect(repeatCountText('anime', 1)).toBe('Rewatched 1 time');
    expect(repeatCountText('vn', 2)).toBe('Reread 2 times');
    expect(repeatCountText('game', 0)).toBe('Replayed 0 times');
  });

  it('names each pass', () => {
    expect(passName('vn', 1)).toBe('First read');
    expect(passName('anime', 3)).toBe('Rewatch 2');
    expect(passName('anime', 1, 'zh')).toBe('First watch (Chinese)');
  });

  it('has a label only for an open repeat', () => {
    expect(repeatingLabel({ type: 'movie', mediaStatus: 'in_progress', pass: 2 })).toBe('Rewatching');
    expect(repeatingLabel({ type: 'movie', mediaStatus: 'in_progress' })).toBeNull();
    expect(repeatingLabel({ type: 'movie', mediaStatus: 'paused', pass: 2 })).toBeNull();
    expect(repeatingLabel(undefined)).toBeNull();
  });

  it('selects the logs of the current pass', () => {
    const first = {};
    const second = { pass: 2 };
    expect(currentPassLogs([first, second], undefined)).toEqual([first, second]);
    expect(currentPassLogs([first, second], { pass: 2 })).toEqual([second]);
    expect(currentPassLogs([first, second], { pass: 3 })).toEqual([]);
  });

  describe('of a title in two languages', () => {
    const track = { mediaStatus: 'in_progress' as const, isCompleted: false, autoCompleteSuppressed: false, completedAt: null,
      repeatCount: 0, trackedRepeats: 0, finishDates: [] };
    const media = {
      type: 'anime' as const, mediaStatus: 'in_progress' as const, pass: 1, trackLanguage: 'zh',
      tracks: [{ ...track, language: 'ja', pass: 2 }, { ...track, language: 'zh', pass: 1 }],
    };
    const [first, again, chinese] = [{}, { pass: 2 }, { language: 'zh' }];
    const logs = [first, again, chinese];

    it('shows one language at a time', () => {
      expect(currentPassLogs(logs, media)).toEqual([chinese]);
      expect(currentPassLogs(logs, withTrack(media, 'ja'))).toEqual([again]);
      expect(withTrack(media, 'ko')).toBe(media);
      expect(statusText(media, 'In progress')).toBe('In progress (Chinese)');
      expect(statusText(withTrack(media, 'ja'), 'In progress')).toBe('Rewatching (Japanese)');
    });

    it('selects the logs for the language of a form', () => {
      expect(passLogsIn(logs, media, 'ja')).toEqual([again]);
      expect(passLogsIn(logs, media, 'ko')).toEqual([]);
      expect(passLogsIn([first], { trackLanguage: 'ja' }, 'zh')).toEqual([]);
    });

    it('separates the passes of each language', () => {
      expect(logsByPass(logs)).toEqual([
        { pass: 1, language: 'ja', logs: [first] },
        { pass: 2, language: 'ja', logs: [again] },
        { pass: 1, language: 'zh', logs: [chinese] },
      ]);
      expect(logsByPass([first])).toEqual([{ pass: 1, logs: [first] }]);
    });
  });
});
