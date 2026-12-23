import { readFile } from 'node:fs/promises';
import { addLog, expect, test } from './test';

test('restores a backup', async ({ page, request }) => {
  const before = page.getByRole('article', { name: 'Log entry: Before the backup' });
  const after = page.getByRole('article', { name: 'Log entry: After the backup' });

  await addLog(request, { type: 'audio', time: 30, description: 'Before the backup' });
  await page.goto('/settings?tab=advanced');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const buffer = await readFile(await (await download).path());

  await addLog(request, { type: 'audio', time: 30, description: 'After the backup' });
  await page.goto('/user/learner');
  await expect(before).toBeVisible();
  await expect(after).toBeVisible();

  await page.goto('/settings?tab=advanced');
  await page
    .getByLabel('Restore from backup')
    .setInputFiles({ name: 'my.ntbackup', mimeType: 'application/octet-stream', buffer });
  // The app loads again after a restore.
  const reload = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Replace my data' }).click();
  await reload;

  await page.goto('/user/learner');
  await expect(before).toBeVisible();
  await expect(after).toHaveCount(0);
});

test('downloads the logs of both sides and the exercises as CSV', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const exercises = [{ where: { text: 'Page 5' }, topics: [topic], difficulty: 3, result: 'right' }];
  await request.post('/api/stem/logs', { data: { topics: [topic], minutes: 20, note: '群論', exercises } });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await page.goto('/settings?tab=advanced');
  const files = [
    ['Language logs', 'nihongotracker-export-learner', 'Podcast'],
    ['STEM logs', 'stem-logs-learner', 'Math,Algebra,20,,,,,1,1,6,群論'],
    ['STEM exercises', 'stem-exercises-learner', 'Page 5,Math,Algebra,3,right,first'],
  ];
  for (const [button, name, content] of files) {
    const download = page.waitForEvent('download');
    await page.getByRole('region', { name: 'Export as CSV' }).getByRole('button', { name: button }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`^${name}-\\d{4}-\\d{2}-\\d{2}\\.csv$`));
    expect(await readFile(await file.path(), 'utf8')).toContain(content);
  }
});
