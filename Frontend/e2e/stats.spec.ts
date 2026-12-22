import { addLog, expect, test } from './test';

test('counts the episodes of TV shows', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 2, description: 'Anime' });
  await addLog(request, { type: 'tv show', episodes: 3, time: 90, description: 'Drama' });
  await page.goto('/user/learner/stats');
  const card = page.getByRole('heading', { name: 'Episodes', exact: true }).locator('xpath=ancestor::*[contains(., "Total episodes watched")][1]');
  await expect(card).toContainText('5');
});
