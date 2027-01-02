import type { Page } from '@playwright/test';
import { expect, test } from './test';

const MATH = '57e000000000010000000000';
const chat = (page: Page) => page.getByRole('list', { name: 'Messages' });

async function send(page: Page, text: string) {
  const field = page.getByRole('textbox', { name: 'Message #math' });
  await field.fill(text);
  await field.press('Enter');
}

const tab = (page: Page, name: string) => page.getByRole('group', { name: 'Part of the channel' }).getByRole('button', { name });

test('a wrong question does not count, and waits in the reports', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}`);
  await send(page, '!quiz minus-square 1');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await send(page, 's');
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();
  await chat(page).getByRole('button', { name: 'Wrong question' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'What is wrong?' });
  await form.getByLabel('What is wrong?').fill('The sign is odd');
  await form.getByRole('button', { name: 'Report' }).click();
  await expect(chat(page).getByText('Not counted')).toBeVisible();

  await tab(page, 'Mistakes').click();
  await expect(page.getByText('No mistakes.')).toBeVisible();
  await tab(page, 'Reports').click();
  const waiting = page.getByRole('region', { name: 'Wrong questions' });
  await expect(waiting.getByText('The sign is odd')).toBeVisible();
  await waiting.getByRole('button', { name: 'Copy all' }).click();
  const copied = page.getByRole('dialog').filter({ hasText: 'Wrong questions' });
  await expect(copied.getByRole('textbox')).toHaveValue(/Quiz: minus-square[\s\S]*Problem: The sign is odd/);
  await page.keyboard.press('Escape');
  await waiting.getByRole('button', { name: 'Solved' }).click();
  await expect(waiting).toBeHidden();
  await expect(page.getByText('0 of 0 (0%)')).toBeVisible();
  await page.getByRole('button', { name: 'Count it again' }).click();
  await expect(page.getByText('0 of 1 (0%)')).toBeVisible();
  await tab(page, 'Mistakes').click();
  await expect(page.getByText('Missed 1 time')).toBeVisible();
});

test('a quiz waits without the time limit, also after a reload', async ({ page }) => {
  await page.clock.install();
  await page.goto(`/quiz?channel=${MATH}`);
  await page.getByLabel('Time limit').uncheck();
  await page.reload();
  await expect(page.getByLabel('Time limit')).not.toBeChecked();
  await send(page, '!quiz minus-square 1');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await page.clock.runFor(120_000);
  await expect(chat(page).getByText("Time's up!")).toHaveCount(0);
  await page.getByLabel('Time limit').check();
  await page.clock.runFor(60_000);
  await expect(chat(page).getByText("Time's up!")).toBeVisible();
});
