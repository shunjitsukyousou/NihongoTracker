import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './test';

/** Adds a book with two sections, and returns the IDs. */
async function addBook(request: APIRequestContext) {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const added = await request.post('/api/stem/resources', {
    data: { title: 'Book', kind: 'textbook', level: 3, topics: [topic('Combinatorics')] },
  });
  const { _id: id } = await added.json();
  const book = await (await request.post(`/api/stem/resources/${id}/sections/bulk`, { data: { text: 'One\nTwo' } })).json();
  return { id, topic, one: book.sections[0]._id as string, two: book.sections[1]._id as string };
}

test('logs exercises, does one again, and edits the log', async ({ page, request }) => {
  const book = await addBook(request);
  await page.goto(`/stem/resources/${book.id}`);
  await page.getByRole('button', { name: 'Options for One' }).click();
  await page.getByRole('menuitem', { name: 'Log' }).click();

  // An empty log shows its error and stays.
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Enter the time or at least one exercise.')).toBeVisible();

  await page.getByRole('textbox', { name: 'Hours' }).fill('1');
  await page.getByRole('textbox', { name: 'Minutes', exact: true }).fill('30');
  await page.getByRole('textbox', { name: 'First page' }).fill('10');
  await page.getByRole('textbox', { name: 'Last page' }).fill('18');
  await page.getByRole('textbox', { name: 'Number of exercises of Combinatorics' }).fill('8');
  await expect(page.getByRole('textbox', { name: 'Number of exercise 8' })).toBeVisible();
  await page.getByRole('button', { name: 'Result of exercise 3: right' }).click();
  await page.getByRole('button', { name: 'Result of exercise 5: right' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('8 exercises need a difficulty: 1, 2, 3, 4, 5, 6, 7, 8.')).toBeVisible();

  // One rating for a range, and another one for a single row.
  await page.getByRole('checkbox', { name: 'Select exercise 1' }).click();
  await page.getByRole('checkbox', { name: 'Select exercise 8' }).click({ modifiers: ['Shift'] });
  const toolbar = page.getByRole('toolbar', { name: 'Selected exercises' });
  await expect(toolbar).toContainText('8 exercises');
  await toolbar.getByRole('button', { name: 'Difficulty 2' }).click();
  await page.getByRole('group', { name: 'Difficulty of exercise 3' }).getByRole('button', { name: 'Difficulty 4' }).click();
  await page.getByRole('button', { name: 'Details of exercise 3' }).click();
  await page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Details of exercise 3' }) })
    .getByRole('textbox', { name: 'Note' }).fill('forgot a square');
  await page.getByRole('button', { name: 'Save log' }).click();

  await expect(page.getByText('STEM log added')).toBeVisible();
  await expect(page.getByText('8 of 8 exercises · 75% right first try · 1 h 30 min')).toBeVisible();

  await page.getByRole('button', { name: 'Awesome!' }).click();
  // Number 3 again: the form knows it, and starts with the same section and the next number.
  await page.getByRole('link', { name: 'Log', exact: true }).click();
  await page.getByRole('button', { name: 'One more exercise of Combinatorics' }).click();
  await expect(page.getByRole('textbox', { name: 'Number of exercise 9' })).toBeVisible();
  await page.getByRole('textbox', { name: 'First number of Combinatorics' }).fill('3');
  await expect(page.getByText(/^Wrong on .* Counts as a review\.$/)).toBeVisible();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('STEM log added').last()).toBeVisible();

  const { logs } = await (await request.get('/api/stem/logs')).json();
  expect(logs).toHaveLength(2);
  expect(logs[0].exercises).toMatchObject([{ source: 'redo', difficulty: 4, note: 'forgot a square', result: 'right' }]);
  expect(logs[1]).toMatchObject({ minutes: 90, pages: { from: 10, to: 18 }, sections: [book.one] });

  // Edit the first log: one row less, another result, and the rest stays.
  await page.goto(`/stem/logs/${logs[1]._id}`);
  await expect(page.getByRole('textbox', { name: 'Hours' })).toHaveValue('1');
  await page.getByRole('button', { name: 'Result of exercise 5: wrong' }).click();
  const count = page.getByRole('textbox', { name: 'Number of exercises of Combinatorics' });
  await count.fill('7');
  await count.press('Enter');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Log saved')).toBeVisible();
  const edited = await (await request.get(`/api/stem/logs/${logs[1]._id}`)).json();
  expect(edited.exercises.map((row: { result: string }) => row.result)).toEqual([
    'right', 'right', 'wrong', 'right', 'right', 'right', 'right',
  ]);
  expect(edited.date).toBe(logs[1].date);
  expect(edited.exercises[0].attemptId).toBe(logs[1].exercises[0].attemptId);
});

