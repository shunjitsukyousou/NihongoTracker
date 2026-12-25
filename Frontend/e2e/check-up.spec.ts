import { expect, test } from './test';

test('shows what works, and what to do about the rest', async ({ page }) => {
  await page.goto('/settings?tab=advanced');
  await page.getByRole('link', { name: 'App check-up' }).click();
  await expect(page.getByRole('heading', { name: 'App check-up' })).toBeVisible();

  const row = (name: string) => page.locator('section li').filter({ hasText: name });
  await expect(row('Weekly backup')).toContainText('There is none yet');
  await expect(row('Sync between computers')).toContainText('Off');
  await expect(row('Phone connection')).toBeVisible();
  await expect(row('Anki')).toContainText('Off');
  // The tests have no internet, and no keys.
  await expect(row('VNDB')).toContainText('Problem', { timeout: 30_000 });
  await expect(row('IGDB')).toContainText('It has no key');
  await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText('6 problems found');

  let fails = true;
  await page.route('**/api/media/sources/check', (route) =>
    route.fulfill({ json: [{ name: 'VNDB', state: fails ? 'failed' : 'ok', problem: fails ? 'status 503' : null }] }));
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(row('VNDB')).toContainText('status 503');
  fails = false;
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'works' })).toHaveText('Everything works');
});

test('tries a failed backup again', async ({ page }) => {
  await page.route('**/api/backup/weekly', (route) =>
    route.fulfill({
      json: route.request().method() === 'POST'
        ? { problem: null, newest: '2026-12-24', copy: null, canPickFolder: false }
        : { problem: 'Backup failed: No space left on device', newest: '2026-12-10', copy: null, canPickFolder: false },
    }));
  await page.goto('/check-up');
  const row = page.locator('section li').filter({ hasText: 'Weekly backup' });
  await expect(row).toContainText('No space left on device. The newest one is from Dec 10, 2026.');
  await row.getByRole('button', { name: 'Try again' }).click();
  await expect(row).toContainText('Works');
  await expect(row).toContainText('Dec 24, 2026');
});
