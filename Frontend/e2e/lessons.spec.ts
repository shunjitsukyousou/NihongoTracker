import type { Page } from '@playwright/test';
import { expect, test } from './test';

const MATH = '57e000000000010000000000';
const chat = (page: Page) => page.getByRole('list', { name: 'Messages' });

async function send(page: Page, text: string) {
  const field = page.getByRole('textbox', { name: 'Message #math' });
  await field.fill(text);
  await field.press('Enter');
}

test('shows a lesson before the first quiz that needs it, and again after a miss', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}`);
  await send(page, '!quiz circle-radius 2');
  const lesson = page.getByRole('dialog').filter({ hasText: '圆的标准方程' });
  await expect(lesson.getByText('要点')).toBeVisible();
  await expect(lesson.getByText('易错')).toBeVisible();
  const example = lesson.getByRole('region', { name: 'Example' });
  await expect(example.getByText('输入半径。')).toBeVisible();
  await lesson.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText('1 of 2')).toBeVisible();

  await send(page, 's');
  await expect(chat(page).getByText('2 of 2')).toBeVisible();
  await chat(page).getByRole('button', { name: 'Lesson', exact: true }).click();
  await expect(lesson).toBeVisible();
  await lesson.getByRole('button', { name: 'Close' }).first().click();
  await send(page, 's');
  await expect(chat(page).getByText('Report: 由标准方程求半径')).toBeVisible();

  // Another quiz with the same lesson starts at once.
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();
  await send(page, '!quiz circle-center 1');
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await send(page, '!lesson circle-general-center');
  await expect(page.getByRole('dialog').filter({ hasText: '圆的一般方程' })).toBeVisible();
});

test('the list has a button for each lesson', async ({ page, request }) => {
  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'zh'] } });
  await page.goto('/quiz?channel=zh&tab=quizzes');
  await page.getByLabel('Search the quizzes').fill('ba-sentences');
  await page.getByRole('button', { name: 'Lesson of 把字句' }).click();
  const lesson = page.getByRole('dialog').filter({ hasText: '把字句' });
  await expect(lesson.getByText('例题')).toBeVisible();
  await expect(lesson.getByRole('region', { name: 'Example' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(lesson).toBeHidden();
});
