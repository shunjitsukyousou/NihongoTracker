import { expect, it } from 'vitest';
import { isLink, siteOf } from './readingLink';

it('knows a link from a name', () => {
  expect(isLink(' https://example.com/a?b=1 ')).toBe(true);
  for (const text of ['', 'example.com', 'ftp://example.com', 'https://', 'https://example.com の記事']) {
    expect(isLink(text)).toBe(false);
  }
});

it('takes the domain as the author', () => {
  expect(siteOf('https://www.example.com/a')).toBe('example.com');
  expect(siteOf('記事')).toBe('');
});
