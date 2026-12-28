import { addLog, expect, test } from './test';

test('puts titles beside each other with the latest read of each one', async ({ page, request }) => {
  const read = (mediaId: string, name: string, time: number, chars: number, date: string) =>
    addLog(request, { type: 'vn', time, chars, date, mediaId, mediaData: { contentTitleNative: name } });
  await read('v1', '猫のゲーム', 60, 6000, '2026-01-01T12:00:00Z');
  await request.post('/api/users/media/status', { data: { mediaId: 'v1', type: 'vn', completed: true } });
  await request.post('/api/users/media/vn/v1/repeat');
  await read('v2', '犬のゲーム', 90, 18000, '2026-02-01T12:00:00Z');
  await read('v3', '鳥のゲーム', 30, 4500, '2026-03-01T12:00:00Z');

  await page.goto('/vn/v1');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Compare' }).click();
  const table = page.getByRole('table', { name: 'Numbers of the titles' });
  const row = (name: string) => table.getByRole('row', { name }).getByRole('cell');
  // A reread without a log does not replace the first read.
  await expect(row('Time')).toHaveText(['1 h']);

  await page.getByRole('button', { name: 'Choose titles' }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Choose titles' }) });
  await dialog.getByRole('checkbox', { name: '犬のゲーム' }).check();
  await dialog.getByRole('checkbox', { name: '鳥のゲーム' }).check();
  await dialog.getByRole('button', { name: 'Compare 3 titles' }).click();
  await expect(row('Time')).toHaveText(['1 h', '1.5 h', '30 min']);
  await expect(row('Characters per hour')).toHaveText(['6,000', '12,000', '9,000']);
  await expect(row('Difficulty')).toHaveText(['-', '-', '-']);

  await read('v1', '猫のゲーム', 120, 30000, new Date().toISOString());
  await page.reload();
  await expect(row('Time')).toHaveText(['2 h', '1.5 h', '30 min']);
  await expect(table.getByRole('columnheader').first()).toContainText('Visual Novel, Reread 1, Not finished');

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await table.getByRole('button', { name: 'Take out 犬のゲーム' }).click();
  await expect(row('Time')).toHaveText(['2 h', '30 min']);
});
