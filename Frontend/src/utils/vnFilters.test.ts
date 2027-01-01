import { expect, test } from 'vitest';
import { hasVnFilters, readVnFilters, vnAddress, vnLength, vnRequest, withoutVnFilters, withValue } from './vnFilters';

const read = (address: string) => readVnFilters(new URLSearchParams(address));

test('keeps all filters in the address', () => {
  const address =
    'types=vn&q=neko&tags=g1%3ADrama&not-tags=g2%3ACats%2C+Dogs&developers=p1%3A猫ソフト&traits=i3%3ATsundere' +
    '&length=1%2C3&levels=expert&from=2010&to=2012&age=adult&sort=rated&voiced=full%2Cnone';
  const filters = read(address);
  expect(read(vnAddress(filters).toString())).toEqual(filters);
  expect(filters.values.tags).toEqual([
    { value: { id: 'g1', name: 'Drama' }, isWanted: true },
    { value: { id: 'g2', name: 'Cats, Dogs' }, isWanted: false },
  ]);
  expect(vnRequest(filters, 'ja')).toEqual({
    q: 'neko', tags: 'g1', 'not-tags': 'g2', developers: 'p1', traits: 'i3', length: '1,3', levels: 'expert',
    from: '2010', to: '2012', age: 'adult', sort: 'rated', voiced: 'full,none', language: 'ja',
  });
});

test('reads the links of other pages', () => {
  const filters = read('types=vn&genres=Drama&tags=Time Travel|Twins&year=2012&adult=true');
  expect(vnRequest(filters)).toEqual({
    tags: 'Drama|Time Travel|Twins', from: '2012', to: '2012', age: 'adult', voiced: 'full',
  });
  expect(vnAddress(filters).has('year')).toBe(false);
});

test('wants fully voiced VNs until the owner changes it', () => {
  expect(read('types=vn').voiced).toEqual(['full']);
  expect(read('types=vn&voiced=any').voiced).toEqual([]);
  expect(vnAddress(withoutVnFilters()).toString()).toBe('types=vn&voiced=any');
  expect(vnRequest(withoutVnFilters())).toEqual({});
});

test('shows the rows of popular titles only without a filter', () => {
  expect(['', 'voiced=any', 'voiced=none'].map((address) => hasVnFilters(read(address)))).toEqual([false, false, false]);
  expect(['voiced=full,none', 'tags=Drama', 'sort=popular', 'q=a'].map((address) => hasVnFilters(read(address))))
    .toEqual([true, true, true, true]);
});

test('ignores values that it does not know', () => {
  expect(vnRequest(read('from=12&to=abcd&levels=x&length=9&sort=relevance&age=x'))).toEqual({ voiced: 'full' });
});

test('chooses, changes, and takes off a value', () => {
  const drama = { id: 'g1', name: 'Drama' };
  const named = read('tags=drama|Cats');
  const excluded = withValue(named, 'tags', drama, false);
  expect(excluded.values.tags).toEqual([{ value: drama, isWanted: false }, { value: { name: 'Cats' }, isWanted: true }]);
  expect(withValue(excluded, 'tags', drama).values.tags).toHaveLength(1);
});

test('shows the length of a VN', () => {
  expect([{ minutes: 3000, length: 4 }, { minutes: 45 }, { minutes: null, length: 2 }, {}].map(vnLength))
    .toEqual(['50 h', '45 min', '2 to 10 h', null]);
});
