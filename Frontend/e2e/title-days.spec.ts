import { addLog, expect, test } from './test';

test('shows the days of a title, with another look for a repeat', async ({ page, request }) => {
  const read = (date: string, more: Record<string, unknown> = {}) =>
    addLog(request, {
      type: 'vn', time: 60, chars: 9000, date, mediaId: 'v1', mediaData: { contentTitleNative: '猫のゲーム' }, ...more,
    });
  await read('2026-01-05T12:00:00Z');
  await read('2026-01-05T13:00:00Z', { time: 30, chars: 1000 });
  await read('2026-03-10T12:00:00Z');
  await read('2026-04-01T12:00:00Z');
  await request.post('/api/users/media/status', { data: { mediaId: 'v1', type: 'vn', completed: true } });
  await request.post('/api/users/media/vn/v1/repeat');
  await read('2026-06-07T12:00:00Z');

  await page.goto('/vn/v1');
  const calendar = page.getByRole('region', { name: 'When you read it' });
  await expect(calendar).toContainText('4 days, from Jan 5, 2026 to Jun 7, 2026');
  await expect(calendar).toContainText('First read');
  await expect(calendar).toContainText('Longest day1 h 30 minJan 5, 2026');
  await expect(calendar.getByRole('group', { name: 'June 2026' })).toBeVisible();
  await expect(calendar.getByRole('listitem')).toHaveText(['Sun, Jun 71 h, 9,000 characters, Reread 1']);
  await expect(calendar.getByRole('link', { name: 'Sun, Jun 7, 2026: 1 h, 9,000 characters, Reread 1' })).toBeVisible();

  for (let month = 0; month < 3; month += 1) await calendar.getByRole('button', { name: 'Earlier month' }).click();
  await expect(calendar.getByRole('button', { name: 'Earlier month' })).toBeDisabled();
  await calendar.getByRole('link', { name: 'Mon, Jan 5, 2026: 1 h 30 min, 10,000 characters, First read' }).click();
  await expect(page).toHaveURL(/\/day\?day=2026-01-05/);
});
