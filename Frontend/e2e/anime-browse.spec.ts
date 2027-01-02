import { choose, expect, test } from './test';

const anime = (contentId: string, name: string) => ({
  contentId, type: 'anime', title: { contentTitleNative: name }, contentImage: null, coverImage: null, isAdult: false,
  isAdultImage: false, jitenDifficulty: 2.5, genres: ['Drama'], year: 2018, readers: 0, rating: 4.2, episodes: 12,
});

test('searches anime by genre, tag, and studio', async ({ page }) => {
  const asked: URLSearchParams[] = [];
  await page.route('**/api/media/browse/anilist/anime?*', (route) => {
    asked.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { page: 1, hasMore: false, items: [anime('1', '猫物語'), anime('3', '犬物語')] } });
  });
  // The server knows the genres, and it asks AniList for the other values.
  await page.route(/\/api\/media\/browse\/anilist\/anime\/options\?.*q=/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    const isStudio = params.get('kind') === 'makers';
    const item = isStudio ? { id: 'ast5', name: 'Neko Studio', group: null } : { id: null, name: 'Time Travel', group: null };
    const fits = item.name.toLowerCase().includes(params.get('q')!.toLowerCase());
    return route.fulfill({ json: { items: fits ? [item] : [] } });
  });
  const last = () => Object.fromEntries(asked[asked.length - 1]);

  await page.goto('/browse?types=anime');
  const filters = page.getByRole('list', { name: 'Filters', exact: true });
  await page.getByRole('button', { name: 'Show all 18' }).click();
  await page.getByRole('button', { name: 'Exclude Horror' }).click();
  expect(last()).toMatchObject({ 'not-tags': 'Horror' });
  const results = page.getByRole('region', { name: 'Results' });
  await expect(results.getByRole('link').first()).toContainText('12 episodes');

  await page.getByRole('searchbox', { name: 'Search' }).fill('time');
  await page.getByRole('list', { name: 'Filters for this text' }).getByRole('button', { name: 'Time Travel' }).click();
  await expect.poll(last).toMatchObject({ tags: 'Time Travel' });
  expect(last()).not.toHaveProperty('q');

  await page.getByRole('button', { name: 'Up to 13' }).click();
  await page.getByRole('button', { name: 'Fall', exact: true }).click();
  await page.getByRole('button', { name: 'Winter' }).click();
  await page.getByRole('button', { name: 'Adapted from' }).click();
  await page.getByRole('button', { name: 'Light novel', exact: true }).click();
  await page.getByRole('button', { name: 'Studio', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find a studio' }).fill('neko');
  await page.getByRole('button', { name: 'Include Neko Studio' }).click();
  await choose(page, 'Sort', 'Top rated');
  await expect.poll(last).toMatchObject({
    episodes: 'short', season: 'winter', source: 'light-novel', studios: 'ast5', sort: 'rated',
  });
  await expect(filters.getByRole('listitem')).toHaveText([
    'Time Travel', 'Not Horror', 'Neko Studio', 'Up to 13 episodes', 'Winter', 'From a light novel',
  ]);
  await page.reload();
  await expect(filters.getByRole('listitem')).toHaveCount(6);
});

test('fits the filters of anime in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/browse?types=anime');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Episodes' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
