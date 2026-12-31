import { expect, test } from './test';

test('changes a number only by typing, not with the wheel or with arrows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto('/log');
  await page.getByRole('button', { name: 'Manga', exact: true }).click();
  const characters = page.getByPlaceholder('Number of characters');
  await characters.fill('5242');

  // The browser puts its arrows at the right end of the field.
  const { width, height } = (await characters.boundingBox())!;
  await characters.click({ position: { x: width - 10, y: height / 2 - 6 } });
  await expect(characters).toBeFocused();
  await expect(characters).toHaveValue('5242');

  const before = await page.evaluate(() => window.scrollY);
  await characters.hover();
  await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
  await expect(characters).toHaveValue('5242');
});
