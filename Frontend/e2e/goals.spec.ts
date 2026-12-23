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

test('adds a STEM goal with a date for a resource', async ({ page, request }) => {
  const day = (fromToday: number) => new Date(Date.now() + fromToday * 86_400_000).toISOString().slice(0, 10);
  const topics = await (await request.get('/api/stem/topics')).json();
  const math = topics.find((topic: { name: string }) => topic.name === 'Math')._id;
  const answer = await request.post('/api/stem/resources', { data: { title: 'Spivak', kind: 'textbook', level: 3, topics: [math] } });
  const book = (await answer.json())._id;
  await request.post('/api/stem/logs', { data: { topics: [math], resourceId: book, minutes: 20 } });

  await page.goto('/user/learner/goals');
  const goals = page.getByRole('region', { name: 'STEM goals' });
  await goals.getByRole('button', { name: 'Goal', exact: true }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'New STEM goal' }) });
  await choose(page, 'Period', 'Until a date');
  await form.getByRole('textbox', { name: 'Minutes' }).fill('300');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText('Enter a date.');
  await form.getByLabel('Last day').fill(day(-1));
  await form.getByLabel('Last day').press('Tab');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText('Select today or a later day.');
  await form.getByLabel('Last day').fill(day(9));
  await form.getByLabel('Last day').press('Tab');
  await choose(page, 'Resource', 'Spivak');
  await expect(form.getByRole('button', { name: 'Topic', exact: true })).toHaveCount(0);
  await form.getByRole('button', { name: 'Save' }).click();
  const goal = goals.getByRole('listitem', { name: /^Spivak, 5 h by / });
  await expect(goal).toContainText('20 min of 5 h');
  await expect(goal).toContainText('10 days left');
  await expect(goal).toContainText('Today: 20 min of 30 min');
  await expect(goal).toContainText('On track');

  // The goal keeps its deleted resource when another field changes.
  await request.delete(`/api/stem/resources/${book}`);
  await page.reload();
  await goal.getByRole('button', { name: /^Options for the goal/ }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Minutes' }).fill('600');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(goals.getByRole('listitem', { name: /^Spivak, 10 h by / })).toContainText('Today: 20 min of 1 h');
});
