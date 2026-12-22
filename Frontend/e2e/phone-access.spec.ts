import { expect, test } from './test';

test('says why phones cannot connect', async ({ page }) => {
  const problem = 'Port 3001 is not available: in use';
  await page.route('**/api/phone', (route) =>
    route.fulfill({ json: { enabled: true, problem, addresses: [], phones: [] } }));
  await page.goto('/settings?tab=advanced');
  await expect(page.getByRole('alert').filter({ hasText: problem })).toBeVisible();
  await expect(page.getByLabel('Let phones connect')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Show code' })).toHaveCount(0);
});
