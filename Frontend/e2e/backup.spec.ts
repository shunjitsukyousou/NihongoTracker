import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

test('restores an automatic backup', async ({ page }) => {
  const name = 'weekly-2026-12-20.ntbackup';
  await page.route('**/api/backup/saved', (route) => route.fulfill({ json: [
    { name, kind: 'weekly', day: '2026-12-20', at: null, bytes: 2_621_440 },
    { name: 'before-update-2026-12-01-100000-000-v3-1.ntbackup', kind: 'update', day: '2026-12-01', at: '2026-12-01T10:00:00.000Z', bytes: 10 },
  ] }));
  let restored = '';
  await page.route('**/api/backup/saved/*', (route) => {
    restored = route.request().url();
    return route.fulfill({ json: { message: 'Backup restored' } });
  });
  await page.goto('/settings?tab=advanced');
  const list = page.getByRole('region', { name: 'Automatic backups' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('Weekly, 2.5 MB')).toBeVisible();
  await list.getByRole('button', { name: 'Restore the backup of Dec 20, 2026' }).click();
  const reload = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Replace my data' }).click();
  await reload;
  expect(restored).toContain(`/api/backup/saved/${name}`);
});

test('deletes an automatic backup', async ({ page }) => {
  let backups = [
    { name: 'weekly-2026-12-20.ntbackup', kind: 'weekly', day: '2026-12-20', bytes: 10 },
    { name: 'weekly-2026-12-13.ntbackup', kind: 'weekly', day: '2026-12-13', bytes: 10 },
  ];
  await page.route('**/api/backup/saved', (route) => route.fulfill({ json: backups }));
  await page.route('**/api/backup/saved/*', (route) => {
    expect(route.request().method()).toBe('DELETE');
    backups = backups.filter(({ name }) => !route.request().url().endsWith(name));
    return route.fulfill({ json: { message: 'Backup deleted' } });
  });
  await page.goto('/settings?tab=advanced');
  const list = page.getByRole('region', { name: 'Automatic backups' });
  await list.getByRole('button', { name: 'Delete the backup of Dec 13, 2026' }).click();
  await page.getByRole('button', { name: 'Delete backup' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByText('Dec 20, 2026')).toBeVisible();
});

test('makes a backup before a delete of many logs', async ({ page, request }) => {
  for (let time = 1; time <= 21; time++) await addLog(request, { type: 'audio', time });
  const added: { _id: string }[] = await (await request.get('/api/users/learner/logs?limit=0')).json();
  const ids = added.map((log) => log._id);
  expect((await request.delete('/api/logs/bulk', { data: { ids } })).ok()).toBe(true);
  await page.goto('/settings?tab=advanced');
  const list = page.getByRole('region', { name: 'Automatic backups' });
  await expect(list.getByText('Before a change of many logs, without images')).toBeVisible();
  const reload = page.waitForEvent('load');
  await list.getByRole('button', { name: /^Restore the backup of/ }).click();
  await page.getByRole('button', { name: 'Replace my data' }).click();
  await reload;
  const logs = await (await request.get('/api/users/learner/logs?limit=0')).json();
  expect(logs).toHaveLength(21);
});

test('copies the weekly backup to a folder', async ({ page }) => {
  const folder = await mkdtemp(join(tmpdir(), 'nihongotracker-copy-'));
  await page.goto('/settings?tab=advanced');
  const input = page.getByLabel('Copy the weekly backup to another drive');
  await input.fill(join(folder, 'missing'));
  await page.getByRole('button', { name: 'Save folder' }).click();
  await expect(page.getByText('This folder does not exist')).toBeVisible();
  await input.fill(folder);
  await page.getByRole('button', { name: 'Save folder' }).click();
  await expect(page.getByText('There is no copy yet.')).toBeVisible();

  await page.goto('/check-up');
  const row = page.locator('section li').filter({ hasText: 'Copy of the backup' });
  await expect(row).toContainText('Works');
  await row.getByRole('link', { name: 'Folder' }).click();
  await expect(input).toHaveValue(folder);
  await page.getByRole('button', { name: 'Stop copies' }).click();
  await expect(input).toHaveValue('');
  await rm(folder, { recursive: true });
});

test('downloads the CSV files of both sides', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const exercises = [{ where: { text: 'Page 5' }, topics: [topic], difficulty: 3, result: 'right' }];
  await request.post('/api/stem/logs', { data: { topics: [topic], minutes: 20, note: '群論', exercises } });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await addLog(request, { type: 'book', time: 90, mediaId: 'b1', mediaData: { contentTitleNative: '猫の本' } });
  await request.post('/api/stem/resources', { data: { title: 'Linear Algebra', kind: 'textbook', topics: [topic], level: 3 } });
  await page.goto('/settings?tab=advanced');
  const files = [
    ['Language logs', 'nihongotracker-export-learner', 'Podcast'],
    ['STEM logs', 'stem-logs-learner', 'Math,Algebra,20,,,,,1,1,6,群論'],
    ['STEM exercises', 'stem-exercises-learner', 'Page 5,Math,Algebra,3,right,first'],
    ['Titles', 'titles-learner', '猫の本,book,in_progress,,1.50'],
    ['STEM resources', 'stem-resources-learner', 'Linear Algebra,textbook'],
  ];
  for (const [button, name, content] of files) {
    const download = page.waitForEvent('download');
    await page.getByRole('region', { name: 'Export as CSV' }).getByRole('button', { name: button, exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`^${name}-\\d{4}-\\d{2}-\\d{2}\\.csv$`));
    expect(await readFile(await file.path(), 'utf8')).toContain(content);
  }
});
