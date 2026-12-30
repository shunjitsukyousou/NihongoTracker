import { describe, expect, it } from 'vitest';
import { isCardRight, isRight, romajiToKana } from './answers';

describe('Japanese answers', () => {
  it.each([
    ['tenki', 'てんき'],
    ['shinbun', 'しんぶん'],
    ['shimbun', 'しんぶん'],
    ['onna', 'おんな'],
    ['onnna', 'おんな'],
    ['minna', 'みんな'],
    ['hon', 'ほん'],
    ['honn', 'ほん'],
    ["kon'ya", 'こんや'],
    ['konnya', 'こんにゃ'],
    ['gakkou', 'がっこう'],
    ['matcha', 'まっちゃ'],
    ['zasshi', 'ざっし'],
    ['ko-hi-', 'こーひー'],
    ['jitensha', 'じてんしゃ'],
    ['densya', 'でんしゃ'],
  ])('reads %s as %s', (romaji, kana) => {
    expect(romajiToKana(romaji)).toBe(kana);
  });

  it('takes kana of each kind and romaji', () => {
    for (const typed of ['えき', 'エキ', 'eki', ' EKI ', 'ｴｷ']) expect(isRight(typed, ['えき'], 'ja')).toBe(true);
    expect(isRight('コーヒー', ['コーヒー'], 'ja')).toBe(true);
    expect(isRight('のち', ['あと', 'のち'], 'ja')).toBe(true);
    expect(isRight('えぎ', ['えき'], 'ja')).toBe(false);
    expect(isRight('えk', ['えき'], 'ja')).toBe(false);
  });

  it('does not read a meaning as kana', () => {
    expect(isRight('Station', ['station'], 'ja')).toBe(true);
    expect(isRight('si', ['shi'], 'ja')).toBe(false);
  });
});

describe('Chinese answers', () => {
  it('takes tone marks and numbers', () => {
    for (const typed of ['dìtiě', 'di4tie3', 'dì tiě', 'Di4 Tie3']) expect(isRight(typed, ['dìtiě'], 'zh')).toBe(true);
    for (const typed of ['ditie', 'dítiě', 'di3tie4']) expect(isRight(typed, ['dìtiě'], 'zh')).toBe(false);
    expect(isRight('nv3', ['nǚ'], 'zh')).toBe(true);
    expect(isRight('nu3', ['nǚ'], 'zh')).toBe(false);
    expect(isRight('peng2you5', ['péngyou'], 'zh')).toBe(true);
    expect(isRight('èr', ['er4'], 'zh')).toBe(true);
  });

  it('compares characters as they are', () => {
    expect(isRight('地铁', ['地铁'], 'zh')).toBe(true);
    expect(isRight('地', ['地铁'], 'zh')).toBe(false);
  });
});

describe('STEM answers', () => {
  it.each([
    ['0.5', '1/2'],
    ['.5', '0.50'],
    ['-1', '−1'],
    ['1,000', '1000'],
    ['6.02e23', '6.02E23'],
    ['2/4', '1/2'],
    ['0', '0'],
    ['x^2', 'x²'],
    ['2 pi', '2π'],
    ['power rule', 'Power rule'],
    ['sqrt(3)/2', '$\\frac{\\sqrt{3}}{2}$'],
    ['0.5', '$\\frac{1}{2}$'],
    ['a² + b²', '$a^2 + b^2$'],
    ['\\frac{1}{2}', '$\\frac{1}{2}$'],
    ['$x^2$', 'x²'],
    ['50%', '1/2'],
    ['0.5', '50%'],
    ['1 1/2', '3/2'],
    ['-1 1/2', '-1.5'],
    ['3/2', '$1\\frac{1}{2}$'],
    ['3x10^-5', '3×10⁻⁵'],
    ['60度', '$60^\\circ$'],
  ])('takes %s for %s', (typed, answer) => {
    expect(isRight(typed, [answer], 'stem')).toBe(true);
  });

  it.each([
    ['0.33', '1/3'],
    ['103', '10^3'],
    ['x2', 'x²'],
    ['1/0', '1'],
    ['CO', 'Co'],
    ['pa', 'Pa'],
    ['a+b/2', '$\\frac{a+b}{2}$'],
    ['V', '$v$'],
    ['1 1/2', '1/2'],
    ['1 1/2', '11/2'],
    ['11/2', '1 1/2'],
    ['1 3/2', '13/2'],
    ['50%', '3/2'],
    ['50%', '50'],
    ['50', '50%'],
    ['3×10⁵', '3×10⁻⁵'],
  ])('does not take %s for %s', (typed, answer) => {
    expect(isRight(typed, [answer], 'stem')).toBe(false);
  });
});

it('ignores the letter case and spaces in other languages', () => {
  expect(isRight(' Guten  Tag', ['guten Tag'], 'de')).toBe(true);
  expect(isRight('esta', ['está'], 'es')).toBe(false);
});

it('takes the name of the unknown only for a generated problem', () => {
  const card = { question: '$x+3=10$', answers: ['$7$'], note: '' };
  expect(isCardRight('x = 7', { ...card, generated: true }, 'stem')).toBe(true);
  expect(isCardRight('ｘ＝７', { ...card, generated: true }, 'stem')).toBe(true);
  expect(isCardRight('x = 8', { ...card, generated: true }, 'stem')).toBe(false);
  expect(isCardRight('x = 7', card, 'stem')).toBe(false);
});

it('takes capital and small letters for the names of points in a generated problem', () => {
  const card = { question: '', answers: ['AC'], note: '', generated: true };
  expect(isCardRight('AC', card, 'stem')).toBe(true);
  expect(isCardRight('ac', card, 'stem')).toBe(true);
  expect(isCardRight('CA', card, 'stem')).toBe(false);
  expect(isCardRight('ac', { ...card, generated: undefined }, 'stem')).toBe(false);
});
