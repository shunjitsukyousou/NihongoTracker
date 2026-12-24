import { addLog, expect, test } from './test';

const card = (contentId: string, name: string, more: object) => ({
  contentId, type: 'anime', title: { contentTitleNative: name }, contentImage: null, coverImage: null,
  isAdult: false, isAdultImage: false, ...more,
});

test('shows the relations and recommendations of a title', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '1', mediaData: { contentTitleNative: '猫物語' } });
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '2', mediaData: { contentTitleNative: '犬物語' } });

  await page.route('**/api/media/anime/1/related', (route) =>
    route.fulfill({ status: 502, json: { code: 'media.sourceUnavailable', message: 'A media source did not answer' } }));
  await page.goto('/anime/1');
  await expect(page.getByRole('region', { name: 'Related titles' }).getByRole('alert')).toContainText('did not answer');

  const votes = Array.from({ length: 14 }, (_, index) => card(`${index + 10}`, `推薦${index + 1}`, { votes: 1500 - index }));
  await page.route('**/api/media/anime/1/related', (route) =>
    route.fulfill({ json: { relations: [card('2', '犬物語', { relation: 'sequel' })], recommendations: votes } }));
  await page.route('**/api/media/anime/2/related', (route) =>
    route.fulfill({ json: { relations: [], recommendations: [] } }));
  await page.getByRole('region', { name: 'Related titles' }).getByRole('button', { name: 'Try again' }).click();

  const recommendations = page.getByRole('region', { name: 'Recommendations' });
  await expect(recommendations.getByRole('link')).toHaveCount(12);
  await expect(recommendations.getByRole('link').first()).toContainText('1,500');
  await recommendations.getByRole('button', { name: 'Show all 14' }).click();
  await expect(recommendations.getByRole('link')).toHaveCount(14);

  const sequel = page.getByRole('region', { name: 'Relations' }).getByRole('link', { name: '犬物語' });
  await expect(sequel).toContainText('Sequel');
  await sequel.click();
  await expect(page).toHaveURL(/\/anime\/2$/);
  await expect(page.getByRole('heading', { name: '犬物語' }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Relations' })).toHaveCount(0);
});
