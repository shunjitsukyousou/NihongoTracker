import { expect, test } from './test';

test('marks what the user knows in a field', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('button', { name: 'Topics below Math' }).click();
  await page.getByRole('link', { name: 'Calculus', exact: true }).click();
  await page.getByRole('link', { name: 'Mark what you know' }).click();
  await expect(page.getByRole('heading', { name: 'What do you know?' })).toBeVisible();

  const chain = page.getByRole('button', { name: 'Chain rule', exact: true });
  const limits = page.getByRole('button', { name: 'Limits of functions', exact: true });
  await expect(page.getByText(/^0 of \d+ known$/)).toBeVisible();
  await chain.click();
  await expect(chain).toHaveAttribute('aria-pressed', 'true');
  await expect(limits).toHaveAttribute('aria-pressed', 'true');
  await limits.click();
  await expect(limits).toHaveAttribute('aria-pressed', 'false');
  await expect(chain).toHaveAttribute('aria-pressed', 'true');
  await chain.click();
  await expect(page.getByText(/^0 of \d+ known$/)).toBeVisible();
});

test('shows and changes what a skill needs', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('chain rule');
  await page.getByRole('link', { name: 'Chain rule', exact: true }).click();
  const needs = page.getByRole('region', { name: 'Needs' });
  await expect(needs.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'I know this' }).click();
  await expect(needs.getByRole('img', { name: 'Known' })).toHaveCount(2);

  // A need of another field, and what it says about the mark above it.
  await needs.getByRole('link', { name: 'Composition of functions' }).click();
  await expect(page.getByRole('heading', { name: 'Composition of functions' })).toBeVisible();
  await expect(page.getByText('Known through Chain rule')).toBeVisible();
  await page.getByRole('region', { name: 'Opens' }).getByRole('link', { name: 'Chain rule', exact: true }).click();

  await page.getByRole('button', { name: 'Edit needs' }).click();
  const dialog = page.getByRole('dialog');
  // Only the fields with a need are open.
  await expect(dialog.getByRole('button', { name: 'Composition of functions' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Percentages' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Topics below Algebra', exact: true }).click();
  await dialog.getByRole('button', { name: 'Percentages' }).click();
  await dialog.getByRole('searchbox').fill('chain rule');
  await expect(dialog.getByRole('button', { name: 'Chain rule', exact: false }).first()).toBeDisabled();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(needs.getByRole('listitem')).toHaveCount(3);
  await page.reload();
  await expect(needs.getByRole('link', { name: 'Percentages' })).toBeVisible();
});

test('follows a target to the next skill', async ({ page }) => {
  await page.goto('/stem');
  const next = page.getByRole('region', { name: 'Next skills' });
  await expect(next.getByText('Choose a skill or a field that you want to reach')).toBeVisible();
  await next.getByRole('button', { name: 'Targets' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('chain rule');
  await dialog.getByRole('button', { name: 'Chain rule Math › Calculus' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(next.getByText('0 of 20 skills')).toBeVisible();
  const ready = next.getByRole('region', { name: 'Ready' });
  const first = ready.getByRole('listitem').first();
  const name = await first.getByRole('link').innerText();
  await first.getByRole('button', { name: 'I know this' }).click();
  await expect(ready.getByRole('link', { name, exact: true })).toHaveCount(0);
  await expect(next.getByText('1 of 20 skills')).toBeVisible();

  // The page of the target has its state, and the mark of the user reaches it.
  await next.getByRole('link', { name: 'Chain rule', exact: true }).click();
  await expect(page.getByText('Not started')).toBeVisible();
  const target = page.getByRole('button', { name: 'Target', exact: true });
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'I know this' }).click();
  await expect(page.getByText('Solid', { exact: true })).toBeVisible();
  await page.goto('/stem');
  await expect(next.getByText('You reached all your targets')).toBeVisible();

  await next.getByRole('link', { name: 'Chain rule', exact: true }).click();
  await target.click();
  await expect(target).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Next skills' })).toHaveCount(0);
});

test('shows why a skill is not solid', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('chain rule');
  await page.getByRole('link', { name: 'Chain rule', exact: true }).click();
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const row = (name: string, result: string) => ({ where: { text: name }, topics: [id], difficulty: 3, result });
  const answer = await page.request.post('/api/stem/logs', {
    data: { topics: [id], minutes: 20, exercises: [row('a', 'right'), row('b', 'right'), row('c', 'wrong')] },
  });
  expect(answer.ok()).toBe(true);
  const target = page.getByRole('button', { name: 'Target', exact: true });
  await target.click();
  // The next page would stop a save that still runs.
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/stem');
  const fix = page.getByRole('region', { name: 'Fix first' });
  await expect(fix.getByText('3 of 5 exercises, right answers on 1 of 2 days, score 66% of 80%')).toBeVisible();
  await expect(fix.getByRole('img', { name: 'Learning' })).toBeVisible();
  await fix.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByRole('dialog').getByText('Chain rule')).toBeVisible();
});

