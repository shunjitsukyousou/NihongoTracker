import { addLog, choose, expect, test } from './test';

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
  await expect(page.getByRole('region', { name: 'Goals', exact: true })).toContainText('Math35 min of 30 min');

  await page.goto('/user/learner');
  await expect(page.getByRole('region', { name: 'Goals', exact: true })).toContainText('Math35 min of 30 min');
  await page.getByRole('link', { name: 'All goals' }).click();
  await expect(math).toContainText('35 min of 30 min');
  await expect(math.getByRole('img', { name: 'Done' })).toBeVisible();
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
  // The app uses the time zone of the computer.
  const day = (fromToday: number) => new Date(Date.now() + fromToday * 86_400_000).toLocaleDateString('sv');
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

test('adds a combined goal, and both sides move it', async ({ page, request }) => {
  await page.goto('/user/learner/goals');
  const goals = page.getByRole('region', { name: 'Combined goals' });
  const add = goals.getByRole('button', { name: 'Goal', exact: true });
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'New combined goal' }) });
  await add.click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText('Enter a whole number from 1 to 1440.');
  await form.getByRole('textbox', { name: 'Minutes' }).fill('180');
  await form.getByRole('button', { name: 'Save' }).click();
  const goal = page.getByRole('listitem', { name: 'All study, 3 h each day' });
  await expect(goal).toContainText('0 min of 3 h');
  await add.click();
  await form.getByRole('textbox', { name: 'Minutes' }).fill('60');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toContainText('You already have a combined goal for this period');
  await form.getByRole('button', { name: 'Cancel' }).click();

  const topics = await (await request.get('/api/stem/topics')).json();
  await request.post('/api/stem/logs', { data: { topics: [topics[0]._id], minutes: 45 } });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Goals', exact: true })).toContainText('All study1 h 15 min of 3 h');
  await page.goto('/user/learner/goals');
  await expect(goal).toContainText('1 h 15 min of 3 h');
  await expect(goal).toContainText('Languages 30 min');
  await expect(goal).toContainText('STEM 45 min');
  await goal.getByRole('button', { name: /^Options for the goal/ }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Minutes' }).fill('60');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  const changed = page.getByRole('listitem', { name: 'All study, 1 h each day' });
  await expect(changed.getByRole('img', { name: 'Done' })).toBeVisible();

  // It belongs to both sides, so it shows only with Both.
  await page.goto('/user/learner/goals');
  await page.getByRole('button', { name: 'STEM', exact: true }).click();
  await expect(goals).toHaveCount(0);
  await page.getByRole('button', { name: 'Both', exact: true }).click();
  await changed.getByRole('button', { name: /^Options for the goal/ }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(goals).toContainText('No goals for languages and STEM together yet');
});

