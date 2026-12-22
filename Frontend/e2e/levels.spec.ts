import { expect, test } from './test';

test('gives XP for right exercises, and shows the levels', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const idOf = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3, topics: [idOf('Algebra')] } })
  ).json();
  const exercises = Array.from({ length: 10 }, (_, index) => ({
    where: { number: index + 1 }, topics: [idOf('Algebra')], difficulty: 5, result: 'right',
  }));
  await request.post('/api/stem/logs', { data: { resourceId: book._id, exercises } });
  await request.post('/api/stem/logs', { data: { exercises: [{ topics: [idOf('Math')], difficulty: 1, result: 'right' }] } });

  // 102 XP so far. The log lifts Math and STEM to level 1.
  await page.goto(`/stem/log?resource=${book._id}`);
  await page.getByRole('textbox', { name: 'Number of exercises of Algebra' }).fill('1');
  await page.getByRole('group', { name: 'Difficulty of exercise 11' }).getByRole('button', { name: 'Difficulty 5' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('+10 XP')).toBeVisible();
  await expect(page.getByText('STEM level 1')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Math: level up!')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('STEM: level up!')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Total: level up!')).toBeVisible();
  await page.getByRole('button', { name: 'Awesome!' }).click();
  await expect(page.getByRole('article', { name: 'Calculus' }).first()).toContainText('10 XP');

  await page.goto('/stem');
  await expect(page.getByRole('region', { name: 'STEM level' })).toContainText(/STEM.*Level 1.*Math.*Level 1/s);
  await page.goto('/stem/topics');
  await page.getByRole('button', { name: 'Topics below Math' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Math (no field)' })).toContainText('2 XP');
  await expect(page.getByRole('listitem').filter({ hasText: 'Algebra' }).first()).toContainText('110');
  await page.goto('/user/learner');
  await expect(page.getByRole('progressbar', { name: 'Total: progress to level 2' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Math: progress to level 2' })).toBeVisible();

  // Another level of the book changes the XP of the past.
  await page.goto(`/stem/resources/${book._id}`);
  await page.getByRole('button', { name: 'Options for the resource' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('radio', { name: '×1.5' }).check();
  await expect(page.getByText('×1 to ×1.5: 55 XP more')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await (await request.get('/api/levels')).json()).stem.xp).toBe(167);
});
