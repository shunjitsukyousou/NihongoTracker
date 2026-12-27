import { describe, expect, it } from 'vitest';
import { currentPassLogs, passName, repeatCountText, repeatingLabel } from './repeats';

describe('repeats', () => {
  it('names a repeat after the type', () => {
    expect(repeatCountText('anime', 1)).toBe('Rewatched 1 time');
    expect(repeatCountText('vn', 2)).toBe('Reread 2 times');
    expect(repeatCountText('game', 0)).toBe('Replayed 0 times');
  });

  it('names each pass', () => {
    expect(passName('vn', 1)).toBe('First read');
    expect(passName('anime', 3)).toBe('Rewatch 2');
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
    expect(currentPassLogs([first, second], 2)).toEqual([second]);
    expect(currentPassLogs([first, second], 3)).toEqual([]);
  });
});
