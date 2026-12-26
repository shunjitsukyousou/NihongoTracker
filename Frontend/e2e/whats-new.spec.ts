import { expect, test } from './test';

test('lists the changes of each release from the settings', async ({ page }) => {
  await page.goto('/settings?tab=advanced');
  await page.getByRole('link', { name: "What's new" }).click();
  await expect(page.getByRole('heading', { name: "What's new" })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Version 1.1.0' }).getByRole('listitem').first()).toBeVisible();
  // Only the desktop app has a version, so nothing is new here.
  await expect(page.getByText('New', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('marks the changes of an update, and remembers the visit', async ({ page }) => {
  let seen = 0;
  await page.route('**/api/whats-new', (route) =>
    route.fulfill({
      json: {
        version: '9.1.0',
        releases: [
          { version: '9.1.0', isNew: true, changes: ['A new page'] },
          { version: '9.0.0', isNew: false, changes: ['An old page'] },
        ],
      },
    }));
  await page.route('**/api/whats-new/seen', (route) => {
    seen += 1;
    return route.fulfill({ json: { message: 'Seen' } });
  });
  await page.goto('/whats-new');
  await expect(page.getByText('You have version 9.1.0')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Version 9.1.0' }).getByText('New', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Version 9.0.0' }).getByText('New', { exact: true })).toHaveCount(0);
  await expect.poll(() => seen).toBeGreaterThan(0);
});
