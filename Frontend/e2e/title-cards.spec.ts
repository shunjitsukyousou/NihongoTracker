import { addLog, expect, test } from './test';

const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const card = (contentId: string, name: string, more = {}) => ({
  contentId, type: 'vn', title: { contentTitleNative: name }, contentImage: IMAGE, coverImage: null, isAdult: true, isAdultImage: false, ...more,
});
const ITEMS = [card('v1', '長い話'), card('v2', '大人の話', { isAdultImage: true }), card('v3', '無題', { contentImage: null })];

test('shows the same card in Browse, the recommendations, and the related titles', async ({ page, request }) => {
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData: { contentTitleNative: '長い話' }, chars: 3000, time: 20 });
  // The tests have no internet, so the sources know no titles.
  const answer = (path: string, json: unknown) => page.route(`**/api/${path}`, (route) => route.fulfill({ json }));
  const browse = { jitenDifficulty: 2.5, genres: [], year: 2010, readers: 0, rating: 8.1 };
  await answer('media/browse/vns?*', { items: ITEMS.map((item) => ({ ...item, ...browse })), page: 1, hasMore: false });
  const level = { category: 'reading', hasHistory: true, comfortJiten: 2, minJiten: 1, maxJiten: 3, canFilter: true };
  await answer('media-recommendations/level?*', {
    ...level, items: ITEMS.map((item) => ({ ...item, jitenDifficulty: 2.5, fit: 'challenge', bonusPercent: 12 })),
  });
  const taste = { votes: 100, rating: 81, match: 93, reasons: [{ kind: 'writer', name: '作者' }] };
  await answer('media-recommendations/taste?*', { basedOn: 3, availableGenres: [], items: ITEMS.map((item) => ({ ...item, ...taste })) });
  await answer('media/vn/v1/related', { facts: null, relations: ITEMS.map((item) => ({ ...item, relation: 'sequel' })), recommendations: [] });

  const pages: [string, RegExp][] = [
    ['/browse?types=vn&sort=popular', /^Jiten 2\.5長い話Visual Novel · 20108\.1$/],
    ['/recommendations', /^Jiten 2\.5長い話Small challenge\+12% XPVisual Novel$/],
    ['/recommendations?tab=taste', /^93% match長い話8\.1Writer: 作者$/],
    ['/vn/v1', /^長い話SequelVisual Novel$/],
  ];
  for (const [path, text] of pages) {
    await page.goto(path);
    const link = (name: string) => page.getByRole('main').or(page.locator('#root')).first().getByRole('link', { name });
    const first = link('長い話').filter({ hasText: text });
    await expect(first, path).toHaveCount(1);
    await expect(first.getByRole('img', { name: 'In progress' }), path).toBeVisible();
    await expect(first.locator('img.blur-md'), path).toHaveCount(0);
    await expect(link('大人の話').locator('img.blur-md'), path).toHaveCount(1);
    // A title without a cover shows the icon of its type.
    await expect(link('無題').locator('img'), path).toHaveCount(0);
    await expect(link('無題').locator('svg').first(), path).toBeVisible();
  }

  // The button on a card does not open the title.
  await page.goto('/recommendations');
  const hidden = page.waitForRequest((sent) => sent.url().endsWith('/level/dismissals') && sent.method() === 'POST');
  await page.getByRole('button', { name: 'Hide this title' }).first().click();
  expect((await hidden).postDataJSON()).toMatchObject({ mediaId: 'v1' });
  await expect(page).toHaveURL(/\/recommendations$/);
});