test('matches the sections of a book with skills', async ({ page, request }) => {
  const added = await request.post('/api/stem/resources', { data: { title: 'Cálculo', kind: 'textbook', level: 3 } });
  const { _id: id } = await added.json();
  const text = 'Derivadas\n  3.4 A Regra da Cadeia\n  3.5 Derivação Implícita\n  Exercícios\n第三节 分部积分法';
  await request.post(`/api/stem/resources/${id}/sections/bulk`, { data: { text } });
  await page.goto(`/stem/resources/${id}`);
  await page.getByRole('button', { name: 'Match skills (4)' }).click();

  await expect(page.getByText('3 of 4 sections have a skill')).toBeVisible();
  const row = (name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, level: 3 }) });
  await expect(row('3.4 A Regra da Cadeia')).toContainText('Chain rule');
  await expect(row('第三节 分部积分法')).toContainText('Integration by parts');
  await expect(row('Exercícios')).toContainText('No skill');

  // The user can refuse a suggestion. Nothing is saved before the button.
  await row('3.5 Derivação Implícita').getByRole('button', { name: /^Remove / }).click();
  await expect(page.getByText('2 of 4 sections have a skill')).toBeVisible();
  await page.getByRole('button', { name: 'Save 2 sections' }).click();
  await expect(page.getByText('Skills saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Match skills (2)' })).toBeVisible();
  await expect(page.getByText('Chain rule', { exact: true })).toBeVisible();
});

test('logs exercises with one line, by the ranges of the skills', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const added = await request.post('/api/stem/resources', { data: { title: 'Book', kind: 'textbook', level: 3 } });
  const { _id: id } = await added.json();
  const book = await (await request.post(`/api/stem/resources/${id}/sections/bulk`, { data: { text: 'One' } })).json();
  const section = book.sections[0]._id;
  await request.patch(`/api/stem/sections/${section}`, { data: { topics: [topic('Chain rule'), topic('Integration by parts')] } });

  await page.goto(`/stem/resources/${id}`);
  await page.getByRole('button', { name: 'Options for One' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('textbox', { name: 'First exercise of Chain rule' }).fill('1');
  await page.getByRole('textbox', { name: 'Last exercise of Chain rule' }).fill('10');
  await page.getByRole('textbox', { name: 'First exercise of Integration by parts' }).fill('11');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Enter the first and the last exercise.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Last exercise of Integration by parts' }).fill('30');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.goto(`/stem/log?resource=${id}&section=${section}`);
  const line = page.getByRole('textbox', { name: 'Exercises in one line' });
  await line.fill('1 to 20, wrong: 4, 25');
  await line.press('Enter');
  await expect(page.getByText('Wrong, but not in the exercises: 25.')).toBeVisible();
  await line.fill('1 to 20, wrong: 4, 17');
  await line.press('Enter');
  await expect(line).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Result of exercise 17: wrong' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Number of exercise 20' })).toBeVisible();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('STEM log added')).toBeVisible();

  const exercises = await (await request.get(`/api/stem/exercises?resource=${id}`)).json();
  type Exercise = { where: { number: number }; topics: string[]; difficulty: number | null };
  const of = (number: number) => exercises.find((other: Exercise) => other.where.number === number) as Exercise;
  expect(exercises).toHaveLength(20);
  expect([of(10).topics, of(11).topics]).toEqual([[topic('Chain rule')], [topic('Integration by parts')]]);
  expect(of(1).difficulty).toBeNull();
});

test('starts the quiz of a skill, and counts its answers', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const math = topics.find((topic: { name: string }) => topic.name === 'Math')._id;
  await page.goto(`/quiz?channel=${math}&tab=quizzes`);
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #math' });
  await form.getByLabel('Name').fill('induction-steps');
  await form.getByLabel('Title').fill('Steps of induction');
  await form.getByRole('textbox', { name: /^Cards/ }).fill('First step, base');
  await form.getByLabel('Skill').click();
  const skills = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Skill', exact: true }) });
  await skills.getByRole('searchbox').fill('induction');
  await skills.getByRole('button', { name: /^Mathematical induction/ }).click();
  await expect(form.getByLabel('Skill')).toHaveText('Mathematical induction');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  // The skill has quizzes of the app too, so the own quiz starts alone.
  await page.goto(`/quiz?channel=${math}`);
  const chat = page.getByRole('list', { name: 'Messages' });
  const message = page.getByRole('textbox', { name: 'Message #math' });
  await message.fill('!quiz induction-steps');
  await page.keyboard.press('Enter');
  await expect(chat.getByText('First step')).toBeVisible();
  await message.fill('base');
  await page.keyboard.press('Enter');
  await expect(chat.getByText('Report: Steps of induction')).toBeVisible();
  await expect(chat.getByRole('button', { name: 'Open reports' })).toBeVisible();

  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('induction');
  await page.getByRole('link', { name: 'Mathematical induction' }).click();
  await expect(page.getByText('Quizzes: 1 of 1 right')).toBeVisible();
  await expect(page.getByText('Learning', { exact: true })).toBeVisible();

  // A skill of the app has the quizzes of the app.
  await page.goto('/stem/map');
  await page.getByRole('region', { name: 'Road' }).getByRole('button', { name: /Geometry/ }).click();
  await page.getByRole('button', { name: 'See its skills' }).click();
  await page.getByRole('region', { name: 'Road' }).getByRole('button', { name: /Ellipse/ }).click();
  await page.getByRole('complementary', { name: 'Ellipse' }).getByRole('link', { name: 'Quiz' }).click();
  await expect(chat.getByText(/1 of 10$/)).toBeVisible();
  await expect(page).not.toHaveURL(/skill=/);

  // A quiz from the map is hardcore, and only this one.
  await expect(page.getByLabel('Hardcore')).toBeChecked();
  await page.getByRole('textbox', { name: 'Message #math' }).fill('wrong');
  await page.keyboard.press('Enter');
  await expect(chat.getByText('Wrong', { exact: true })).toBeVisible();
  await expect(chat.getByText(/2 of 10$/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Message #math' }).fill('stop');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Message #math' }).fill('s');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Hardcore')).not.toBeChecked();
});
