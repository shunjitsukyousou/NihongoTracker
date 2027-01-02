import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { choose, expect, test } from './test';

test('links the games of a folder at once', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-games-'));
  try {
    for (const [folder, file] of [['[Key] 空の詩_v1.02', 'sora.exe'], ['[Key] 空の詩_v1.02', 'other.exe'], ['Unknown', 'game.exe']]) {
      await mkdir(join(root, folder), { recursive: true });
      await writeFile(join(root, folder, file), 'x');
    }
    for (const name of ['空の詩', '空の詩 2']) await request.post('/api/own-titles', { data: { type: 'vn', name } });

    await request.post('/api/library', { data: { type: 'custom', name: '空の詩 (planned)', logType: 'vn' } });
    await page.goto('/library');
    await page.getByRole('button', { name: 'Find my games' }).click();
    await page.getByLabel('Folder with your games').fill(join(root, 'nothing'));
    await page.getByRole('button', { name: 'Look for games' }).click();
    await expect(page.getByText('This folder does not exist')).toBeVisible();
    await page.getByLabel('Folder with your games').fill(root);
    await page.getByRole('button', { name: 'Look for games' }).click();
    await expect(page.getByText('2 games found, 0 already linked.')).toBeVisible();

    const known = page.getByRole('listitem').filter({ hasText: '[Key] 空の詩_v1.02' });
    await expect(known.getByText('空の詩', { exact: true })).toBeVisible();
    await expect(known.getByRole('checkbox')).toBeChecked();
    await choose(page, 'Program of [Key] 空の詩_v1.02', 'sora.exe');
    const unknown = page.getByRole('listitem').filter({ hasText: 'Unknown' });
    await expect(unknown.getByText('No title found')).toBeVisible({ timeout: 15_000 });
    await expect(unknown.getByRole('checkbox')).not.toBeChecked();
    await unknown.getByRole('button', { name: 'Custom name' }).click();
    await unknown.getByLabel('Name for Unknown').fill('My game');

    await page.getByRole('button', { name: 'Link the chosen games' }).click();
    await expect(page.getByText('2 games linked')).toBeVisible();
    await expect(page.getByText('2 games found, 2 already linked.')).toBeVisible();
    const programs = await (await request.get('/api/programs')).json();
    const found = programs.map((program: { processName: string; media: { title: { contentTitleNative: string } } }) =>
      [program.media.title.contentTitleNative, program.processName]);
    expect(found.sort()).toEqual([['My game', 'game.exe'], ['空の詩', 'sora.exe']]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
