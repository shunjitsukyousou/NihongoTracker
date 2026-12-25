import { expect, test } from './test';

test('copies a report with the error of a page', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The page expects a list here, so it throws.
  await page.route('**/api/anki', (route) => route.fulfill({ json: { connected: true, problem: null } }));
  await page.goto('/anki');
  await expect(page.getByRole('heading', { name: 'Unexpected Application Error' })).toBeVisible();
  const report = page.getByRole('textbox', { name: 'Problem report' });
  await expect(report).toHaveValue(/^NihongoTracker .*Error in a page: \/anki: TypeError/s);

  await page.unroute('**/api/anki');
  await page.goto('/check-up');
  await page.getByRole('button', { name: 'Problem report' }).click();
  await expect(report).toHaveValue(/Error in a page: \/anki/);
  await page.getByRole('button', { name: 'Copy the report' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replace(/\r\n/g, '\n')).toBe(await report.inputValue());
});

test('shows the report to select without a clipboard', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/check-up');
  await page.getByRole('button', { name: 'Problem report' }).click();
  await expect(page.getByText('Select the text to copy it.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy the report' })).toHaveCount(0);
});
