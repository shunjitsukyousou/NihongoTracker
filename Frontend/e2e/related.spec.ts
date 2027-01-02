import { addLog, expect, test } from './test';

const card = (contentId: string, name: string, more: object) => ({
  contentId, type: 'anime', title: { contentTitleNative: name }, contentImage: null, coverImage: null,
  isAdult: false, isAdultImage: false, ...more,
});

test('shows the relations and recommendations of a title', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '1', mediaData: { contentTitleNative: '猫物語' } });
  // The chart needs a second day, and only a short title starts with the line that zooms.
  const before2Days = new Date(Date.now() - 2 * 86_400_000).toISOString();
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '1', date: before2Days });
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '2', mediaData: { contentTitleNative: '犬物語' } });

  await page.route('**/api/media/anime/1/related', (route) =>
    route.fulfill({ status: 502, json: { code: 'media.sourceUnavailable', message: 'A media source did not answer' } }));
  await page.goto('/anime/1');
  await expect(page.getByRole('region', { name: 'Related titles' }).getByRole('alert')).toContainText('did not answer');

  const facts = {
    score: 82, votes: null, format: 'tv', status: 'finished', season: 'summer', year: 2020, source: 'manga', minutes: null,
    genres: ['Drama'], tags: Array.from({ length: 12 }, (_, index) => `Tag ${index + 1}`),
    makers: [{ id: 'ast5', name: 'Neko Studio' }], writers: [], directors: [{ id: 'as6', name: 'Taro Neko' }, { id: 'as7', name: 'Inu' }],
    artists: Array.from({ length: 8 }, (_, index) => ({ id: `as${index + 20}`, name: `Artist ${index + 1}` })),
  };
  const votes = Array.from({ length: 14 }, (_, index) => card(`${index + 10}`, `推薦${index + 1}`, { votes: 1500 - index }));
  await page.route('**/api/media/anime/1/related', (route) =>
    route.fulfill({ json: { facts, relations: [card('2', '犬物語', { relation: 'sequel' })], recommendations: votes } }));
  await page.route('**/api/media/anime/2/related', (route) =>
    route.fulfill({ json: { facts: null, relations: [], recommendations: [] } }));
  await page.getByRole('region', { name: 'Related titles' }).getByRole('button', { name: 'Try again' }).click();

  const recommendations = page.getByRole('region', { name: 'Recommendations' });
  await expect(recommendations.getByRole('link')).toHaveCount(8);
  await expect(recommendations.getByRole('link').first()).toContainText('1,500');
  await recommendations.getByRole('button', { name: 'Show all 14' }).click();
  await expect(recommendations.getByRole('link')).toHaveCount(14);

  const details = page.getByLabel('Details', { exact: true });
  for (const text of ['8.2 / 10', 'Summer 2020', 'Neko Studio']) await expect(details).toContainText(text);
  await expect(details.getByRole('link')).toHaveText(['2020', 'Neko Studio', 'Taro Neko', 'Inu', ...Array.from({ length: 6 }, (_, index) => `Artist ${index + 1}`)]);
  await details.getByRole('button', { name: 'and 2 more' }).click();
  await expect(details.getByRole('link', { name: 'Artist 8' })).toHaveAttribute('href', '/makers/as27');
  await expect(details.getByRole('link', { name: '2020' })).toHaveAttribute('href', '/browse?types=anime&year=2020');
  await expect(page.getByRole('list', { name: 'Genres' }).getByRole('link', { name: 'Drama' }))
    .toHaveAttribute('href', '/browse?types=anime&genres=Drama');
  const tags = page.getByRole('list', { name: 'Tags' }).getByRole('listitem');
  await expect(tags).toHaveCount(10);
  await page.getByRole('button', { name: 'Show all 12 tags' }).click();
  await expect(tags).toHaveCount(12);

  // Shift chooses tags, and the search needs all of them.
  await tags.filter({ hasText: /^Tag 2$/ }).getByRole('link').click({ modifiers: ['Shift'] });
  await tags.filter({ hasText: /^Tag 12$/ }).getByRole('link').click({ modifiers: ['Shift'] });
  const isSearch = (url: string) => url.includes('/api/media/browse/anilist/anime?');
  const asked = page.waitForRequest((sent) => isSearch(sent.url()));
  await page.getByRole('link', { name: 'Search 2 tags' }).click();
  expect(new URL((await asked).url()).searchParams.get('tags')).toBe('Tag 2|Tag 12');
  await page.getByRole('button', { name: 'Remove Tag 2', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Filters', exact: true }).getByRole('listitem')).toHaveText(['Tag 12']);
  await page.goBack();
  await tags.filter({ hasText: /^Tag 3$/ }).getByRole('link').click();
  await expect(page).toHaveURL(/types=anime&tags=Tag\+3$/);
  const askedAdult = page.waitForRequest((sent) => isSearch(sent.url()) && sent.url().includes('age=adult'));
  await page.getByRole('checkbox', { name: 'Adult titles only' }).check();
  await askedAdult;
  await expect(page).toHaveURL(/types=anime&tags=Tag\+3&age=adult$/);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByRole('checkbox', { name: 'Adult titles only' })).not.toBeChecked();
  await page.goBack();

  // The wheel scrolls the page over the chart until the chart has the focus.
  const chart = page.locator('canvas').first();
  await chart.scrollIntoViewIfNeeded();
  await chart.hover();
  const scrolled = () => page.evaluate(() => window.scrollY);
  const before = await scrolled();
  await page.mouse.wheel(0, 100);
  await expect.poll(scrolled).toBeGreaterThan(before);
  await chart.click();
  await expect(chart).toBeFocused();
  const focused = await scrolled();
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(300);
  expect(await scrolled()).toBe(focused);

  // The related titles come before the activity of the owner.
  const related = (await page.getByRole('region', { name: 'Recommendations' }).boundingBox())!;
  const activity = (await page.getByRole('heading', { name: 'Activity Chart' }).boundingBox())!;
  expect(related.y + related.height).toBeLessThanOrEqual(activity.y);

  const sequel = page.getByRole('region', { name: 'Relations' }).getByRole('link', { name: '犬物語' });
  await expect(sequel).toContainText('Sequel');
  await sequel.click();
  await expect(page).toHaveURL(/\/anime\/2$/);
  await expect(page.getByRole('heading', { name: '犬物語' }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Relations' })).toHaveCount(0);
});

test('opens the other works of a director', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '1', mediaData: { contentTitleNative: '猫物語' } });
  await addLog(request, { type: 'manga', pages: 20, mediaId: '2', mediaData: { contentTitleNative: '犬物語' } });
  const facts = {
    score: null, votes: null, format: 'ova', status: null, season: null, year: null, source: 'manga', minutes: null,
    genres: [], tags: [], makers: [], writers: [], directors: [{ id: 'as6', name: 'Taro Neko' }],
  };
  await page.route('**/api/media/anime/1/related', (route) =>
    route.fulfill({ json: { facts, relations: [card('2', '犬物語', { type: 'manga', relation: 'source' })], recommendations: [] } }));
  const work = (id: string, name: string, role: string) => card(id, name, { year: 2020, roles: [role] });
  await page.route('**/api/makers/as6?page=*', (route) => {
    const isFirst = new URL(route.request().url()).searchParams.get('page') === '1';
    const titles = isFirst ? [work('1', '猫物語', 'Director'), work('3', '鳥物語', 'Storyboard')] : [work('3', '鳥物語', 'Script')];
    return route.fulfill({ json: { name: 'Taro Neko', original: '猫太郎', roles: ['Director'], titles, hasMore: isFirst } });
  });

  await page.goto('/anime/1');
  const details = page.getByLabel('Details', { exact: true });
  await expect(details.getByRole('link', { name: 'Manga' })).toHaveAttribute('href', '/manga/2');
  await details.getByRole('link', { name: 'Taro Neko' }).click();
  await expect(page.getByRole('heading', { name: '猫太郎' })).toBeVisible();
  await expect(page).toHaveTitle(/^猫太郎/);
  await expect(page.getByRole('link', { name: 'AniList' })).toHaveAttribute('href', 'https://anilist.co/staff/6');
  // The second page has another role of the same title.
  const works = page.getByRole('list', { name: 'Titles' }).getByRole('listitem');
  await expect(works).toHaveCount(2);
  await expect(works.nth(1)).toContainText('Storyboard, Script');
  await works.first().getByRole('link').click();
  await expect(page).toHaveURL(/\/anime\/1$/);

  // Without internet, the page says it and offers another try.
  await page.goto('/makers/p1');
  await expect(page.getByRole('alert')).toContainText('did not answer');
});