test('logs an exercise of two subjects without a resource', async ({ page, request }) => {
  await page.goto('/stem/log');
  await page.getByRole('button', { name: 'Topic', exact: true }).click();
  const topics = page.getByRole('dialog');
  await topics.getByRole('button', { name: 'Kinematics' }).click();
  await topics.getByRole('button', { name: 'Select' }).click();
  await page.getByRole('button', { name: 'One more exercise of Kinematics' }).click();
  await page.getByRole('button', { name: 'Result of exercise 1: right' }).click();
  await page.getByRole('group', { name: 'Difficulty of exercise 1' }).getByRole('button', { name: 'Difficulty 5' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Write where this exercise is, so you can find it for a review.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Where exercise 1 is' }).fill('Fuvest 2024, question 4');

  const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Details of/ }) });
  await row.getByRole('button', { name: /^Details of/ }).click();
  await row.getByRole('button', { name: 'Topic', exact: true }).click();
  const more = page.getByRole('dialog');
  await more.getByRole('button', { name: 'Functions', exact: true }).click();
  await more.getByRole('button', { name: 'Select' }).click();
  await row.getByRole('slider').fill('30');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('STEM log added')).toBeVisible();
  const { logs } = await (await request.get('/api/stem/logs')).json();
  const [exercise] = logs[0].exercises;
  expect(exercise).toMatchObject({ result: 'wrong', difficulty: 5, where: { text: 'Fuvest 2024, question 4' } });
  expect(Object.values(exercise.shares).sort()).toEqual([30, 70]);
});

test('keeps a log after a failed save, and saves it once', async ({ page, request }) => {
  const book = await addBook(request);
  await page.goto(`/stem/log?resource=${book.id}`);
  await page.getByRole('textbox', { name: 'Minutes', exact: true }).fill('45');
  await page.getByRole('textbox', { name: 'Note' }).fill('do not lose this');
  // The server saves the log, but the answer gets lost.
  await page.route('**/api/stem/logs', async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Note' })).toHaveValue('do not lose this');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('STEM log added')).toBeVisible();
  expect((await (await request.get('/api/stem/logs')).json()).total).toBe(1);
});

test('adds a resource from the log, without a save of the log', async ({ page, request }) => {
  await page.goto('/stem/log');
  await page.getByRole('textbox', { name: 'Minutes', exact: true }).fill('20');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Lecture notes');
  await dialog.getByRole('radio', { name: '×1', exact: true }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Resource', exact: true })).toHaveText('Lecture notes');
  await expect(page.getByRole('textbox', { name: 'Minutes', exact: true })).toHaveValue('20');
  await expect(page.getByText('Select at least one topic.')).toHaveCount(0);
  expect((await (await request.get('/api/stem/logs')).json()).total).toBe(0);
});

test('asks before a started log goes away', async ({ page }) => {
  await page.goto('/stem/resources');
  await page.getByRole('link', { name: 'New log' }).click();
  await page.getByRole('textbox', { name: 'Minutes', exact: true }).fill('20');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('textbox', { name: 'Minutes', exact: true })).toHaveValue('20');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('heading', { name: 'Resources' })).toBeVisible();
});

test('starts and finishes sections from a log', async ({ page, request }) => {
  const book = await addBook(request);
  const log = async (name: string, done: boolean) => {
    await page.goto(`/stem/resources/${book.id}`);
    await page.getByRole('button', { name: `Options for ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Log' }).click();
    await page.getByRole('textbox', { name: 'Hours' }).fill('1');
    if (done) await page.getByRole('checkbox', { name: `${name} is done` }).check();
    await page.getByRole('button', { name: 'Save log' }).click();
    await expect(page.getByRole('heading', { name: 'Sections' })).toBeVisible();
  };
  const status = (name: string) => page.getByRole('button', { name: `Status of ${name}` });
  await request.patch(`/api/stem/sections/${book.two}`, { data: { parent: book.one } });

  await log('Two', false);
  await expect(status('Two')).toHaveText('In progress');
  await expect(status('One')).toHaveText('In progress');
  await log('Two', true);
  await expect(status('Two')).toHaveText('Done');
  await expect(status('One')).toHaveText('Done');

  // A new section below a chapter that is done opens the chapter again.
  await page.getByRole('button', { name: 'Options for One' }).click();
  await page.getByRole('menuitem', { name: 'Add section below' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).fill('Three');
  await page.getByRole('dialog').getByRole('button', { name: /^(Add|Save)/ }).click();
  await expect(status('Three')).toHaveText('Not started');
  await expect(status('One')).toHaveText('In progress');

  // The newest log finished the section, so it is not done without that log.
  for (const left of ['In progress', 'Not started']) {
    await page.goto('/stem/logs');
    await page.getByRole('button', { name: 'Options for the log of Book' }).first().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const deleted = page.waitForResponse((answer) => answer.request().method() === 'DELETE');
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    expect((await deleted).ok()).toBe(true);
    await page.goto(`/stem/resources/${book.id}`);
    await expect(status('Two')).toHaveText(left);
    await expect(status('One')).toHaveText(left);
  }
});
