import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './test';

test('starts meikipop with each program until the owner turns it off', async ({ page, request }) => {
  const root = await mkdtemp(join(tmpdir(), 'nihongotracker-meikipop-'));
  const meikipop = join(root, 'meikipop-test.exe');
  const game = process.platform === 'win32' ? 'C:\\Windows\\System32\\whoami.exe' : '/bin/true';
  try {
    await writeFile(meikipop, 'no program');
    await request.put('/api/programs/vn/v1', { data: { path: game, media: { title: { contentTitleNative: '空の詩' } } } });
    await page.goto('/library');
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(page.getByText('空の詩 started')).toBeVisible();
    await expect(page.getByText(/meikipop did not start/)).toHaveCount(0);

    await request.put('/api/programs/meikipop', { data: { path: meikipop } });
    await rm(meikipop);
    await page.reload();
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(page.getByText(/meikipop did not start\. .*does not exist/)).toBeVisible();

    const meikipopSwitch = page.getByRole('menuitemcheckbox', { name: 'Start meikipop too' });
    await page.getByRole('button', { name: 'Actions for 空の詩' }).click();
    await expect(meikipopSwitch).toBeChecked();
    await meikipopSwitch.click();
    await page.reload();
    await page.getByRole('button', { name: 'Actions for 空の詩' }).click();
    await expect(meikipopSwitch).not.toBeChecked();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(page.getByText('空の詩 started')).toBeVisible();
    await expect(page.getByText(/meikipop did not start/)).toHaveCount(0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
