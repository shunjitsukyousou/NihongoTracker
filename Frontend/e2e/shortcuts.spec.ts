import { expect, test } from './test';

test('lists the keys of the page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search' }).waitFor();
  await page.keyboard.press('?');
  const list = page.getByRole('dialog', { includeHidden: false }).filter({ hasText: 'Keyboard shortcuts' });
  await expect(list.getByRole('region', { name: 'Every page' })).toContainText(/Search.*New language log.*New STEM log/s);
  await expect(list.getByRole('region', { name: 'This page' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);

  // A question mark in a field is a text.
  await page.keyboard.press('Control+k');
  const field = page.getByRole('dialog').getByRole('textbox');
  await expect(field).toBeFocused();
  await page.keyboard.type('what?');
  await expect(field).toHaveValue('what?');
  await page.keyboard.press('Escape');

  await page.goto('/stem/session');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Current problem' })).toBeVisible();
  await page.keyboard.press('?');
  const own = list.getByRole('region', { name: 'This page' });
  await expect(own).toContainText('Pause or resume');
  // The page gets no keys while the list is open.
  await page.keyboard.press('r');
  await page.keyboard.press('Escape');
  await expect(page.getByText('of 1 right')).toHaveCount(0);
});
