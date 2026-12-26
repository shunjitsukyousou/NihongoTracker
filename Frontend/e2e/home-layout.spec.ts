import type { Page } from '@playwright/test';
import { addLog, expect, test } from './test';

const titles = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();

test('moves and hides the blocks of Home', async ({ page, request }) => {
  await addLog(request, { type: 'reading', time: 30 });
  await page.goto('/');
  const activity = page.getByRole('region', { name: 'Activity' });
  await expect(activity).toBeVisible();
  await page.getByRole('button', { name: 'Edit Home' }).click();
  const editor = page.locator('dialog[open]');
  const rows = editor.getByRole('listitem');
  await expect(rows).toHaveCount(7);
  await expect(rows.first()).toContainText('Today');

  // The keyboard moves a block too: Space takes it, and Space again puts it down.
  const move = editor.getByRole('button', { name: 'Move Activity' });
  await move.focus();
  await page.keyboard.press('Space');
  for (let step = 0; step < 3; step += 1) {
    await page.waitForTimeout(100);
    await page.keyboard.press('ArrowUp');
  }
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await expect(rows.first()).toContainText('Activity');
  await editor.getByRole('button', { name: 'Hide This month' }).click();
  await editor.getByRole('button', { name: 'Done' }).click();
  await expect(activity).toBeVisible();
  await expect.poll(async () => (await titles(page))[0]).toBe('Activity');

  // The server keeps the order for the other computers.
  await expect
    .poll(async () => (await (await request.get('/api/users/me')).json()).settings.homeLayout.slice(0, 2))
    .toEqual([{ id: 'activity', visible: true }, { id: 'today', visible: true }]);
  await page.reload();
  await expect(activity).toBeVisible();
  expect((await titles(page))[0]).toBe('Activity');
  await page.getByRole('button', { name: 'Edit Home' }).click();
  await editor.getByRole('button', { name: 'Reset' }).click();
  await expect(rows.first()).toContainText('Today');
  await expect(editor.getByRole('button', { name: 'Hide This month' })).toBeVisible();
});

test('says when something waits in a hidden block', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const layout = [{ id: 'waiting', visible: false }];
  expect((await request.patch('/api/users/settings/home-layout', { data: { layout } })).ok()).toBe(true);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Activity' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'due' })).toHaveCount(0);

  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const date = new Date(Date.now() - 5 * 86_400_000).toISOString();
  const book = await (await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3 } })).json();
  const { sections } = await (
    await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits' } })
  ).json();
  const exercise = { where: { sectionId: sections[0]._id, number: 1 }, topics: [topic], difficulty: 3, result: 'wrong' };
  const log = { resourceId: book._id, sections: [sections[0]._id], date, exercises: [exercise] };
  const added = await request.post('/api/stem/logs', { data: log });
  expect(added.ok(), await added.text()).toBe(true);
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: '1 review due' })).toBeVisible();
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Reviews due' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Reviews due' })).toHaveCount(0);
});
