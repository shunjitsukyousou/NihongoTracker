import { readFile } from 'node:fs/promises';
import { addLog, expect, test } from './test';

test('restores a backup', async ({ page, request }) => {
  const before = page.getByRole('article', { name: 'Log entry: Before the backup' });
  const after = page.getByRole('article', { name: 'Log entry: After the backup' });

  await addLog(request, { type: 'audio', time: 30, description: 'Before the backup' });
  await page.goto('/settings?tab=advanced');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const buffer = await readFile(await (await download).path());

  await addLog(request, { type: 'audio', time: 30, description: 'After the backup' });
  await page.goto('/user/learner');
  await expect(before).toBeVisible();
  await expect(after).toBeVisible();

  await page.goto('/settings?tab=advanced');
  await page
    .getByLabel('Restore from backup')
    .setInputFiles({ name: 'my.ntbackup', mimeType: 'application/octet-stream', buffer });
  // The app loads again after a restore.
  const reload = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Replace my data' }).click();
  await reload;

  await page.goto('/user/learner');
  await expect(before).toBeVisible();
  await expect(after).toHaveCount(0);
});
