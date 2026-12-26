import type { APIRequestContext, Page } from '@playwright/test';
import { choose, expect, test } from './test';

async function addBook(request: APIRequestContext) {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const data = { title: 'Calculus', kind: 'textbook', level: 3, topics: [topic] };
  const book = await (await request.post('/api/stem/resources', { data })).json();
  await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits\nSeries' } });
  return book._id as string;
}

const minutes = (page: Page, count: number) => page.clock.fastForward(count * 60_000);

test('times problems and logs all of them', async ({ page, request, context }) => {
  const book = await addBook(request);
  await page.clock.install();
  await page.goto(`/stem/resources/${book}`);
  await page.getByRole('button', { name: 'Options for Limits' }).click();
  await page.getByRole('menuitem', { name: 'Start timer' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'First exercise' })).toHaveValue('1');
  await dialog.getByRole('textbox', { name: 'First exercise' }).fill('4');
  await dialog.getByRole('button', { name: 'Start', exact: true }).click();

  const problem = page.getByRole('region', { name: 'Current problem' });
  await expect(problem.getByRole('heading')).toHaveText('Exercise 4');
  await minutes(page, 3);
  await expect(problem).toContainText(/3:0\d/);
  await page.keyboard.press('r');
  await expect(problem.getByRole('heading')).toHaveText('Exercise 5');
  // A second press at once changes nothing.
  await page.keyboard.press('w');
  await expect(page.getByText('1 of 1 right')).toBeVisible();
  await minutes(page, 2);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(problem.getByRole('heading')).toHaveText('Exercise 6');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(problem.getByRole('heading')).toHaveText('Exercise 5');
  await expect(problem).toContainText(/2:0\d/);

  // The bar works on other pages, and another window sees the same timer.
  await page.goto('/stem/topics');
  const bar = page.getByRole('region', { name: 'Problem timer' });
  await expect(bar).toContainText('Exercise 5');
  const other = await context.newPage();
  await other.goto('/stem');
  await expect(other.getByRole('region', { name: 'Problem timer' })).toContainText('Exercise 5');
  await bar.getByRole('button', { name: 'Wrong' }).click();
  await expect(other.getByRole('region', { name: 'Problem timer' })).toContainText('Exercise 6');
  await other.close();
  await bar.getByRole('link', { name: 'Open problem timer' }).click();

  await expect(problem.getByRole('heading')).toHaveText('Exercise 6');
  await page.keyboard.press('d');
  await expect(problem.getByRole('heading')).toHaveText('Reading');
  await minutes(page, 10);
  await page.getByRole('button', { name: 'Start problem' }).click();
  await choose(page, 'Section', 'Series');
  await expect(problem.getByRole('heading')).toHaveText('Exercise 1');
  await page.getByRole('button', { name: 'Change the number' }).click();
  await page.getByRole('textbox', { name: 'Exercise number' }).fill('9');
  await page.getByRole('button', { name: 'Set', exact: true }).click();
  await expect(problem.getByRole('heading')).toHaveText('Exercise 9');
  await minutes(page, 4);
  await page.reload();
  await expect(problem.getByRole('heading')).toHaveText('Exercise 9');
  await page.getByRole('button', { name: 'Stop and log' }).click();

  // The problem that ran at the end has no result yet.
  await expect(page.getByRole('textbox', { name: 'Minutes', exact: true })).toHaveValue('19');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Mark it as right or wrong.')).toBeVisible();
  await page.goBack();
  await expect(problem).toContainText('Paused');
  await page.goForward();
  await page.getByRole('button', { name: 'Result of exercise 9: not set' }).click();
  for (const number of [4, 5, 9])
    await page.getByRole('group', { name: `Difficulty of exercise ${number}` }).getByRole('button', { name: 'Difficulty 2' }).click();
  await page.getByRole('button', { name: 'Details of exercise 9' }).click();
  await page.getByRole('textbox', { name: 'Minutes for exercise 9' }).fill('14');
  await expect(page.getByRole('textbox', { name: 'Minutes', exact: true })).toHaveValue('29');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page).toHaveURL(/\/stem\/logs$/);
  await expect(page.getByRole('region', { name: 'Problem timer' })).toHaveCount(0);

  const [log] = (await (await request.get('/api/stem/logs')).json()).logs;
  expect(log.minutes).toBe(29);
  expect(log.sections).toHaveLength(2);
  // The log keeps the real moments, also when the owner changes its time.
  expect(Math.round((Date.parse(log.endedAt) - Date.parse(log.startedAt)) / 60_000)).toBe(19);
  const { exercises } = await (await request.get(`/api/stem/logs/${log._id}`)).json();
  const seconds = exercises.map((exercise: { seconds: number }) => Math.round(exercise.seconds / 60));
  expect(seconds).toEqual([3, 2, 14]);
});

test('asks about a forgotten timer, and discards it', async ({ page }) => {
  await page.clock.install();
  await page.goto('/stem');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Problem 1' })).toBeVisible();
  await minutes(page, 5);
  await page.getByRole('button', { name: 'Right' }).click();
  await minutes(page, 7 * 60);
  await page.getByRole('button', { name: /^End it at/ }).click();
  await expect(page.getByRole('textbox', { name: 'Minutes', exact: true })).toHaveValue('5');
  await page.getByRole('button', { name: 'Discard session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/stem$/);
  await expect(page.getByRole('button', { name: 'Start timer' })).toBeVisible();
});
