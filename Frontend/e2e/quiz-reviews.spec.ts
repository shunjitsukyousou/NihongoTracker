import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './test';

const MATH = '57e000000000010000000000';
/** The quiz "minus-square" of the app, which asks for $(-6)^2$ or $-6^2$. */
const QUIZ = '88224ff79199c175fa38f4a4';

/** A report with right answers, some days ago. */
async function addReport(request: APIRequestContext, days: number, answers: number) {
  const moment = new Date(Date.now() - days * 86_400_000).toISOString();
  const answer = { deckId: QUIZ, question: '$-2^2$', answer: '$-4$', note: '', typed: '-4', right: true, tries: 1, seconds: 4, generated: true };
  const report = { channel: MATH, title: 'Squares', startedAt: moment, endedAt: moment, answers: Array(answers).fill(answer) };
  expect((await request.post('/api/quiz/reports', { data: report })).status()).toBe(201);
}

const chat = (page: Page) => page.getByRole('list', { name: 'Messages' });

async function answerLast(page: Page) {
  const text = await chat(page).locator('annotation').last().textContent();
  const [, minus, base] = /^(?:(\(-)|-)(\d+)/.exec(text ?? '') ?? [];
  const field = page.getByRole('textbox', { name: 'Message #math' });
  await field.fill(`${(minus ? 1 : -1) * Number(base) ** 2}`);
  await field.press('Enter');
}

test('a quiz comes back on a later day, and a check makes it learned', async ({ page, request }) => {
  await addReport(request, 2, 3);
  await page.goto('/');
  const card = page.getByRole('region', { name: 'Quizzes to review' });
  await expect(card).toContainText('1 quiz to review');
  await card.getByRole('link', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Review 1 quiz' }).click();
  await expect(chat(page).getByText('1 of 2')).toBeVisible();
  await expect(chat(page).getByText('负号与平方')).toHaveCount(0);
  await answerLast(page);
  await expect(chat(page).getByText('2 of 2').first()).toBeVisible();
  await expect(chat(page).getByText('负号与平方')).toBeVisible();
  await answerLast(page);
  await expect(chat(page).getByText('Report: Review in #math')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Review 1/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await page.getByLabel('Search the quizzes').fill('minus-square');
  await expect(page.getByText(/learned, comes back/)).toBeVisible();
});

test('a missed quiz comes again in the same review', async ({ page, request }) => {
  await addReport(request, 2, 3);
  await page.goto(`/quiz?channel=${MATH}`);
  const field = page.getByRole('textbox', { name: 'Message #math' });
  await field.fill('!review');
  await field.press('Enter');
  await expect(chat(page).getByText('1 of 2')).toBeVisible();
  await field.fill('s');
  await field.press('Enter');
  await expect(chat(page).getByText('2 of 4')).toBeVisible();
  for (const next of ['3 of 4', '4 of 4']) {
    await answerLast(page);
    await expect(chat(page).getByText(next).last()).toBeVisible();
  }
  await answerLast(page);
  await expect(chat(page).getByText('Report: Review in #math')).toBeVisible();
  await field.fill('!review');
  await field.press('Enter');
  await expect(chat(page).getByText('Nothing to review in #math today.')).toBeVisible();
});
