import { expect, test } from './test';

test('keeps the time that the user types for some episodes', async ({ page }) => {
  await page.goto('/log');
  await page.getByRole('button', { name: 'TV Show', exact: true }).click();
  await page.getByPlaceholder('Search for media...').fill('ドラマ');
  await page.getByPlaceholder('Episode duration in minutes').fill('24');
  await page.getByPlaceholder('Number of episodes').fill('2');
  await page.locator('.collapse').filter({ hasText: 'Advanced Options' }).getByRole('checkbox').first().check();
  const minutes = page.getByPlaceholder('Minutes', { exact: true });
  await expect(minutes).toHaveValue('48');
  await minutes.fill('20');
  await expect(minutes).toHaveValue('20');
  // Another number of episodes computes the time again.
  await page.getByPlaceholder('Number of episodes').fill('1');
  await expect(minutes).toHaveValue('24');
});
