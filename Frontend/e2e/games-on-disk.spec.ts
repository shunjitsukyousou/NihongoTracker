import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { choose, expect, test } from './test';

test('shows the space of a game and finds a lost one', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-disk-'));
  try {
    await writeFile(join(root, 'game.exe'), Buffer.alloc(3 * 1024 * 1024));
    for (const [id, name, path] of [['v1', '空の詩', join(root, 'game.exe')], ['v2', '海の詩', join(root, 'gone', 'game.exe')]]) {
      const answer = await request.put(`/api/programs/vn/${id}`, { data: { path, media: { title: { contentTitleNative: name } } } });
      expect(answer.ok(), await answer.text()).toBe(true);
    }
    await page.goto('/programs');
    const row = (name: string) => page.getByRole('listitem').filter({ hasText: name });
    await expect(row('空の詩').getByText('3 MB')).toBeVisible();
    await expect(page.getByText('3 MB in total')).toBeVisible();
    await expect(row('空の詩').getByRole('button', { name: 'Open folder' })).toBeVisible();
    await expect(row('海の詩').getByText('Not found')).toBeVisible();
    await expect(row('海の詩').getByRole('button', { name: 'Open folder' })).toHaveCount(0);

    await choose(page, 'Show', 'On this computer');
    await expect(row('海の詩')).toHaveCount(0);
    await expect(row('空の詩')).toBeVisible();

    await row('空の詩').getByRole('button', { name: 'Edit program' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Folder of the game').fill('games');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Enter the full path of the folder')).toBeVisible();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
