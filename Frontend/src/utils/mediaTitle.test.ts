import { describe, expect, it } from 'vitest';
import { getMediaDisplayTitle } from './mediaTitle';

describe('getMediaDisplayTitle', () => {
  const title = {
    contentTitleNative: '猫の本',
    contentTitleRomaji: 'Neko no Hon',
    contentTitleEnglish: 'The Cat Book',
  };

  it('shows the original title first, then romaji, then English', () => {
    expect(getMediaDisplayTitle({ title })).toBe('猫の本');
    expect(getMediaDisplayTitle({ title: { ...title, contentTitleNative: '' } })).toBe('Neko no Hon');
    expect(getMediaDisplayTitle({ title: { contentTitleEnglish: 'The Cat Book' } })).toBe('The Cat Book');
  });

  it('uses the fallback without a title', () => {
    expect(getMediaDisplayTitle(null)).toBe('Unknown media');
    expect(getMediaDisplayTitle({}, 'v2')).toBe('v2');
  });
});
