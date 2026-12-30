import { expect, test } from 'vitest';
import { getDeckForVolume } from './volumes';

const decks = (names: string[]) =>
  names.map((originalTitle) => ({ originalTitle, romajiTitle: null, englishTitle: null, characterCount: 1000 }));
const found = (names: string[], volume: number) => getDeckForVolume(decks(names), volume)?.originalTitle;

test('finds a volume by the number in its name', () => {
  expect(found(['本 2', '本 1', '本 10'], 1)).toBe('本 1');
  expect(found(['本 10', '本 11', '本 12'], 11)).toBe('本 11');
  expect(found(['本 上', '本 下'], 2)).toBe('本 下');
  expect(found(['本 5'], 5)).toBe('本 5');
  expect(found([], 1)).toBeUndefined();
});

test('leaves out a number in the name of the series', () => {
  const lion = ['3月のライオン 1', '3月のライオン 2', '3月のライオン 3', '3月のライオン 4'];
  expect([1, 2, 3, 4].map((volume) => found(lion, volume))).toEqual(lion);
  const eightySix = ['86―エイティシックス―', '86―エイティシックス―Ep.2', '86―エイティシックス―Ep.3'];
  expect([1, 2, 3].map((volume) => found(eightySix, volume))).toEqual(eightySix);
});
