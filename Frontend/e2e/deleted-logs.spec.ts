import { addLog, expect, test } from './test';

test('brings deleted logs of both sides back', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 30, description: 'Radio one' });
  await addLog(request, { type: 'audio', time: 30, description: 'Radio two' });
  const saved = async () => (await (await request.get('/api/users/learner/logs?limit=0')).json()) as { _id: string }[];
  const ids = (await saved()).map((log) => log._id);
  expect((await request.delete('/api/logs/bulk', { data: { ids } })).ok()).toBe(true);
  const topics = (await (await request.get('/api/stem/topics')).json()) as { _id: string; name: string }[];
  const algebra = topics.find((topic) => topic.name === 'Algebra')!._id;
  const study = await (await request.post('/api/stem/logs', { data: { topics: [algebra], minutes: 25 } })).json();
  expect((await request.delete(`/api/stem/logs/${study._id}`)).ok()).toBe(true);

  await page.goto('/deleted-logs');
  const stem = page.getByRole('listitem').filter({ hasText: 'Algebra' });
  await stem.getByRole('button', { name: 'Restore' }).click();
  await expect(stem).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore all 2' }).click();
  await expect(page.getByText('No deleted logs.')).toBeVisible();
  expect(await saved()).toHaveLength(2);
  expect((await (await request.get('/api/stem/logs')).json()).total).toBe(1);
});
