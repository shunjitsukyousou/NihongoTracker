import { expect, it } from 'vitest';
import { splitBold, withoutBold } from './cardText';

it('finds the bold words', () => {
  expect(splitBold('この地区は住宅が**密集**している。')).toEqual([
    { text: 'この地区は住宅が', isBold: false }, { text: '密集', isBold: true }, { text: 'している。', isBold: false },
  ]);
  expect(splitBold('**1**: a, **2**')).toEqual([
    { text: '1', isBold: true }, { text: ': a, ', isBold: false }, { text: '2', isBold: true },
  ]);
  expect(withoutBold('①**不思議**とは')).toBe('①不思議とは');
});

it('leaves the powers of a formula', () => {
  for (const text of ['x**2 + y**2', '2**3**2', '(a+b)**2 = c**2', '** a **', '****']) expect(withoutBold(text)).toBe(text);
});
