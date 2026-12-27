import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './test';

test('copies the saves of a game and restores them', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-saves-'));
  const save = join(root, 'savedata', '1.sav');
  try {
    await mkdir(join(root, 'savedata'));
    await writeFile(save, 'first');
    await writeFile(join(root, 'nihongotracker-no-game.exe'), '');
    await request.put('/api/programs/vn/v1', {
      data: { path: join(root, 'nihongotracker-no-game.exe'), media: { title: { contentTitleNative: '空の詩' } } },
    });
    await page.goto('/programs');
    await page.getByRole('button', { name: 'Edit program' }).click();
    const form = page.getByRole('dialog');
    await form.getByRole('button', { name: join(root, 'savedata') }).click();
    await expect(form.getByLabel('Folder of the saves')).toHaveValue(join(root, 'savedata'));
    await form.getByRole('button', { name: 'Save', exact: true }).click();

    await page.getByRole('button', { name: 'Saves' }).click();
    const saves = page.getByRole('dialog').filter({ hasText: 'Saves of' });
    await saves.getByRole('button', { name: 'Copy now' }).click();
    await expect(saves.getByRole('listitem')).toHaveCount(1);
    await saves.getByRole('button', { name: 'Copy now' }).click();
    await expect(page.getByText('Nothing changed since the newest copy')).toBeVisible();

    await writeFile(save, 'second');
    await saves.getByRole('button', { name: /^Restore/ }).click();
    await page.getByRole('dialog').filter({ hasText: 'Restore the saves of' }).getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.getByText('Saves restored')).toBeVisible();
    expect(await readFile(save, 'utf8')).toBe('first');
    await expect(saves.getByRole('listitem')).toHaveCount(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
