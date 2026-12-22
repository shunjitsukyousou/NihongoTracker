import { expect, test } from './test';

test('says when the sources of a search do not answer', async ({ page }) => {
  await page.goto('/');
  const search = page.getByPlaceholder('Search media...');
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  // The server of the tests has no internet.
  await search.fill('zelda');
  await expect(page.getByRole('alert')).toContainText('did not answer');
  await expect(page.getByText('No results found')).toHaveCount(0);

  await page.route('**/api/media/multi-search?*', (route) =>
    route.fulfill({
      headers: { 'x-failed-sources': 'IGDB' },
      json: [{ contentId: 'v1', type: 'vn', title: { contentTitleNative: 'ゼルダ' } }],
    }));
  await search.fill('zelda 2');
  await expect(page.getByText('ゼルダ')).toBeVisible();
  await expect(page.getByText('IGDB did not answer, so titles can be missing.')).toBeVisible();
});
