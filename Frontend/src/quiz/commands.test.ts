import { expect, it } from 'vitest';
import { HELP, readCommand, readOrder } from './commands';

it('reads the correction of a typo', () => {
  for (const typed of ['!right', '!R', '！ｒｉｇｈｔ ']) expect(readCommand(typed)).toEqual({ kind: 'right' });
  expect(readCommand('right')).toBeNull();
});

it('reads the wish for one more of the same kind', () => {
  for (const typed of ['!again', '!a']) expect(readCommand(typed)).toEqual({ kind: 'again' });
  expect(readCommand('!again twice')).toEqual({ kind: 'unknown', text: '!again' });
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

it('reads a conquest, which can start again', () => {
  const conquest = { kind: 'start', names: ['square'], count: null, mode: 'conquest' };
  expect(readCommand('!quiz square conquest')).toEqual(conquest);
  expect(readCommand('!quiz square conquest restart 10')).toEqual({ ...conquest, count: 10, isRestart: true });
  expect(readCommand('!quiz square restart')).toEqual({ kind: 'unknown', text: 'restart' });
  expect(readCommand('!quiz square test conquest')).toEqual({ kind: 'unknown', text: 'conquest' });
});

it('reads hardcore with each kind of quiz', () => {
  const hardcore = { kind: 'start', names: ['square'], count: null, mode: 'practice', isHardcore: true };
  expect(readCommand('!quiz square hardcore')).toEqual(hardcore);
  expect(readCommand('!quiz square 10 hardcore')).toEqual({ ...hardcore, count: 10 });
  expect(readCommand('!quiz square hardcore conquest')).toEqual({ ...hardcore, mode: 'conquest' });
});

it('reads a review, with 20 questions as the default', () => {
  const review = { kind: 'start', names: [], count: 20, mode: 'review' };
  expect(readCommand('!review')).toEqual(review);
  expect(readCommand('!review 5')).toEqual({ ...review, count: 5 });
  expect(readCommand('！review all')).toEqual({ ...review, count: null });
  expect(readCommand('!review square')).toEqual({ kind: 'unknown', text: 'square' });
});

it('reads the wish for new quizzes', () => {
  const learn = { kind: 'start', names: [], count: 3, mode: 'learn' };
  expect(readCommand('!new')).toEqual(learn);
  expect(readCommand('!new 5')).toEqual({ ...learn, count: 5 });
  expect(readCommand('!new 500')).toEqual({ ...learn, count: 20 });
  for (const wrong of ['0', 'x', '2.5']) expect(readCommand(`!new ${wrong}`)).toEqual({ kind: 'unknown', text: wrong });
});

it('reads the help and the list of conquests', () => {
  expect(readCommand('！help')).toEqual({ kind: 'help' });
  for (const typed of ['!conquests', '!conquest']) expect(readCommand(typed)).toEqual({ kind: 'conquests' });
  expect(readCommand('!help quiz')).toEqual({ kind: 'unknown', text: '!help' });
});

it('knows each command of the help', () => {
  const unknown = HELP.filter(([command]) => !readOrder(command) && readCommand(command)?.kind === 'unknown');
  expect(unknown).toEqual([]);
});
