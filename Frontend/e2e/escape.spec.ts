import { addLog, expect, test } from './test';

test('closes the dialogs of the goals one after another', async ({ page, request }) => {
  await request.post('/api/goals/daily', { data: { type: 'chars', target: 5000 } });
  await page.goto('/user/learner/goals');
  await page.getByRole('button', { name: 'Manage Goals' }).first().click();
  const goals = page.getByRole('heading', { name: 'Manage Goals' });
  const question = page.getByRole('heading', { name: 'Delete daily goal?' });
  await page.locator('dialog.modal-open').locator('button.text-error, button.btn-error').first().click();
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(goals).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(goals).toBeHidden();
});

test('closes the question before the delete of a tag', async ({ page, request }) => {
  await request.post('/api/tags', { data: { name: 'Study', color: '#3b82f6' } });
  await page.goto('/settings?tab=preferences');
  await page.getByRole('button', { name: 'Delete tag' }).click();
  const question = page.getByRole('heading', { name: 'Delete tag?' });
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(page.getByText('Study', { exact: true })).toBeVisible();
});

test('closes the question of a menu with one press', async ({ page, request }) => {
  const mediaData = { contentTitleNative: '長い話' };
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData, chars: 3000, time: 20 });
  await page.goto('/user/learner/list');
  const status = page.getByRole('button', { name: 'Set status' });
  const remove = page.getByRole('menuitem', { name: 'Remove from list' });
  await status.click();
  await remove.click();
  const question = page.getByRole('heading', { name: 'Remove from your list?' });
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(remove).toBeHidden();
  await expect(status).toBeFocused();
});

test('closes the question before a title leaves the list, below the search', async ({ page, request }) => {
  const mediaData = { contentTitleNative: '長い話' };
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData, chars: 3000, time: 20 });
  await page.goto('/user/learner/list');
  await page.getByRole('button', { name: 'Set status' }).click();
  await page.getByRole('menuitem', { name: 'Remove from list' }).click();
  const question = page.getByRole('heading', { name: 'Remove from your list?' });
  const search = page.getByPlaceholder('Search media...');
  await expect(question).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(search).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
});

test('keeps a changed line, and closes one without a change', async ({ page, request }) => {
  const answer = await request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } });
  await page.goto(`/vn/${(await answer.json()).contentId}`);
  const open = page.getByRole('button', { name: 'Save a line' });
  const line = page.getByRole('dialog').getByLabel('Line');
  await open.click();
  await expect(line).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(line).toBeHidden();

  await open.click();
  await line.fill('空が青い。');
  // The browser closes a dialog after some presses, also when the page prevents each one.
  for (let press = 0; press < 5; press++) await page.keyboard.press('Escape');
  await expect(line).toHaveValue('空が青い。');
  await expect(line).toBeVisible();
});
