import type { Page } from '@playwright/test';
import { expect, test } from './test';

async function startTimer(page: Page) {
  await page.goto('/stem/session?start=1');
  const reported = page.waitForResponse((answer) => answer.url().endsWith('/breaks/timer') && answer.request().postData()!.includes('true'));
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await reported;
}

const question = (page: Page) => page.getByRole('dialog').filter({ hasText: 'The app stopped while your timer ran' });
const problem = (page: Page) => page.getByRole('region', { name: 'Current problem' });

test('pauses the timer where the app stopped', async ({ page, server }) => {
  await startTimer(page);
  await server.crash();
  await page.reload();
  await question(page).getByRole('button', { name: 'Leave it out' }).click();
  await expect(question(page)).toBeHidden();
  await expect(problem(page).getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.reload();
  await expect(problem(page).getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test('counts the time after a crash when the owner wants it', async ({ page, server }) => {
  await startTimer(page);
  await server.crash();
  await page.goto('/');
  await question(page).getByRole('button', { name: 'Count it' }).click();
  await expect(question(page)).toBeHidden();
  await page.goto('/stem/session');
  await expect(problem(page).getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test('asks nothing without a crash', async ({ page }) => {
  await startTimer(page);
  await page.reload();
  await expect(problem(page).getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(question(page)).toBeHidden();
});
