import { expect, it } from 'vitest';
import { readCommand } from './commands';

it('reads the correction of a typo', () => {
  for (const typed of ['!right', '!R', '！ｒｉｇｈｔ ']) expect(readCommand(typed)).toEqual({ kind: 'right' });
  expect(readCommand('right')).toBeNull();
});

it('reads a mix of quizzes', () => {
  const mix = { kind: 'start', names: ['square', 'circle'], count: null, mode: 'practice' };
  expect(readCommand('!quiz square+circle')).toEqual(mix);
  expect(readCommand('!quiz square + circle')).toEqual(mix);
  expect(readCommand('！quiz　Square＋circle＋square')).toEqual(mix);
  expect(readCommand('!quiz square+circle 20')).toEqual({ ...mix, count: 20 });
  expect(readCommand('!quiz square+')).toEqual({ kind: 'start', names: ['square'], count: null, mode: 'practice' });
});

it('reads a test, with an optional number of questions', () => {
  const test = { kind: 'start', names: ['square'], count: null, mode: 'test' };
  expect(readCommand('!quiz square test')).toEqual(test);
  expect(readCommand('！quiz square　ＴＥＳＴ 20')).toEqual({ ...test, count: 20 });
  expect(readCommand('!quiz square 20 test')).toEqual({ ...test, count: 20 });
});
