import type { Page } from '@playwright/test';
import { expect, test } from './test';

/** Opens the log form with a number in one of its fields. */
async function fillCharacters(page: Page) {
  await page.goto('/log');
  await page.getByRole('button', { name: 'Manga', exact: true }).click();
  const characters = page.getByPlaceholder('Number of characters');
  await characters.fill('5242');
  return characters;
}

test('has no arrows in a number field', async ({ page }) => {
  const characters = await fillCharacters(page);
  // The browser puts its arrows at the right end of the field.
  const { width, height } = (await characters.boundingBox())!;
  await characters.click({ position: { x: width - 10, y: height / 2 - 6 } });
  await expect(characters).toBeFocused();
  await expect(characters).toHaveValue('5242');
});

test('scrolls the page over a number field without a change of the number', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  const characters = await fillCharacters(page);
  await characters.hover();
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
  await expect(characters).toHaveValue('5242');
});
