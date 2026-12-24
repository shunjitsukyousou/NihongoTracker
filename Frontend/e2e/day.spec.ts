import { addLog, expect, test } from './test';

/** The server of a test uses UTC until the owner chooses a time zone, or the zone of the browser. */
test.use({ timezoneId: 'UTC' });

test('draws the times of a day, and lists the logs without a start', async ({ page, request }) => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const at = (time: string) => `${yesterday}T${time}:00.000Z`;
  await addLog(request, { type: 'vn', time: 50, description: 'Evening VN', date: at('21:05'), startedAt: at('20:00'), endedAt: at('21:00') });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date: at('20:45'), startedAt: at('20:15'), endedAt: at('20:45') });
  await addLog(request, { type: 'audio', time: 15, description: 'Typed later', date: at('09:20') });

  await page.goto(`/day?day=${yesterday}`);
  const day = page.getByRole('region', { name: 'Times of the day' });
  await expect(day.getByRole('listitem')).toHaveCount(2);
  const [vn, podcast] = [day.getByRole('listitem').filter({ hasText: 'Evening VN' }), day.getByRole('listitem').filter({ hasText: 'Podcast' })];
  await expect(vn).toContainText('50 min');
  const [first, second] = [(await vn.boundingBox())!, (await podcast.boundingBox())!];
  expect(second.x, 'the blocks are beside each other').toBeGreaterThanOrEqual(first.x + first.width - 1);
  expect(second.y).toBeGreaterThan(first.y);
  expect(first.height).toBeGreaterThan(second.height);

  const others = page.getByRole('region', { name: 'Without a start and an end' });
  await expect(others.getByRole('listitem')).toHaveCount(1);
  await expect(others).toContainText('Typed later');
  await expect(others).toContainText('saved at');

  await page.getByRole('button', { name: 'STEM', exact: true }).click();
  await expect(page.getByText('Nothing logged on this day')).toBeVisible();
});

test('goes from Home to today, and back a day', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'See the day' }).click();
  await expect(page).toHaveURL(/\/day$/);
  await expect(page.getByRole('button', { name: 'Next day' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page).toHaveURL(/\?day=\d{4}-\d{2}-\d{2}$/);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page).toHaveURL(/\/day$/);
});
