import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './test';

test('shows the space of a game and finds a lost one', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-disk-'));
  try {
    await writeFile(join(root, 'game.exe'), Buffer.alloc(3 * 1024 * 1024));
    for (const [id, name, path] of [['v1', '空の詩', join(root, 'game.exe')], ['v2', '海の詩', join(root, 'gone', 'game.exe')]]) {
      const answer = await request.put(`/api/programs/vn/${id}`, { data: { path, media: { title: { contentTitleNative: name } } } });
      expect(answer.ok(), await answer.text()).toBe(true);
    }
    await page.goto('/library');
    const card = (name: string) => page.getByRole('article', { name });
    const openMenu = (name: string) => card(name).getByRole('button', { name: `Actions for ${name}` }).click();
    await expect(card('空の詩').getByText('3 MB')).toBeVisible();
    await expect(page.getByRole('heading', { name: /^On this computer\s*2, 3 MB$/ })).toBeVisible();
    await openMenu('空の詩');
    await expect(page.getByRole('menuitem', { name: 'Open folder' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card('海の詩').getByText('Program not found')).toBeVisible();
    await expect(card('海の詩').getByRole('button', { name: 'Launch' })).toHaveCount(0);
    await openMenu('海の詩');
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Open folder' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByRole('group', { name: 'Where' }).getByRole('button', { name: /^Not found/ }).click();
    await expect(card('空の詩')).toHaveCount(0);
    await expect(card('海の詩')).toBeVisible();

    await openMenu('海の詩');
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const form = page.getByRole('dialog');
    await expect(form.getByText('The program is not at this path now.')).toBeVisible();
    await form.getByLabel('Folder of the game').fill('games');
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Enter the full path of the folder')).toBeVisible();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
