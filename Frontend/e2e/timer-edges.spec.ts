import type { Page } from '@playwright/test';
import { expect, test } from './test';

async function pickTopic(page: Page) {
  await page.getByRole('button', { name: 'Topic', exact: true }).first().click();
  await page.getByRole('dialog').getByPlaceholder(/./).first().fill('Algebra');
  await page.getByRole('dialog').getByRole('button', { name: /Algebra/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Select', exact: true }).click();
}

test('logs a timer that started with nothing selected', async ({ page, request }) => {
  await page.clock.install();
  await page.goto('/stem');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Problem 1' })).toBeVisible();
  for (const answer of ['Right', 'Wrong']) {
    await page.clock.fastForward(120_000);
    await page.getByRole('button', { name: answer, exact: true }).click();
  }
  await expect(page.getByText('1 of 2 right')).toBeVisible();
  await page.getByRole('button', { name: 'Stop and log' }).click();

  // The user names the topic only now, and both rows and their times stay.
  await pickTopic(page);
  const results = page.getByRole('button', { name: /^Result of exercise/ });
  await expect(results).toHaveCount(2);
  for (const group of await page.getByRole('group', { name: /^Difficulty of exercise/ }).all())
    await group.getByRole('button', { name: 'Difficulty 3' }).click();
  await page.getByRole('textbox', { name: /^Where exercise/ }).last().fill('Sheet 1');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page).toHaveURL(/\/stem\/logs$/);
  const [log] = (await (await request.get('/api/stem/logs')).json()).logs;
  expect(log.exercises.map((row: { result: string }) => row.result)).toEqual(['right', 'wrong']);
  expect(log.minutes).toBe(4);
});

test('keeps the keys of an open list, and saves a timer of a deleted resource', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const data = { title: 'Calculus', kind: 'textbook', level: 3, topics: [topic] };
  const book = await (await request.post('/api/stem/resources', { data })).json();
  await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits\nSeries' } });
  await page.clock.install();
  await page.goto(`/stem/resources/${book._id}`);
  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'First exercise' })).toHaveValue('1');
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  const title = page.getByRole('region', { name: 'Current problem' }).getByRole('heading');
  await page.getByRole('button', { name: 'Section', exact: true }).click();
  await page.keyboard.press('r');
  await page.getByRole('option', { name: 'Series' }).focus();
  await page.keyboard.press('w');
  await page.keyboard.press('Escape');
  await expect(title).toHaveText('Exercise 1');

  await page.clock.fastForward(60_000);
  await page.getByRole('button', { name: 'Right', exact: true }).click();
  await request.delete(`/api/stem/resources/${book._id}`);
  await page.reload();
  await page.getByRole('button', { name: 'Stop and log' }).click();
  // The page asks the server some times before it knows that the resource is gone.
  await expect(page.getByRole('textbox', { name: /^Where exercise/ })).toHaveValue('Calculus, exercise 1', { timeout: 15_000 });
  await pickTopic(page);
  await page.getByRole('group', { name: /^Difficulty of exercise/ }).getByRole('button', { name: 'Difficulty 3' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page).toHaveURL(/\/stem\/logs$/);
  const [log] = (await (await request.get('/api/stem/logs')).json()).logs;
  expect(log.exercises[0]).toMatchObject({ seconds: expect.any(Number), where: { resourceId: null, text: 'Calculus, exercise 1' } });
});

test('discards a timer on its own screen', async ({ page }) => {
  await page.goto('/stem');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('button', { name: 'Discard session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('heading', { name: 'No active timer' })).toBeVisible();
});
