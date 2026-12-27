import { addLog, expect, test } from './test';

test('shows how often the owner looks words up in a title', async ({ page, request }) => {
  const { contentId } = await (await request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } })).json();
  const log = (day: number, amounts: Record<string, number>) =>
    addLog(request, { type: 'vn', mediaId: contentId, time: 60, date: `2026-03-0${day}T10:00:00.000Z`, ...amounts });
  await log(1, { chars: 10_000 });
  await page.goto(`/vn/${contentId}`);
  await expect(page.getByRole('heading', { name: 'Reading Speed' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lookups' })).toHaveCount(0);

  await log(2, { chars: 10_000, lookups: 150 });
  await log(3, { chars: 10_000, lookups: 80 });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lookups' })).toBeVisible();
  await expect(page.getByText('11.5', { exact: true })).toBeVisible();
  await expect(page.getByText('15 in the first half of your reading, 8 in the second')).toBeVisible();
});