test('counts finished titles for a goal of the year, also a finished reread', async ({ page, request }) => {
  const read = (mediaId: string, chars: number) =>
    addLog(request, { type: 'vn', chars, time: 60, mediaId, mediaData: { contentTitleNative: `本${mediaId}`, characters: 1000 } });
  await read('v1', 1000);
  await read('v2', 400);

  await page.goto('/user/learner/goals');
  await page.getByRole('button', { name: 'Languages', exact: true }).click();
  await page.getByRole('button', { name: 'Create goal' }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Manage Goals' }) });
  await form.getByRole('button', { name: 'Add Goal' }).click();
  const field = (name: string) => form.getByRole('group', { name, exact: true });
  const select = async (name: string, option: string) => {
    await field(name).getByRole('button').click();
    await page.getByRole('option', { name: option, exact: true }).click();
  };
  await select('Goal Duration', 'Custom Period Goal');
  await select('Media Type', 'Audio');
  await select('Goal Type', 'Finished titles');
  // Nobody finishes a podcast, so the form goes back to all types and does not offer it.
  await expect(field('Media Type').getByRole('button')).toHaveText('All Media Types');
  await field('Media Type').getByRole('button').click();
  await expect(page.getByRole('option', { name: 'Audio', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: 'Visual Novel', exact: true }).click();
  await expect(field('Total Target').getByRole('spinbutton')).toHaveValue('12');
  await form.getByRole('button', { name: 'This Year' }).click();
  await expect(field('Start Date').getByRole('textbox')).toHaveValue(/-01-01$/);
  // The last days of a year would need more than one title each day.
  await field('Target Date').getByRole('textbox').fill(`${new Date().getFullYear() + 1}-12-31`);
  await field('Target Date').getByRole('textbox').press('Tab');
  await form.getByRole('button', { name: 'Create Custom Period Goal' }).click();
  await form.getByRole('button', { name: 'Close', exact: true }).click();

  const goal = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Finish 12 titles' }) }).last();
  await expect(goal).toContainText('Visual Novel');
  await expect(goal).toContainText('1/ 12 titles');
  await expect(goal).toContainText(/One title every \d+ days to finish in time/);

  // A status that the owner sets by hand moves the goal without a reload of the page.
  await page.getByRole('link', { name: 'Immersion List' }).click();
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await page.getByRole('table', { name: 'All titles' }).getByRole('link', { name: '本v2' }).click();
  await page.getByRole('button', { name: 'In progress', exact: true }).click();
  await page.getByRole('button', { name: 'Completed', exact: true }).click();
  await page.getByRole('dialog', { name: 'Finished' }).getByRole('button', { name: 'Close' }).click();
  await page.goBack();
  await page.getByRole('link', { name: 'Goals', exact: true }).click();
  await expect(goal).toContainText('2/ 12 titles');

  await request.post('/api/users/media/vn/v1/repeat');
  await read('v1', 1000);
  await page.reload();
  await expect(goal).toContainText('3/ 12 titles');

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Goals', exact: true })).toContainText('No goals yet');
});

test('splits the week between a language and STEM', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const math = topics.find((topic: { name: string }) => topic.name === 'Math')._id;
  await addLog(request, { type: 'audio', time: 90 });
  await request.post('/api/stem/logs', { data: { topics: [math], minutes: 30 } });

  await page.goto('/user/learner/goals');
  await page.getByRole('button', { name: 'Your week' }).click();
  await expect(page).toHaveURL(/tab=week/);
  const split = page.getByRole('region', { name: 'Split of the week' });
  await split.getByRole('button', { name: 'Set the parts' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('textbox', { name: 'Japanese' }).fill('50');
  await form.getByRole('textbox', { name: 'STEM' }).fill('40');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText('Enter whole numbers that add up to 100%.');
  await form.getByRole('textbox', { name: 'STEM' }).fill('50');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(split.getByRole('listitem', { name: 'Japanese' })).toContainText('1 h 30 min75% of 50%30 min more');
  await expect(split.getByRole('listitem', { name: 'STEM' })).toContainText('30 min25% of 50%30 min less');

  // The week before has the same split and no study.
  const next = page.getByRole('button', { name: 'Next week' });
  await expect(next).toBeDisabled();
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(split).toContainText('No study');
  await page.getByRole('button', { name: 'This week' }).click();
  await expect(next).toBeDisabled();

  await page.reload();
  await split.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(split.getByRole('button', { name: 'Set the parts' })).toBeVisible();
});

test('plans the days of the week and shows what the day had', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const math = topics.find((topic: { name: string }) => topic.name === 'Math')._id;
  const end = new Date(Date.now() + 9 * 86_400_000).toLocaleDateString('sv');
  const start = new Date().toLocaleDateString('sv');
  await request.post('/api/stem/goals', { data: { metric: 'minutes', period: 'dated', topic: math, target: 200, start, end } });
  await addLog(request, { type: 'vn', time: 50, mediaId: 'v1', mediaData: { contentTitleNative: '本v1' } });

  await page.goto('/user/learner/goals?tab=week');
  const table = page.getByRole('region', { name: 'Timetable' });
  await table.getByRole('button', { name: 'Plan the days' }).click();
  const form = page.getByRole('dialog').first();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toContainText('Select a day.');
  await expect(form).toContainText('Enter a whole number from 1 to 1440.');

  // The goal with a date fills the form for each day.
  await form.getByRole('button', { name: /^Math: 20 min a day until/ }).click();
  await expect(form.getByRole('textbox', { name: 'Minutes on each of these days' })).toHaveValue('20');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('listitem', { name: 'Math' })).toContainText('20 min · Each day');

  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await form.getByRole('button', { name: 'All titles' }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: '本v1' }).click();
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
    await form.getByRole('button', { name: day }).click();
  await form.getByRole('textbox', { name: 'Minutes on each of these days' }).fill('45');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('listitem', { name: '本v1' })).toContainText('Visual Novel · 45 min · Each day');
  await form.locator('.modal-action').getByRole('button', { name: 'Close' }).click();

  const today = table.locator('[aria-current="date"]');
  await expect(today).toContainText('Math20 min');
  await expect(today).toContainText('本v150 min of 45 min');
  await expect(today.getByLabel('Kept')).toHaveCount(1);
  await expect(table).toContainText('Kept 1 of 1');

  // The week before had no plan.
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(table).toContainText('This week had no plan');
});

