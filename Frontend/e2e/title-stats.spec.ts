import { addLog, expect, test } from './test';

test('shows the statistics of chosen titles', async ({ page, request }) => {
  const read = (mediaId: string, name: string, time: number, date: string) =>
    addLog(request, { type: 'vn', time, chars: time * 100, date, mediaId, mediaData: { contentTitleNative: name } });
  await read('v1', '猫のゲーム', 60, '2026-01-01T12:00:00Z');
  await read('v1', '猫のゲーム', 60, '2026-01-04T12:00:00Z');
  await read('v2', '犬のゲーム', 90, '2026-02-01T12:00:00Z');
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date: '2026-02-02T12:00:00Z' });

  await page.goto('/user/learner/stats?period=total');
  const time = page.getByRole('region', { name: 'Progress' }).getByRole('button', { name: /^Time/ });
  await expect(time).toContainText('4 h');
  await page.getByRole('button', { name: 'Titles', exact: true }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Choose titles' }) });
  await dialog.getByLabel('Search titles').fill('猫');
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Show 1 title' }).click();
  await expect(time).toContainText('2 h');
  await expect(page.getByRole('region', { name: 'In this period' })).toContainText('2 of 4');

  // The other tabs keep the titles.
  const chosen = page.getByRole('region', { name: 'Chosen titles' });
  await page.getByRole('button', { name: 'Timeline' }).click();
  await expect(chosen).toContainText('猫のゲーム');
  await expect(page.getByRole('region', { name: 'Timeline' })).toContainText('猫のゲーム');
  await expect(page.getByRole('region', { name: 'Timeline' })).not.toContainText('犬のゲーム');
  await chosen.getByRole('button', { name: 'Take out 猫のゲーム' }).click();
  await expect(page.getByRole('region', { name: 'Timeline' })).toContainText('犬のゲーム');
});
