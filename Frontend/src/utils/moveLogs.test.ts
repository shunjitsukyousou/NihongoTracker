import { describe, expect, it } from 'vitest';
import type { MovePreview } from '../api/moveLogsApi';
import { leftoverText, misfitText, titleData, typeChangeText } from './moveLogs';

const group = (type: string, logs: number, stays: string[] = []) =>
  ({ type, mediaId: '1', name: '', media: null, logs, stays }) as MovePreview['from'][number];

describe('move logs', () => {
  it('names the types that change', () => {
    expect(typeChangeText({ from: [group('vn', 3)] }, 'vn')).toBeNull();
    expect(typeChangeText({ from: [group('vn', 3), group('anime', 1)] }, 'vn')).toBe(
      'The type of 1 log changes from Anime to Visual Novel. The amounts stay as they are.'
    );
    expect(typeChangeText({ from: [group('vn', 3), group('anime', 1), group('anime', 2)] }, 'game')).toContain(
      '6 logs changes from Visual Novel and Anime to'
    );
  });

  it('says which amount is missing', () => {
    expect(misfitText({ logs: 4, misfits: 0, amounts: ['time'] }, 'movie')).toBeNull();
    expect(misfitText({ logs: 4, misfits: 1, amounts: ['episodes'] }, 'anime')).toBe(
      '1 of 4 logs has no episodes, so these logs cannot become Anime.'
    );
    expect(misfitText({ logs: 2, misfits: 2, amounts: ['time', 'chars', 'pages'] }, 'book')).toContain(
      'have no time, characters, or pages, so'
    );
  });

  it('names what stays with the old title', () => {
    expect(leftoverText({ from: [group('vn', 1)] })).toBeNull();
    expect(leftoverText({ from: [group('vn', 1, ['favorites']), group('vn', 1, ['program', 'favorites'])] })).toBe(
      'These stay with the old title: linked program and favorites.'
    );
  });

  it('puts the names of a title beside its fields', () => {
    const media = { _id: 'a', contentId: '1', type: 'vn' as const, isAdult: false, title: { contentTitleNative: '猫' } };
    expect(titleData(media)).toEqual({ _id: 'a', contentId: '1', type: 'vn', isAdult: false, contentTitleNative: '猫' });
  });
});
