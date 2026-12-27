import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './test';

test('asks for the path of chibipop once and says when it does not start', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-chibipop-'));
  const chibipop = join(root, 'chibipop-test.exe');
  const game = process.platform === 'win32' ? 'C:\\Windows\\System32\\whoami.exe' : '/bin/true';
  try {
    await writeFile(chibipop, 'no program');
    await request.put('/api/programs/vn/v1', { data: { path: game, media: { title: { contentTitleNative: '空の詩' } } } });
    await page.goto('/programs');
    await page.getByRole('button', { name: 'Edit program' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Start chibipop too').check();
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Choose the program file of chibipop')).toBeVisible();
    await form.getByLabel('Path of chibipop').fill(chibipop);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toBeHidden();

    await page.goto('/settings?tab=computer');
    await expect(page.getByLabel('Path of chibipop')).toHaveValue(chibipop);

    await rm(chibipop);
    await page.goto('/programs');
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(page.getByText('空の詩 started')).toBeVisible();
    await expect(page.getByText(/chibipop did not start\. .*does not exist/)).toBeVisible();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
