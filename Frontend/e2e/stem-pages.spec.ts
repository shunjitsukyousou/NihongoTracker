import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './test';

async function send<T>(request: APIRequestContext, path: string, data: object): Promise<T> {
  const answer = await request.post(`/api/stem/${path}`, { data });
  expect(answer.ok(), await answer.text()).toBe(true);
  return answer.json();
}

/** A book with two sections, and one log: numbers 1 to 4 of the first section, and 3 is wrong. */
async function addStudy(request: APIRequestContext) {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const { _id: id } = await send<{ _id: string }>(request, 'resources', {
    title: 'Book', kind: 'textbook', level: 3, topics: [topic('Combinatorics')],
  });
  const book = await send<{ sections: { _id: string }[] }>(request, `resources/${id}/sections/bulk`, { text: 'One\nTwo' });
  const [one, two] = book.sections.map((section) => section._id);
  const log = await send<{ _id: string; exercises: { exerciseId: string }[] }>(request, 'logs', {
    date: '2026-03-10T15:00:00Z', resourceId: id, sections: [one], minutes: 90, note: 'first study',
    exercises: [1, 2, 3, 4].map((number) => ({
      where: { sectionId: one, number }, topics: [topic('Combinatorics')], difficulty: 2, result: number === 3 ? 'wrong' : 'right',
    })),
  });
  return { id, topic, one, two, log };
}

