import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './test';

/** A book with one section of the chain rule. It has four exercises, and the user got the second one wrong. */
async function addBook(request: APIRequestContext) {
  const topics = await (await request.get('/api/stem/topics')).json();
  const skill = topics.find((other: { name: string }) => other.name === 'Chain rule')._id as string;
  const book = await (await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3 } })).json();
  const { sections } = await (
    await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'The chain rule' } })
  ).json();
  const section = sections[0]._id as string;
  await request.patch(`/api/stem/sections/${section}`, { data: { topics: [skill], exerciseCount: 4 } });
  const row = (number: number, result: string) => ({ where: { sectionId: section, number }, topics: [skill], result });
  const log = { resourceId: book._id, sections: [section], exercises: [row(1, 'right'), { ...row(2, 'wrong'), cause: 'calculation' }] };
  expect((await request.post('/api/stem/logs', { data: log })).ok()).toBe(true);
  return { skill, section, book: book._id as string };
}

test('practices tried and new exercises of a skill', async ({ page, request }) => {
  const { skill } = await addBook(request);
  await page.goto(`/stem/topics/${skill}`);
  await page.getByRole('link', { name: 'Practice', exact: true }).click();
  await expect(page.getByText('2 tried, 2 new')).toBeVisible();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('button', { name: 'Start 2' }).click();

  const run = page.getByRole('article', { name: 'Practice' });
  const title = run.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Exercise 3');
  await expect(run).toContainText('Not tried yet');
  await expect(run.getByRole('button', { name: 'Add note' })).toHaveCount(0);
  await run.getByRole('button', { name: 'Wrong' }).click();
  await expect(title).toHaveText('Exercise 4');

  // The needs of the skill show only for a mistake with a concept.
  const why = page.getByRole('region', { name: 'The last answer' });
  const needs = page.getByRole('region', { name: 'Needs that are not solid' });
  await expect(why).toContainText('Why did you get Exercise 3 wrong?');
  await expect(needs).toHaveCount(0);
  await why.getByRole('button', { name: 'Concept' }).click();
  await expect(needs.getByRole('listitem')).toHaveCount(2);
  await expect(needs).toContainText('Composition of functions');

  // A reload keeps the practice, and an undo takes the new exercise back.
  await page.reload();
  await expect(title).toHaveText('Exercise 4');
  await page.keyboard.press('z');
  await expect(title).toHaveText('Exercise 3');
  const saved = async () => (await (await request.get(`/api/stem/exercises?topic=${skill}`)).json()).length;
  await expect.poll(saved).toBe(2);
  await page.keyboard.press('w');
  await expect(title).toHaveText('Exercise 4');
  await why.getByRole('button', { name: 'Concept' }).click();
  await expect(needs).toBeVisible();
  await page.keyboard.press('r');

  await expect(page.getByRole('heading', { name: 'Practice done' })).toBeVisible();
  await expect(page.getByText('1 right, 1 wrong')).toBeVisible();
  await expect(needs.getByRole('link', { name: 'Composition of functions' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('4 tried, 0 new')).toBeVisible();
  await expect(page.getByText('No exercises here.')).toBeVisible();
  await page.getByRole('button', { name: 'Mix' }).click();
  await expect(page.getByRole('button', { name: 'Start 4' })).toBeVisible();
});

test('chooses the skills of a practice', async ({ page, request }) => {
  await addBook(request);
  await page.goto('/stem/reviews');
  await page.getByRole('link', { name: 'Practice' }).click();
  await page.getByRole('button', { name: 'Choose skills' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('chain rule');
  await dialog.getByRole('button', { name: 'Chain rule Math › Calculus' }).click();
  await dialog.getByRole('button', { name: 'Select' }).click();
  await expect(page.getByRole('button', { name: 'Start 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Chain rule' }).click();
  await expect(page.getByRole('button', { name: /^Start/ })).toHaveCount(0);
});

test('lists the mistakes by skill and by reason', async ({ page, request }) => {
  const { skill, section, book } = await addBook(request);
  const redo = [{ where: { sectionId: section, number: 2 }, result: 'right' }, { where: { sectionId: section, number: 3 }, topics: [skill], result: 'wrong' }];
  expect((await request.post('/api/stem/logs', { data: { resourceId: book, sections: [section], exercises: redo } })).ok()).toBe(true);
  await page.goto('/stem/reviews');
  await page.getByRole('link', { name: 'Mistakes' }).click();
  const group = page.getByRole('region', { name: 'Chain rule' });
  await expect(group).toContainText('1 of 2 still wrong');
  await expect(group.getByRole('listitem')).toHaveText([/Exercise 3.*1 of 1 try wrong/, /Exercise 2.*1 of 2 tries wrong · Calculation/]);
  await page.getByRole('button', { name: 'Calculation' }).click();
  await expect(group.getByRole('listitem')).toHaveText([/Exercise 2/]);
  await page.getByRole('button', { name: 'No reason' }).click();
  await expect(group.getByRole('listitem')).toHaveText([/Exercise 3/]);
  await page.getByRole('button', { name: 'Concept' }).click();
  await expect(page.getByText('No mistakes here')).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await group.getByRole('link', { name: 'Practice Chain rule' }).click();
  await expect(page.getByText('3 tried, 1 new')).toBeVisible();
});

test('shows the needs after a mistake in the log form', async ({ page, request }) => {
  const { section, book } = await addBook(request);
  await page.goto(`/stem/log?resource=${book}&section=${section}`);
  const line = page.getByRole('textbox', { name: 'Exercises in one line' });
  await line.fill('3 to 4, wrong: 3');
  await line.press('Enter');
  const needs = page.getByRole('region', { name: 'Needs that are not solid' });
  const why = page.getByRole('group', { name: 'Why exercise 3 went wrong' });
  await why.getByRole('button', { name: 'Misread' }).click();
  await expect(needs).toHaveCount(0);
  await why.getByRole('button', { name: 'Concept' }).click();
  await expect(needs).toContainText('Composition of functions');
});
