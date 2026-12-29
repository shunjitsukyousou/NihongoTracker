import { describe, expect, it } from 'vitest';
import { readExerciseLine } from './exerciseLine';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const errorOf = (line: string) => (readExerciseLine(line) as { error?: string }).error;

describe('readExerciseLine', () => {
  it.each([
    '1 to 20, wrong: 4, 7, 13', '1-20 x 4 7 13', '1\u201320 wrong 4,7,13', '1 a 20, erradas: 4, 7 e 13',
    '1 até 20 errei 4 7 13', '1到20,错:4、7、13', '１至２０ 做错了 4，7和13', '1-10, 11 - 20; Wrong = 13 7 4',
  ])('reads %s', (line) => {
    expect(readExerciseLine(line)).toEqual({ numbers: range(1, 20), wrong: [4, 7, 13] });
  });

  it('reads ranges and single numbers', () => {
    expect(readExerciseLine('1-3, 9, 15 to 16 wrong 15-16')).toEqual({ numbers: [1, 2, 3, 9, 15, 16], wrong: [15, 16] });
    expect(readExerciseLine('7')).toEqual({ numbers: [7], wrong: [] });
  });

  it('says what is wrong with a line', () => {
    expect(errorOf('1 to 20, wrong: 4, 25')).toBe('Wrong, but not in the exercises: 25.');
    expect(errorOf('1 to 20, wrong')).toBe('Enter the numbers that were wrong.');
    expect(errorOf('wrong 3')).toBe('Start with the exercises, such as 1 to 20.');
    expect(errorOf('')).toBe('Start with the exercises, such as 1 to 20.');
    expect(errorOf('20 to 1')).toBe('20 to 1 goes backward.');
    expect(errorOf('1 to 20 maybe')).toBe('The app cannot read “maybe”.');
    expect(errorOf('1 to 999999')).toBe('Enter numbers from 1 to 10000.');
    expect(errorOf('1 to 9999')).toBe('A log has at most 200 exercises.');
  });
});