test('finds, changes, and deletes logs in the list', async ({ page, request }) => {
  const study = await addStudy(request);
  await send(request, 'logs', { date: '2026-03-12T15:00:00Z', topics: [study.topic('Kinematics')], minutes: 30, note: 'free fall' });
  await page.goto('/stem/resources');
  await page.getByRole('link', { name: 'Logs' }).click();
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('Kinematics');

  // The rows of a log open on a press, and lead to the exercise.
  const book = page.getByRole('article', { name: 'Book' });
  await book.getByRole('button', { name: '4 exercises, 3 right' }).click();
  await book.getByRole('link', { name: 'Exercise 3' }).click();
  await expect(page.getByRole('heading', { name: 'Exercise 3' })).toBeVisible();
  await page.goBack();

  // Filters by text, by a topic above, and by dates.
  await page.getByRole('searchbox', { name: 'Search logs' }).fill('FALL');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('free fall');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Math', exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('first study');
  await page.goto('/stem/logs?from=2026-03-11&to=2026-03-12');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('free fall');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(cards).toHaveCount(2);

  // Two logs at once.
  await page.getByRole('checkbox', { name: 'Select log' }).first().check();
  const bar = page.getByRole('toolbar', { name: 'Selected logs' });
  await bar.getByRole('button', { name: 'Select shown' }).click();
  await expect(bar).toContainText('2 logs selected');
  await bar.getByRole('button', { name: 'Add topics' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Functions', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Updated 2 logs')).toBeVisible();
  await expect(cards.first()).toContainText('Functions');
  await expect(cards.last()).toContainText('Functions');

  await page.getByRole('checkbox', { name: 'Select log' }).first().check();
  await bar.getByRole('button', { name: 'Change date' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Date' }).fill('2026-01-05');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(cards.last()).toContainText('Jan 5, 2026');

  // Edit and delete from the menu of a card.
  await page.getByRole('button', { name: 'Options for the log of Book' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('textbox', { name: 'Note' }).last().fill('changed');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(book).toContainText('changed');
  await page.getByRole('button', { name: 'Options for the log of Book' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toContainText('This also deletes 4 tries of exercises.');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(cards).toHaveCount(1);
});

test('loads more logs at the end of the list', async ({ page, request }) => {
  const { topic } = await addStudy(request);
  for (let day = 1; day <= 24; day += 1)
    await send(request, 'logs', { date: `2026-02-${String(day).padStart(2, '0')}T12:00:00Z`, topics: [topic('Algebra')], minutes: 5 });
  await page.goto('/stem/logs');
  await expect(page.getByText('25 logs')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(20);
  await page.getByRole('article').last().scrollIntoViewIfNeeded();
  await expect(page.getByRole('article')).toHaveCount(25);
});

test('edits an exercise, joins it with another one, and deletes tries', async ({ page, request }) => {
  const study = await addStudy(request);
  await page.goto(`/stem/resources/${study.id}`);
  await page.getByRole('button', { name: 'Exercises', exact: true }).click();
  await page.getByRole('link', { name: 'Exercise 3: wrong' }).click();

  const options = page.getByRole('button', { name: 'Options for the exercise' });
  const dialog = page.getByRole('dialog');
  await options.click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await dialog.getByRole('button', { name: 'Difficulty 5' }).click();
  await dialog.getByRole('textbox', { name: 'Note' }).fill('count twice');
  await dialog.getByRole('checkbox', { name: 'I was unsure' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Difficulty 5 of 5')).toBeVisible();
  await expect(page.getByText('count twice')).toBeVisible();

  // The result of the try was a mistake.
  await page.getByRole('button', { name: /^Options for the try of/ }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await dialog.getByRole('button', { name: 'Right' }).click();
  await dialog.getByRole('textbox', { name: 'Minutes' }).fill('4');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('First try · 4 min')).toBeVisible();

  // A new number gives another address. A number that has tries asks first.
  const before = page.url();
  await options.click();
  await page.getByRole('menuitem', { name: 'Move' }).click();
  await dialog.getByRole('textbox', { name: 'Number' }).fill('9');
  await dialog.getByRole('button', { name: 'Move' }).click();
  await expect(page.getByRole('heading', { name: 'Exercise 9' })).toBeVisible();
  expect(page.url()).not.toBe(before);
  await options.click();
  await page.getByRole('menuitem', { name: 'Move' }).click();
  await dialog.getByRole('textbox', { name: 'Number' }).fill('4');
  await dialog.getByRole('button', { name: 'Move' }).click();
  const question = page.getByRole('dialog').filter({ hasText: 'Join both exercises?' });
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Number' })).toHaveValue('4');
  await dialog.getByRole('button', { name: 'Move' }).click();
  await question.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: 'Exercise 4' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '2 tries' })).toBeVisible();
  await expect(page.getByText('Difficulty 2 of 5')).toBeVisible();

  // The exercise goes with its last try.
  for (const heading of ['1 try', null]) {
    await page.getByRole('button', { name: /^Options for the try of/ }).first().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    if (heading) await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'Exercise 1: right' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Exercise 4/ })).toHaveCount(0);
});

test('shows a topic with everything below it', async ({ page, request }) => {
  const study = await addStudy(request);
  await page.goto('/stem/topics');
  await page.getByRole('link', { name: 'Math', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Math' })).toBeVisible();
  await expect(page.getByText('1 h 30 min').first()).toBeVisible();
  await page.getByRole('link', { name: 'Combinatorics' }).click();
  await expect(page.getByRole('heading', { name: 'Combinatorics' })).toBeVisible();

  // Wrong exercises are first.
  const exercises = page.getByRole('region', { name: 'Exercises' }).getByRole('link');
  await expect(exercises.first()).toHaveText('Exercise 3');
  await expect(page.getByRole('link', { name: 'Book' }).first()).toHaveAttribute('href', `/stem/resources/${study.id}`);
  await expect(page.getByRole('article', { name: 'Book' })).toBeVisible();

  // The menu is the one of the tree. After a delete, the page of the parent opens.
  await page.getByRole('button', { name: 'Options for the topic' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Math' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Exercises' }).getByRole('link')).toHaveCount(4);
});

test('keeps the logs of a deleted resource', async ({ page, request }) => {
  const study = await addStudy(request);
  await page.goto(`/stem/resources/${study.id}?tab=logs`);
  await expect(page.getByRole('article', { name: 'Book' })).toBeVisible();
  await page.getByRole('button', { name: 'Options for the resource' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const deleted = page.waitForResponse((answer) => answer.request().method() === 'DELETE');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  expect((await deleted).ok()).toBe(true);
  await page.goto('/stem/logs');
  const card = page.getByRole('article', { name: 'Book' });
  await expect(card).toContainText('One');
  await expect(card.getByRole('link', { name: 'Book' })).toHaveCount(0);
  await card.getByRole('button', { name: '4 exercises, 3 right' }).click();
  await card.getByRole('link', { name: 'Exercise 1' }).click();
  await expect(page.getByText('Book › One')).toBeVisible();
});