test('makes small goals from the usual week, and the owner can refuse one', async ({ page, request }) => {
  await page.goto('/user/learner/goals?tab=week');
  const challenges = page.getByRole('region', { name: 'Challenges' });
  await expect(challenges).toContainText('Challenges start after two weeks with study');
  for (const days of [7, 14, 21])
    await addLog(request, { type: 'audio', time: 60, date: new Date(Date.now() - days * 86_400_000).toISOString() });
  await page.goto('/');
  const listen = challenges.getByRole('listitem', { name: 'Listen for 1 h' });
  await expect(listen).toContainText('0 minUsually 45 min');
  await challenges.getByRole('link', { name: 'Your week' }).click();
  await expect(page).toHaveURL(/goals\?tab=week/);
  await listen.getByRole('button', { name: 'Refuse: Listen for 1 h' }).click();
  await expect(listen).toHaveCount(0);
  await page.reload();
  await expect(challenges).toContainText('1 refused challenge');
  await challenges.getByRole('button', { name: 'Bring back' }).click();
  await addLog(request, { type: 'audio', time: 60 });
  await page.reload();
  await expect(listen.getByRole('img', { name: 'Done' })).toBeVisible();

  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(challenges).toHaveCount(0);
});

test('says why a goal is not deleted', async ({ page, request }) => {
  await request.post('/api/goals/daily', { data: { type: 'chars', target: 5000 } });
  await page.goto('/user/learner/goals');
  await page.getByRole('button', { name: 'Manage Goals' }).first().click();
  await page.locator('dialog.modal-open').locator('button.text-error, button.btn-error').first().click();
  await page.route('**/api/goals/daily/*', (route) => (route.request().method() === 'DELETE' ? route.abort() : route.fallback()));
  await page.getByRole('button', { name: 'Delete goal' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'NihongoTracker does not answer' })).toBeVisible();
});

test('says why a goal with a date is not deleted, and then deletes it', async ({ page, request }) => {
  const goal = { type: 'time', totalTarget: 6000, startDate: '2026-01-01', targetDate: '2099-01-01', displayTimeframe: 'daily' };
  expect((await request.post('/api/goals/long-term', { data: goal })).ok()).toBe(true);
  await page.goto('/user/learner/goals');
  const options = page.getByRole('button', { name: 'Goal options' });
  await options.focus();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.locator('dialog.modal-open');
  await expect(dialog).toContainText('This will permanently delete your time goal.');
  const offline = '**/api/goals/long-term/*';
  await page.route(offline, (route) => (route.request().method() === 'DELETE' ? route.abort() : route.fallback()));
  await dialog.getByRole('button', { name: 'Delete goal' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'NihongoTracker does not answer' })).toBeVisible();
  await page.unroute(offline);
  await dialog.getByRole('button', { name: 'Delete goal' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(options).toHaveCount(0);
});
