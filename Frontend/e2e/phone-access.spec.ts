import { choose, expect, test } from './test';
import type { IPhoneAccess } from '../src/api/phoneApi';

test('says why phones cannot connect', async ({ page }) => {
  const problem = 'Port 3001 is not available: in use';
  await page.route('**/api/phone', (route) =>
    route.fulfill({ json: { enabled: true, problem, fixedAddress: null, addresses: [], hasCode: false, phones: [] } }));
  await page.goto('/settings?tab=advanced');
  await expect(page.getByRole('alert').filter({ hasText: problem })).toBeVisible();
  await expect(page.getByLabel('Let phones connect')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Show code' })).toHaveCount(0);
});

test('shows the name of the computer first, and the numbers below it', async ({ page }) => {
  const access: IPhoneAccess = { enabled: true, problem: null, fixedAddress: 'my-pc.local:3001', addresses: ['192.168.0.12:3001', '100.101.102.103:3001'], hasCode: false, phones: [] };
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

test('draws a picture of the code, and removes it with the code', async ({ page }) => {
  const access: IPhoneAccess = { enabled: true, problem: null, fixedAddress: 'my-pc.local:3001', addresses: ['192.168.0.12:3001'], hasCode: false, phones: [] };
  await page.route('**/api/phone', (route) => route.fulfill({ json: access }));
  await page.route('**/api/phone/code', (route) => {
    access.hasCode = true;
    return route.fulfill({ json: { code: '012345', expiresAt: new Date(Date.now() + 600_000).toISOString() } });
  });
  await page.goto('/settings?tab=advanced');
  const picture = page.getByRole('img', { name: 'QR code' });
  await expect(page.getByRole('button', { name: 'Show code' })).toBeVisible();
  await expect(picture).toHaveCount(0);
  await page.getByRole('button', { name: 'Show code' }).click();
  await expect(page.getByText('012345', { exact: true })).toBeVisible();
  const drawn = () => picture.locator('path').getAttribute('d');
  const withName = await drawn();
  await choose(page, 'Address in the QR code', '192.168.0.12:3001');
  await expect.poll(drawn).not.toBe(withName);

  // Too many wrong tries end the code.
  access.hasCode = false;
  await expect(picture).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show code' })).toBeVisible();
});
