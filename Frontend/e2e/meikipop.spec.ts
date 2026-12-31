import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './test';

test('asks for the path of meikipop once and says when it does not start', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-meikipop-'));
  const meikipop = join(root, 'meikipop-test.exe');
  const game = process.platform === 'win32' ? 'C:\\Windows\\System32\\whoami.exe' : '/bin/true';
  try {
    await writeFile(meikipop, 'no program');
    await request.put('/api/programs/vn/v1', { data: { path: game, media: { title: { contentTitleNative: '空の詩' } } } });
    await page.goto('/programs');
    await page.getByRole('button', { name: 'Edit program' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Start meikipop too').check();
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Choose the program file of meikipop')).toBeVisible();
    await form.getByLabel('Path of meikipop').fill(meikipop);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toBeHidden();

    await page.goto('/settings?tab=computer');
    await expect(page.getByLabel('Path of meikipop')).toHaveValue(meikipop);

    await rm(meikipop);
    await page.goto('/programs');
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(page.getByText('空の詩 started')).toBeVisible();
    await expect(page.getByText(/meikipop did not start\. .*does not exist/)).toBeVisible();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
