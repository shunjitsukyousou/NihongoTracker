import { choose, expect, test } from './test';

const vn = (contentId: string, name: string, more: object = {}) => ({
  contentId, type: 'vn', title: { contentTitleNative: name }, contentImage: null, coverImage: null, isAdult: false,
  isAdultImage: false, jitenDifficulty: 2.5, genres: [], year: 2018, readers: 0, rating: 4.2, minutes: 2400, length: 4, ...more,
});

test('searches visual novels by their tags', async ({ page }) => {
  const asked: URLSearchParams[] = [];
  await page.route('**/api/media/browse/vns?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    asked.push(params);
    const isFirst = params.get('page') === '1';
    const items = isFirst ? [vn('v1', '猫物語'), vn('v2', '犬物語', { jitenDifficulty: null })] : [vn('v3', '鳥物語')];
    return route.fulfill({ json: { page: Number(params.get('page')), hasMore: isFirst, items } });
  });
  await page.route('**/api/media/browse/vns/options?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const all: Record<string, object[]> = {
      tags: [{ id: 'g1', name: 'Drama', group: null }, { id: 'g2', name: 'Horror', group: null }, { id: 'g3', name: 'Time Travel', group: null }],
      developers: [{ id: 'p1', name: '猫ソフト', group: null }],
      traits: [{ id: 'i1', name: 'Tsundere', group: 'Personality' }],
    };
    const q = (params.get('q') ?? '').toLowerCase();
    const items = (all[params.get('kind')!] ?? []).filter((item) => (item as { name: string }).name.toLowerCase().includes(q));
    return route.fulfill({ json: { items } });
  });
  const last = () => Object.fromEntries(asked[asked.length - 1]);

  await page.goto('/browse');
  await expect(page.getByRole('group', { name: 'Type' }).getByRole('button')).toHaveText([
    'Visual Novels', 'Anime', 'Manga', 'Light Novels',
  ]);
  const filters = page.getByRole('list', { name: 'Filters', exact: true });
  await expect(filters.getByRole('listitem')).toHaveText(['Fully voiced']);
  expect(asked, 'the page first shows the popular titles of the catalogue').toEqual([]);

  await page.getByRole('button', { name: 'Include Drama' }).click();
  const results = page.getByRole('region', { name: 'Results' });
  await expect(results.getByRole('link')).toHaveCount(3);
  await expect(results.getByRole('link').first()).toContainText('40 h');
  await expect(results).toContainText('3 titles');
  await page.getByRole('button', { name: 'Exclude Horror' }).click();
  await expect(filters.getByRole('listitem')).toHaveText(['Drama', 'Not Horror', 'Fully voiced']);
  await expect.poll(last).toMatchObject({ tags: 'g1', 'not-tags': 'g2', voiced: 'full' });

  // A text offers its tags, and a press on one replaces the text.
  await page.getByRole('searchbox', { name: 'Search' }).fill('time');
  await expect.poll(last).toMatchObject({ q: 'time' });
  await page.getByRole('list', { name: 'Filters for this text' }).getByRole('button', { name: 'Time Travel' }).click();
  await expect.poll(last).toMatchObject({ tags: 'g1|g3' });
  expect(last()).not.toHaveProperty('q');
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('');

  await page.getByRole('button', { name: '30 to 50 h' }).click();
  await page.getByRole('button', { name: 'Intermediate' }).click();
  await page.getByRole('textbox', { name: 'From year' }).fill('2010');
  await page.getByRole('button', { name: 'Character traits' }).click();
  await page.getByRole('button', { name: 'Exclude Tsundere' }).click();
  await choose(page, 'Sort', 'Newest');
  await expect.poll(last).toMatchObject({ length: '4', levels: 'intermediate', from: '2010', 'not-traits': 'i1', sort: 'newest' });
  await filters.getByRole('button', { name: 'Not Horror', exact: true }).click();
  await expect.poll(last).toMatchObject({ tags: 'g1|g3|g2' });

  // A reload and another tab keep the filters.
  await page.reload();
  await expect(filters.getByRole('listitem').first()).toHaveText('Drama');
  await expect(page.getByRole('textbox', { name: 'From year' })).toHaveValue('2010');
  await page.getByRole('button', { name: 'Anime', exact: true }).click();
  await expect(page).toHaveURL(/types=anime$/);
  await page.getByRole('button', { name: 'Visual Novels' }).click();
  await expect(filters.getByRole('listitem').first()).toHaveText('Drama');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(filters).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).search).toBe('?types=vn&sort=newest&voiced=any');
});

test('shows a failed search of visual novels in the page', async ({ page }) => {
  await page.goto('/browse?types=vn&tags=Drama');
  await expect(page.getByRole('region', { name: 'Results' }).getByRole('alert')).toContainText('did not answer', { timeout: 20_000 });
});

test('fits the filters of visual novels in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/browse?types=vn');
  await expect(page.getByRole('button', { name: 'Length' })).toBeHidden();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Length' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
