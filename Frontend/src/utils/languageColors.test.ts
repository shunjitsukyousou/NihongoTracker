import { expect, it } from 'vitest';
import { LANGUAGE_COLORS, languageColor, languageColors } from './languageColors';

it('gives the languages without a choice different colors', () => {
  expect(languageColors(['ja', 'zh'])).toEqual({ ja: 'indigo', zh: 'orange' });
  expect(languageColors(['ja', 'zh', 'ko'], { zh: 'indigo' })).toEqual({ ja: 'orange', zh: 'indigo', ko: 'teal' });
  const many = Array.from({ length: 12 }, (_, index) => `l${index}`);
  expect(Object.values(languageColors(many)).every((name) => name in LANGUAGE_COLORS)).toBe(true);
});

it('reads the color of a language that the user stopped learning', () => {
  expect(languageColor('ja', ['zh'], { ja: 'red' })).toBe(LANGUAGE_COLORS.red);
  expect(languageColor('ko', ['zh'])).toBe('#64748b');
  expect(languageColor('zh', ['zh'], { zh: 'unknown' as 'red' })).toBe(LANGUAGE_COLORS.indigo);
});

it('has only colors that a dark and a light surface show clearly', () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const part = parseInt(hex.slice(at, at + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const color of Object.values(LANGUAGE_COLORS)) {
    expect(1.05 / (light(color) + 0.05), color).toBeGreaterThanOrEqual(3);
    expect((light(color) + 0.05) / (light('#1d232a') + 0.05), color).toBeGreaterThanOrEqual(3);
  }
});
