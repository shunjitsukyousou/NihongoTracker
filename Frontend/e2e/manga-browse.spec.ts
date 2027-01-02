import { expect, test } from './test';

const book = (contentId: string, name: string, more: object) => ({
  contentId, type: 'manga', title: { contentTitleNative: name }, contentImage: null, coverImage: null, isAdult: false,
  isAdultImage: false, jitenDifficulty: 2.5, genres: ['Drama'], year: 2018, readers: 0, rating: 4.2, ...more,
});

test('searches manga and light novels', async ({ page }) => {
  const asked: URL[] = [];
  await page.route(/\/api\/media\/browse\/anilist\/(manga|light-novel)\?/, (route) => {
    asked.push(new URL(route.request().url()));
    const items = [book('1', '猫の漫画', { volumes: 27, isOngoing: false }), book('2', '犬の漫画', { volumes: null, isOngoing: true })];
    return route.fulfill({ json: { page: 1, hasMore: false, items } });
  });
  await page.route(/\/api\/media\/browse\/anilist\/.*\/options\?.*q=/, (route) => {
    const isAuthor = new URL(route.request().url()).searchParams.get('kind') === 'makers';
    return route.fulfill({ json: { items: isAuthor ? [{ id: 'as7', name: '猫太郎', group: null }] : [] } });
  });
  const last = () => Object.fromEntries(asked[asked.length - 1].searchParams);

  await page.goto('/browse?types=manga');
  await page.getByRole('button', { name: 'Ongoing' }).click();
  const results = page.getByRole('region', { name: 'Results' });
  await expect(results.getByRole('link').first()).toContainText('27 volumes');
  await expect(results.getByRole('link').nth(1)).toContainText('Ongoing');
  await page.getByRole('button', { name: 'Author', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find an author' }).fill('neko');
  await page.getByRole('button', { name: 'Include 猫太郎' }).click();
  await page.getByRole('button', { name: '11 to 30' }).click();
  await expect.poll(last).toMatchObject({ status: 'ongoing', authors: 'as7', volumes: 'middle' });
  const filters = page.getByRole('list', { name: 'Filters', exact: true });
  await expect(filters.getByRole('listitem')).toHaveText(['猫太郎', 'Ongoing', '11 to 30 volumes']);

  // Each of the two types has filters of its own.
  await page.getByRole('button', { name: 'Light Novels' }).click();
  await expect(page).toHaveURL(/types=light-novel$/);
  await expect(filters).toHaveCount(0);
  await page.getByRole('button', { name: 'Beginner' }).click();
  await expect.poll(() => asked[asked.length - 1].pathname).toContain('light-novel');
  expect(last()).toMatchObject({ levels: 'beginner' });
  await page.getByRole('button', { name: 'Manga', exact: true }).click();
  await expect(filters.getByRole('listitem')).toHaveCount(3);
});

test('fits the filters of manga in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/browse?types=manga');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Volumes' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
