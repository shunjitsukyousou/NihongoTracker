import { addLog, expect, test } from './test';

const COVER = 'https://s4.anilist.co/cover.png';
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('shows the kept cover without internet', async ({ page, request }) => {
  await addLog(request, {
    type: 'anime', episodes: 1, mediaId: '1',
    mediaData: { contentTitleNative: '猫物語', contentImage: COVER },
  });
  await page.route('https://s4.anilist.co/**', (route) => route.abort());
  const cover = page.getByRole('img', { name: '猫物語' }).first();

  // The server has no copy yet, so the page hides the broken picture as before.
  await page.goto('/anime/1/learner');
  await expect(page.getByRole('heading', { name: '猫物語' }).first()).toBeVisible();
  await expect(page.locator(`img[src*="kept-cover"]`).first()).toBeHidden();

  await page.route('**/api/media/utils/kept-cover?*', (route) => {
    expect(new URL(route.request().url()).searchParams.get('url')).toBe(COVER);
    return route.fulfill({ contentType: 'image/png', body: PIXEL });
  });
  await page.reload();
  await expect(cover).toBeVisible();
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);

  await page.goto('/check-up');
  await expect(page.locator('section li').filter({ hasText: 'Covers without internet' })).toContainText('0 of 1 cover');
});
