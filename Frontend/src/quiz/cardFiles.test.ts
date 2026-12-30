import { expect, it } from 'vitest';
import { filesOf, forEachAtOnce, kindOfFile, splitFiles, withMarks } from './cardFiles';

it('writes the files of a cell as marks', () => {
  expect(withMarks('eki.mp3')).toBe('[sound:eki.mp3]');
  expect(withMarks('media/駅 1.JPG')).toBe('[image:駅 1.JPG]');
  expect(withMarks('駅<img class="a" src="eki%201.jpg" />')).toBe('駅[image:eki 1.jpg]');
  expect(withMarks("<img src='a.png'>[sound:a.mp3]")).toBe('[image:a.png][sound:a.mp3]');
  expect(withMarks('[sound:か\u3099.mp3]')).toBe('[sound:が.mp3]');
  expect(withMarks('100%')).toBe('100%');
  expect(withMarks('f(x) = [a, b]')).toBe('f(x) = [a, b]');
  expect(withMarks(withMarks('駅 eki.mp3'))).toBe('[sound:駅 eki.mp3]');
});

it('takes the files out of a text', () => {
  expect(splitFiles('駅 [sound:a.mp3] です [image:b.png]')).toEqual({
    text: '駅 です',
    files: [{ kind: 'sound', name: 'a.mp3' }, { kind: 'image', name: 'b.png' }],
    figures: [],
  });
  expect(splitFiles('two  spaces')).toEqual({ text: 'two  spaces', files: [], figures: [] });
  const card = { question: '[sound:a.mp3]', note: '[sound:a.mp3][image:b.png]' };
  expect(filesOf([card, card])).toHaveLength(2);
  expect([kindOfFile('a.MP3'), kindOfFile('a.gif'), kindOfFile('a.txt'), kindOfFile('mp3')]).toEqual(['sound', 'image', null, null]);
});

it('works on a few items at once and stops after a failure', async () => {
  const seen: number[] = [];
  await forEachAtOnce([1, 2, 3, 4, 5], async (item) => void seen.push(item), 2);
  expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
  const tried: number[] = [];
  const work = async (item: number) => {
    tried.push(item);
    throw new Error('no');
  };
  await expect(forEachAtOnce([1, 2, 3, 4, 5], work, 2)).rejects.toThrow('no');
  expect(tried).toEqual([1, 2]);
});
