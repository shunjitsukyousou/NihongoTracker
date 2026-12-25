import { expect, test } from './test';
import type { IPhoneAccess } from '../src/api/phoneApi';

test('says why phones cannot connect', async ({ page }) => {
  const problem = 'Port 3001 is not available: in use';
  await page.route('**/api/phone', (route) =>
    route.fulfill({ json: { enabled: true, problem, fixedAddress: null, addresses: [], phones: [] } }));
  await page.goto('/settings?tab=advanced');
  await expect(page.getByRole('alert').filter({ hasText: problem })).toBeVisible();
  await expect(page.getByLabel('Let phones connect')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Show code' })).toHaveCount(0);
});

test('shows the name of the computer first, and the numbers below it', async ({ page }) => {
  const access: IPhoneAccess = { enabled: true, problem: null, fixedAddress: 'my-pc.local:3001', addresses: ['192.168.0.12:3001', '100.101.102.103:3001'], phones: [] };
  await page.route('**/api/phone', (route) => route.fulfill({ json: access }));
  await page.goto('/settings?tab=advanced');
  await expect(page.getByText('http://my-pc.local:3001', { exact: true })).toBeVisible();
  await expect(page.getByText('try: http://192.168.0.12:3001, http://100.101.102.103:3001')).toBeVisible();
  await expect(page.getByText('An address with numbers can change')).toBeVisible();

  access.fixedAddress = null;
  await page.reload();
  await expect(page.getByText('http://192.168.0.12:3001', { exact: true })).toBeVisible();
  await expect(page.getByText('An address with numbers can change')).toHaveCount(0);
});
