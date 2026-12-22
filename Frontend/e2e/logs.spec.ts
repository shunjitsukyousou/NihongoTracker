import type { Page } from '@playwright/test';
import { addLog, expect, test } from './test';

/** Opens the edit form of the only log on the profile. The first page of a new browser can be the profile. */
async function openEdit(page: Page) {
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Podcast' });
  await log.getByRole('button', { name: 'Log options' }).click();
  await log.getByRole('button', { name: 'Edit', exact: true }).click();
  return page.getByRole('dialog').filter({ hasText: 'Update Log' });
}

test('creates a log', async ({ page }) => {
  await page.goto('/log');
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await page.getByPlaceholder('Search for media...').fill('Podcast');
  await page.getByPlaceholder('Hours').fill('1');
  await page.getByPlaceholder('Minutes').fill('30');
  const saved = page.waitForResponse((answer) => answer.request().method() === 'POST' && new URL(answer.url()).pathname === '/api/logs');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  expect((await saved).ok()).toBe(true);

  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Podcast' });
  await expect(log).toContainText('1h 30m');
  await expect(log).toContainText('XP');
});

test('edits a log', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  let form = await openEdit(page);
  await expect(form.getByPlaceholder('Minutes')).toHaveValue('30');
  await form.getByPlaceholder('Minutes').fill('45');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('article', { name: 'Log entry: Podcast' })).toContainText('45m');

  // The server has the new time, not only the page.
  form = await openEdit(page);
  await expect(form.getByPlaceholder('Minutes')).toHaveValue('45');
});
