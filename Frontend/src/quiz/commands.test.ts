import { expect, it } from 'vitest';
import { readCommand } from './commands';

it('reads the correction of a typo', () => {
  for (const typed of ['!right', '!R', '！ｒｉｇｈｔ ']) expect(readCommand(typed)).toEqual({ kind: 'right' });
  expect(readCommand('right')).toBeNull();
});

it('reads a mix of quizzes', () => {
  const mix = { kind: 'start', names: ['square', 'circle'], count: null };
  expect(readCommand('!quiz square+circle')).toEqual(mix);
  expect(readCommand('!quiz square + circle')).toEqual(mix);
  expect(readCommand('！quiz　Square＋circle＋square')).toEqual(mix);
  expect(readCommand('!quiz square+circle 20')).toEqual({ ...mix, count: 20 });
  expect(readCommand('!quiz square+')).toEqual({ kind: 'start', names: ['square'], count: null });
});
