import { choose, expect, test } from './test';

test('adds a STEM goal, and a log moves it', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const id = (name: string) => topics.find((topic: { name: string }) => topic.name === name)._id;
  const log = (topic: string, minutes: number) => request.post('/api/stem/logs', { data: { topics: [id(topic)], minutes } });
  await log('Physics', 50);

  await page.goto('/user/learner/goals');
  const goals = page.getByRole('region', { name: 'STEM goals' });
  await expect(goals).toContainText('No STEM goals yet');
  const add = goals.getByRole('button', { name: 'Goal', exact: true });
  await add.click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'New STEM goal' }) });
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toContainText('Enter a whole number from 1 to 1440.');
  await form.getByRole('textbox', { name: 'Minutes' }).fill('30');
  await form.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('dialog').last().getByText('Math', { exact: true }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  const math = goals.getByRole('listitem', { name: 'Math, 30 min each day' });
  await expect(math).toContainText('0 min of 30 min');

  // The same kind of goal can exist only once.
  await add.click();
  await form.getByRole('textbox', { name: 'Minutes' }).fill('45');
  await form.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('dialog').last().getByText('Math', { exact: true }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toContainText('You already have a goal of this kind');
  await form.getByRole('button', { name: 'Clear the topic' }).click();
  await choose(page, 'Goal for', 'Exercises');
  await choose(page, 'Period', 'Each week');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(goals.getByRole('listitem', { name: 'All STEM, 45 exercises each week' })).toContainText('0 of 45 exercises');

  await log('Algebra', 35);
  await page.goto('/');
  await expect(page.getByRole('listitem', { name: 'Math, 30 min each day' })).toContainText('35 min of 30 min');
  await expect(page.getByRole('img', { name: 'Done' })).toBeVisible();

  await page.goto('/user/learner');
  await math.getByRole('button', { name: /^Options for the goal/ }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Minutes' }).fill('60');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  const changed = goals.getByRole('listitem', { name: 'Math, 1 h each day' });
  await expect(changed).toContainText('35 min of 1 h');
  await changed.getByRole('button', { name: /^Options for the goal/ }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(changed).toHaveCount(0);

  // The switch hides the goals of the other side.
  await page.getByRole('button', { name: 'Languages', exact: true }).click();
  await expect(goals).toHaveCount(0);
  await expect(page.getByText('No active goals yet')).toBeVisible();
});
