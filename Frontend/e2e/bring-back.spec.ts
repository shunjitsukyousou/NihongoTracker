import { addLog, expect, test } from './test';

test('brings a title, a changed log, and a STEM log back from a backup', async ({ page, request }) => {
  const saved = async () => (await (await request.get('/api/users/learner/logs?limit=0')).json()) as Record<string, unknown>[];
  await addLog(request, { type: 'book', time: 60, pages: 40, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
  await addLog(request, { type: 'audio', time: 30, description: 'Radio' });
  const topics = (await (await request.get('/api/stem/topics')).json()) as { _id: string; name: string }[];
  const algebra = topics.find((topic) => topic.name === 'Algebra')!._id;
  const study = await (await request.post('/api/stem/logs', { data: { topics: [algebra], minutes: 25 } })).json();
  for (let time = 1; time <= 21; time++) await addLog(request, { type: 'audio', time, description: `Extra ${time}` });
  // A delete of many logs makes a backup.
  const ids = (await saved()).filter((log) => String(log.description).startsWith('Extra')).map((log) => log._id);
  expect((await request.delete('/api/logs/bulk', { data: { ids } })).ok()).toBe(true);
  expect((await request.delete('/api/users/media/book/test-1?deleteLogs=true')).ok()).toBe(true);
  expect((await request.delete(`/api/stem/logs/${study._id}`)).ok()).toBe(true);
  const radio = (await saved()).find((log) => log.description === 'Radio')!;
  expect((await request.patch(`/api/logs/${radio._id}`, { data: { time: 5 } })).ok()).toBe(true);

  await page.goto('/settings?tab=advanced');
  await page.getByRole('link', { name: /^Choose items from the backup of/ }).click();
  const missing = page.getByRole('region', { name: 'Not in the app' });
  const book = missing.getByRole('listitem').filter({ hasText: '猫の本' });
  await expect(book).toContainText('1 log, status');
  await book.getByRole('button', { name: 'Choose single logs' }).click();
  await expect(book.getByRole('button', { name: 'Bring back' })).toHaveCount(2);
  await book.getByRole('button', { name: 'Bring back' }).first().click();
  await expect(book).toHaveCount(0);
  const search = page.getByRole('searchbox', { name: 'Search the backup' });
  await search.fill('algebra');
  await missing.getByRole('listitem').filter({ hasText: 'Algebra' }).getByRole('button', { name: 'Bring back' }).click();
  await expect(missing.getByText('Algebra')).toHaveCount(0);
  await search.fill('');

  const changed = page.getByRole('region', { name: 'Changed since the backup' });
  await expect(changed.getByRole('row', { name: 'Minutes 5 30' })).toBeVisible();
  await changed.getByRole('button', { name: 'Use the backup' }).click();
  await expect(changed).toHaveCount(0);
  await search.fill('extra 21');
  await expect(missing.getByRole('listitem')).toHaveCount(1);

  const after = await saved();
  expect(after.map((log) => [log.description, log.time]).sort()).toEqual([['Radio', 30], ['猫の本', 60]]);
  expect((await (await request.get('/api/stem/logs')).json()).total).toBe(1);
});
