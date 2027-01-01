import { expect, test } from 'vitest';
import { animeAddress, animeRequest, episodesText, hasAnimeFilters, readAnimeFilters, withAnimeValue } from './animeFilters';

const read = (address: string) => readAnimeFilters(new URLSearchParams(address));

test('keeps all filters in the address', () => {
  const address =
    'types=anime&q=neko&tags=Drama|Time Travel&not-tags=Horror&studios=ast5%3ANeko Studio&not-studios=ast6%3AInu' +
    '&format=tv%2Cova&episodes=short&season=fall&source=light-novel&levels=expert&from=2010&to=2012&age=adult&sort=rated';
  const filters = read(address);
  expect(read(animeAddress(filters).toString())).toEqual(filters);
  expect(filters.values.studios[0]).toEqual({ value: { id: 'ast5', name: 'Neko Studio' }, isWanted: true });
  expect(animeRequest(filters, 'ja')).toEqual({
    q: 'neko', tags: 'Drama|Time Travel', 'not-tags': 'Horror', studios: 'ast5', 'not-studios': 'ast6', format: 'tv,ova',
    episodes: 'short', season: 'fall', source: 'light-novel', levels: 'expert', from: '2010', to: '2012', age: 'adult',
    sort: 'rated', language: 'ja',
  });
});

test('reads the links of other pages', () => {
  const filters = read('types=anime&genres=Drama&tags=Cats&year=2012&adult=true');
  expect(animeRequest(filters)).toEqual({ tags: 'Drama|Cats', from: '2012', to: '2012', age: 'adult' });
});

test('ignores values that it does not know', () => {
  expect(hasAnimeFilters(read('types=anime&format=x&season=x&sort=relevance&from=1'))).toBe(false);
});

test('takes off a value', () => {
  const filters = read('tags=Drama|Cats');
  expect(withAnimeValue(filters, 'tags', { name: 'drama' }).values.tags).toHaveLength(1);
});

test('shows the number of episodes', () => {
  expect([{ episodes: 12 }, { episodes: 1 }, { episodes: null }, {}].map(episodesText)).toEqual(['12 episodes', '1 episode', null, null]);
});
