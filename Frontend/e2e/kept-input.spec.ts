import { addLog, expect, test } from './test';

const DAY = 24 * 60 * 60 * 1000;

test('sets a finished title back to in progress', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 12, mediaId: '7', mediaData: { contentTitleNative: '猫の話', episodes: 12 } });
  await page.goto('/anime/7/learner');
  await page.getByRole('button', { name: 'Completed', exact: true }).first().click();
  await page.getByRole('button', { name: 'In progress', exact: true }).click();
  await expect(page.getByText('Marked as in progress.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Repeats' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'In progress', exact: true }).first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const title = await (await request.get('/api/media/anime/7?username=learner')).json();
  expect(title.mediaStatus).toBe('in_progress');
});

test('keeps the draft of the profile text', async ({ page }) => {
  await page.goto('/settings?tab=profile');
  const text = page.getByPlaceholder(/^Tell people what you read/);
  await text.fill('I read visual novels.');
  await page.getByTitle('Preview only').click();
  await page.getByTitle('Edit only').click();
  await expect(text).toHaveValue('I read visual novels.');
  await page.getByRole('button', { name: 'Preferences' }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).first().click();
  await expect(text).toHaveValue('I read visual novels.');

  await page.getByRole('button', { name: 'Save About' }).click();
  await expect(page.getByText('About updated')).toBeVisible();
  await page.getByRole('link', { name: 'Anki' }).first().click();
  await expect(page).toHaveURL(/\/anki$/);
});

test('shows the dated logs after many logs with an unknown date', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 10, description: 'Podcast', date: new Date(Date.now() - DAY).toISOString() });
  for (let index = 0; index < 11; index += 1) {
    await addLog(request, { type: 'audio', time: 10, description: `Old ${index}`, unknownDate: true });
  }
  await page.goto('/user/learner');
  await page.getByRole('button', { name: 'All activity' }).click();
  await page.getByRole('button', { name: 'Logs', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Log entry: Podcast' })).toBeVisible();
});

test('corrects a mistake in the edit form of a log', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Podcast' });
  await log.getByRole('button', { name: 'Log options' }).click();
  await log.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Update Log' });
  const save = form.getByRole('button', { name: 'Update Log' });
  await form.getByPlaceholder('Hours').fill('24');
  await save.click();
  await expect(form).toContainText('Total time cannot exceed 24 hours');
  await form.getByPlaceholder('Hours').fill('1');
  await save.click();
  await expect(form).toBeHidden();
  await expect(log).toContainText('1h 30m');
});

test('pauses a goal after its target date', async ({ page, request }) => {
  const day = (count: number) => new Date(Date.now() + count * DAY).toISOString().slice(0, 10);
  const goal = { type: 'pages', totalTarget: 55, startDate: day(-3), targetDate: day(1), displayTimeframe: 'daily' };
  expect((await request.post('/api/goals/long-term', { data: goal })).ok()).toBe(true);
  await page.clock.setFixedTime(new Date(Date.now() + 5 * DAY));
  await page.goto('/user/learner/goals');
  await expect(page.getByText('Overdue')).toBeVisible();
  await page.getByRole('button', { name: 'Goal options' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Active Goal').uncheck();
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByRole('region', { name: 'Inactive goals' })).toContainText('55 pages');
});

test('keeps the date of a video that did not save', async ({ page }) => {
  await page.route('**/api/media/**', (route) => route.fulfill({ json: [] }));
  const dates: string[] = [];
  let isBroken = true;
  await page.route('**/api/logs', (route) => {
    const body = route.request().postDataJSON();
    // A saved log would show its celebration over the form.
    const saved = { json: { _id: 'a'.repeat(24), newAchievements: [] } };
    if (body.mediaTitle !== 'Second') return route.fulfill(saved);
    dates.push(body.date);
    return route.fulfill(isBroken ? { status: 500, json: {} } : saved);
  });
  await page.goto('/log');
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const name = page.getByPlaceholder(/or video title$/);
  await name.fill('First');
  await page.getByPlaceholder('Minutes').fill('10');
  await page.getByRole('button', { name: /^Add another video/ }).click();
  await name.fill('Second');
  await page.getByPlaceholder('Minutes').fill('20');
  await page.getByLabel('Advanced Options').check();
  const date = page.getByPlaceholder('YYYY-MM-DD');
  await date.fill('2026-01-05');
  const save = page.locator('form button[type="submit"]');
  await save.click();
  await expect(page.getByText('Logged 1 of 2 videos')).toBeVisible();
  await expect(date).toHaveValue('2026-01-05');
  isBroken = false;
  await save.click();
  await expect.poll(() => dates).toEqual(['2026-01-05T15:00:00.000Z', '2026-01-05T15:00:00.000Z']);
});

test('plans a finish for tomorrow in the evening', async ({ page }) => {
  await page.route('**/api/media/multi-search?*', (route) =>
    route.fulfill({ json: [{ contentId: 'v1', type: 'vn', title: { contentTitleNative: '猫の話' } }] }));
  await page.route('**/api/goals/forecasts/target-availability*', (route) =>
    route.fulfill({ json: { target: { metric: 'chars', total: 5_000_000 } } }));
  await page.route('**/api/goals/forecasts/preview', (route) =>
    route.fulfill({ json: { remaining: 1, estimatedMinutes: 90_000, availableMinutes: 1440 } }));
  await page.clock.setFixedTime(new Date('2026-06-10T22:00:00-03:00'));
  await page.goto('/user/learner/goals');
  const open = page.getByRole('button', { name: 'New forecast' }).first();
  const form = page.locator('dialog[open]');
  await open.click();
  await form.getByRole('textbox', { name: 'Media' }).fill('猫の話');
  await form.getByRole('button', { name: /猫の話/ }).click();
  await expect(form.getByPlaceholder('YYYY-MM-DD')).toHaveValue('2026-06-11');
  await form.getByRole('button', { name: 'Create forecast' }).click();
  await expect(form).toContainText('estimated to take');

  await page.keyboard.press('Escape');
  await open.click();
  await expect(form.getByRole('textbox', { name: 'Media' })).toBeVisible();
  await expect(form).not.toContainText('estimated to take');
});
