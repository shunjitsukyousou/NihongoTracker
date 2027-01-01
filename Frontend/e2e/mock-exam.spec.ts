import type { Page } from '@playwright/test';
import { expect, test } from './test';

const MATH = '57e000000000010000000000';

/** The problems of the saved exam. The text on the screen changes when its formulas load. */
const problems = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('mockExam')!).state.run.questions.map(({ card }: { card: { question: string } }) => card.question) as string[]);
const handIn = async (page: Page) => {
  await page.getByRole('button', { name: 'Hand in', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hand in' }).click();
};

test('takes a mock exam in any order, also after a reload, and shows its result', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}&tab=mock`);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('1 of 48')).toBeVisible();
  const field = page.getByRole('textbox', { name: 'Answer' });
  await field.fill('surely wrong');
  await field.press('Enter');
  await expect(page.getByText('2 of 48')).toBeVisible();
  await page.getByRole('button', { name: 'Mark', exact: true }).click();
  await page.getByRole('button', { name: 'Question 48' }).click();
  await expect(page.getByText('2.5 points, 1 answered')).toBeVisible();

  const before = await problems(page);
  await page.reload();
  await expect(page.getByText('48 of 48')).toBeVisible();
  expect(await problems(page)).toEqual(before);
  await page.getByRole('button', { name: 'Question 1, answered' }).click();
  await expect(field).toHaveValue('surely wrong');

  await handIn(page);
  const result = page.getByRole('region', { name: 'Result' });
  await expect(result.getByText('0 / 100')).toBeVisible();
  await expect(result.getByText('You answered surely wrong')).toBeVisible();
  await expect(result.getByRole('button', { name: 'Question 1, missed' })).toBeVisible();
  await expect(result.getByRole('button', { name: 'Question 2, no answer' })).toBeVisible();
  await result.getByRole('button', { name: 'Count as right' }).click();
  await expect(result.getByText('2 / 100')).toBeVisible();
  await result.getByRole('button', { name: 'All exams' }).click();
  await expect(page.getByRole('row').filter({ hasText: '2 / 100' })).toBeVisible();
});

test('hands the exam in when the time is over', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}&tab=mock`);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('textbox', { name: 'Answer' }).fill('1');
  await page.clock.setFixedTime(Date.now() + 61 * 60_000);
  await expect(page.getByRole('region', { name: 'Result' }).getByText('1:00:00 / 1:00:00')).toBeVisible();
});

test('only the subjects with an exam have the tab', async ({ page }) => {
  await page.goto('/quiz?channel=ja&tab=mock');
  await expect(page.getByRole('textbox', { name: 'Message #japanese' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mock exam' })).toHaveCount(0);
});

test('takes an exam with the choices A to D, and remembers the switch', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}&tab=mock`);
  await page.getByRole('button', { name: 'Choose A to D' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Choose A to D' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('1 of 48')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Answer' })).toHaveCount(0);
  const cards = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('mockExam')!).state.run.questions.map(({ card }: { card: { options: string[]; answers: string[] } }) => card));
  expect(cards.every(({ options }: { options: string[] }) => options.length === 4)).toBe(true);
  const right = cards[0].options.indexOf(cards[0].answers[0]);
  await page.keyboard.press('ABCD'[right].toLowerCase());
  await page.getByRole('button', { name: 'Next' }).click();
  await page.keyboard.press(cards[1].options.indexOf(cards[1].answers[0]) === 0 ? 'b' : 'a');
  await expect(page.getByText('2 points, 2 answered')).toBeVisible();

  await handIn(page);
  const result = page.getByRole('region', { name: 'Result' });
  await expect(result.getByText('2 / 100')).toBeVisible();
  await expect(result.getByRole('button', { name: 'Question 2, missed' })).toBeVisible();
  await result.getByRole('button', { name: 'All exams' }).click();
  await expect(page.getByRole('row').filter({ hasText: '2 / 100' })).toContainText('A to D');
});
