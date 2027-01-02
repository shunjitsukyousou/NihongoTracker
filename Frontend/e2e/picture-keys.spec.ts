import type { Page } from '@playwright/test';
import { expect, test } from './test';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function addOwnVn(page: Page) {
  const answer = await page.request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } });
  return (await answer.json()).contentId as string;
}

test('goes through the screenshots of a title with the arrow keys', async ({ page }) => {
  const contentId = await addOwnVn(page);
  // Only VNDB gives screenshots, and the test has no internet.
  const url = `data:image/png;base64,${PIXEL.toString('base64')}`;
  const screenshots = [1, 2, 3].map((id) => ({ url: `${url}#${id}`, thumbnailUrl: url, isAdult: false }));
  await page.route(new RegExp(`/api/media/vn/${contentId}(\\?|$)`), async (route) => {
    const media = await (await route.fetch()).json();
    await route.fulfill({ json: { ...media, screenshots } });
  });
  await page.goto(`/vn/${contentId}`);
  await page.getByRole('button', { name: 'Open screenshot 1' }).click();
  const titleOf = (place: number) => page.getByRole('heading', { name: `Screenshot ${place} of 3` });
  await page.keyboard.press('ArrowRight');
  await expect(titleOf(2)).toBeVisible();
  // The keys also work after a click on the picture.
  await page.getByRole('dialog').locator('img').click();
  await page.keyboard.press('ArrowLeft');
  await expect(titleOf(1)).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(titleOf(3)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(titleOf(3)).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('keeps the picture below the question before its delete', async ({ page }) => {
  const pictures = ['20', '21'].map((hour) => ({ name: `2026-12-26-${hour}0000-000.jpg`, at: `2026-12-26T${hour}:00:00.000Z` }));
  await page.route('**/api/game-pictures/**', (route) =>
    route.request().url().endsWith('.jpg') ? route.fulfill({ contentType: 'image/png', body: PIXEL }) : route.fulfill({ json: pictures })
  );
  await page.goto(`/vn/${await addOwnVn(page)}`);
  await page.getByRole('button', { name: /^Open the picture/ }).first().click();
  const shown = page.locator('dialog[open] img');
  await expect(shown).toHaveAttribute('src', /-200000-/);
  await page.keyboard.press('ArrowRight');
  await expect(shown).toHaveAttribute('src', /-210000-/);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const question = page.getByText('It cannot come back');
  await expect(question).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(shown).toHaveAttribute('src', /-210000-/);
});
