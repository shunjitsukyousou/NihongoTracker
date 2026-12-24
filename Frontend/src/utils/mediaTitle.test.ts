import { describe, expect, it } from 'vitest';
import { getMediaDisplayTitle, textLang, titleLang } from './mediaTitle';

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

describe('titleLang', () => {
  const chinese = { title: { contentTitleNative: '骨与直', contentTitleRomaji: 'Gu Yu Zhi' }, originalLanguage: 'zh' };

  it('gives the original language of the title that shows', () => {
    expect(titleLang(chinese)).toBe('zh');
    expect(titleLang(chinese, 'ja')).toBe('zh');
    expect(titleLang({ ...chinese, originalLanguage: 'ja' }, 'zh')).toBe('ja');
  });

  it('uses the language of the log when the title has none', () => {
    expect(titleLang({ ...chinese, originalLanguage: null }, 'zh')).toBe('zh');
    expect(titleLang({ ...chinese, originalLanguage: null })).toBeUndefined();
  });

  it('gives none for a romaji or an English title', () => {
    expect(titleLang({ ...chinese, title: { contentTitleNative: '', contentTitleRomaji: 'Gu Yu Zhi' } })).toBeUndefined();
    expect(titleLang({ ...chinese, title: { contentTitleEnglish: 'Bone' } })).toBeUndefined();
    expect(titleLang(null, 'zh')).toBeUndefined();
  });
});

describe('textLang', () => {
  it('reads kana as Japanese in all languages', () => {
    expect(textLang('猫の本', 'zh')).toBe('ja');
    expect(textLang('ゲーム')).toBe('ja');
  });

  it('gives none for a text without Chinese characters', () => {
    expect(textLang('Podcast', 'zh')).toBeUndefined();
    expect(textLang('', 'zh')).toBeUndefined();
    expect(textLang(undefined, 'zh')).toBeUndefined();
  });

  it('gives Cantonese the Chinese font', () => {
    expect(textLang('骨與直', 'yue')).toBe('zh');
  });
});
