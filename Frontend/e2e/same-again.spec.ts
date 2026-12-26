import { addLog, expect, test } from './test';

test('logs the same episodes again, and takes it back', async ({ page, request }) => {
  const mediaData = { contentTitleNative: '猫の話', episodes: 3 };
  await addLog(request, { type: 'anime', episodes: 1, time: 24, language: 'zh', description: 'Great', mediaId: '7', mediaData });
  const logs = async () => (await (await request.get('/api/users/learner/logs')).json()) as Record<string, unknown>[];
  const again = page.getByRole('button', { name: 'Same again for 猫の話: +1 episode, 24 min' });

  await page.goto('/');
  await again.click();
  await expect.poll(async () => (await logs()).length).toBe(2);
  const [copy] = await logs();
  expect(copy).toMatchObject({ type: 'anime', mediaId: '7', episodes: 1, time: 24, language: 'zh', description: '猫の話' });
  expect(copy.startedAt).toBeUndefined();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await logs()).length).toBe(1);

  // Without the removed log, the same press works again.
  await again.click();
  await expect.poll(async () => (await logs()).length).toBe(2);

  // The last episode finishes the title, so nothing is left to repeat.
  await page.goto('/anime/7/learner');
  await expect(page.getByText('2 / 3 episodes')).toBeVisible();
  await again.click();
  await expect.poll(async () => (await logs()).length).toBe(3);
  await expect(again).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(again).toBeVisible();
  await expect(page.getByText('2 / 3 episodes')).toBeVisible();
  const title = await (await request.get('/api/media/anime/7?username=learner')).json();
  expect(title).toMatchObject({ isCompleted: false, mediaStatus: 'in_progress' });
});

test('offers no repeat for reading', async ({ page, request }) => {
  await addLog(request, { type: 'book', time: 60, pages: 40, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Log 猫の本' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Same again/ })).toHaveCount(0);
});
