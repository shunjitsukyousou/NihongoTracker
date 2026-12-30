import { expect, test } from './test';

test('changes the username in the Profile settings', async ({ page }) => {
  // An old link to the Account settings opens the Profile settings.
  await page.goto('/settings?tab=account');
  await expect(page.getByRole('button', { name: 'Account' })).toHaveCount(0);
  const username = page.getByLabel('Username');
  const save = page.getByRole('button', { name: 'Save Profile' });

  await username.fill(' ');
  await save.click();
  await expect(page.getByText('Enter a username')).toBeVisible();

  await username.fill('reader_1');
  await save.click();
  await expect(page.getByText('User updated')).toBeVisible();
  await page.goto('/user/reader_1');
  await expect(page.getByRole('heading', { name: 'reader_1', exact: true })).toBeVisible();
});
