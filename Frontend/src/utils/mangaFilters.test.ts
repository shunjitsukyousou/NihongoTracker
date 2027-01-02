import { expect, test } from 'vitest';
import { hasMangaFilters, mangaAddress, mangaRequest, readMangaFilters, volumesText } from './mangaFilters';

const read = (address: string) => readMangaFilters(new URLSearchParams(address));

test('keeps all filters in the address', () => {
  const address =
    'types=light-novel&q=neko&tags=Drama&not-tags=Horror&authors=as7%3A猫太郎&not-authors=as8%3AInu&status=finished%2Congoing' +
    '&volumes=long&levels=beginner&from=2010&to=2012&age=adult&sort=newest';
  const filters = read(address);
  const written = mangaAddress('light-novel', filters);
  expect(written.get('types')).toBe('light-novel');
  expect(read(written.toString())).toEqual(filters);
  expect(mangaRequest(filters, 'zh')).toEqual({
    q: 'neko', tags: 'Drama', 'not-tags': 'Horror', authors: 'as7', 'not-authors': 'as8', status: 'finished,ongoing',
    volumes: 'long', levels: 'beginner', from: '2010', to: '2012', age: 'adult', sort: 'newest', language: 'zh',
  });
});

test('reads the links of other pages, and ignores unknown values', () => {
  expect(mangaRequest(read('types=manga&genres=Drama&year=2012'))).toEqual({ tags: 'Drama', from: '2012', to: '2012' });
  expect(hasMangaFilters(read('types=manga&status=x&volumes=x&sort=relevance'))).toBe(false);
});

test('shows the number of volumes', () => {
  expect([{ volumes: 27 }, { volumes: 1 }, { volumes: null, isOngoing: true }, {}].map(volumesText))
    .toEqual(['27 volumes', '1 volume', 'Ongoing', null]);
});
