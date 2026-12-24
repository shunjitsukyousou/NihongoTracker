import { addLog, expect, test } from './test';

test('tells the story of the languages in order', async ({ page, request }) => {
  await page.goto('/user/learner/story');
  await expect(page.getByText('Your story starts with your first log.')).toBeVisible();

  const vn = { type: 'vn', time: 600, mediaId: 'v1', mediaData: { contentTitleNative: '猫の話' } };
  await addLog(request, { ...vn, date: '2024-03-01T12:00:00.000Z' });
  await addLog(request, { type: 'audio', time: 60, description: 'Podcast', date: '2023-02-01T12:00:00.000Z' });
  const finished = { type: 'vn', mediaId: 'v1', status: 'completed', completedAt: '2024-04-02T12:00:00.000Z' };
  await request.post('/api/users/media/status', { data: finished });
  await page.reload();

  const year = (name: string) => page.getByRole('region', { name }).getByRole('listitem');
  await expect(year('2023')).toHaveText([/First logPodcastFeb 1/]);
  await expect(year('2024')).toHaveText([/Level \d+Mar 1/, /First Visual Novel finished猫の話Apr 2/]);
  await expect(page).toHaveTitle(/learner's story/);
  await page.getByRole('link', { name: '猫の話' }).last().click();
  await expect(page).toHaveURL(/\/vn\/v1/);
});
