import { addLog, choose, expect, test } from './test';

test('compares two periods of STEM, and shows the trend', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const idOf = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = (results: string[], name: string) =>
    results.map((result, index) => ({ where: { text: `${name} ${index}` }, topics: [idOf('Algebra')], difficulty: 3, result }));
  const log = (fields: object) => request.post('/api/stem/logs', { data: fields });
  await log({ topics: [idOf('Algebra')], minutes: 60, date: daysAgo(0), exercises: rows(['right', 'right', 'right', 'wrong'], 'a') });
  await log({ topics: [idOf('Dynamics')], minutes: 30, date: daysAgo(0) });
  await log({ topics: [idOf('Algebra')], minutes: 60, date: daysAgo(10), exercises: rows(['right', 'wrong'], 'b') });
  await addLog(request, { type: 'audio', time: 60, description: 'Podcast' });

  await page.goto('/user/learner/stats?side=stem');
  await page.getByRole('group', { name: 'Part of the statistics' }).getByRole('button', { name: 'Insights' }).click();
  await expect(page).toHaveURL(/tab=insights/);
  await expect(page.getByRole('img', { name: 'Right answers' }).locator('canvas')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Speed' }).locator('canvas')).toBeVisible();

  await choose(page, 'Comparison', 'Custom periods');
  const days = [daysAgo(1), daysAgo(0), daysAgo(11), daysAgo(9)].map((day) => day.slice(0, 10));
  for (const [index, name] of ['Start date', 'End date', 'Start date', 'End date'].entries()) {
    const field = page.getByLabel(name, { exact: true }).nth(index < 2 ? 0 : 1);
    await field.fill(days[index]);
    await field.press('Tab');
  }
  const row = (name: string) => page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
  await expect(row('Study time')).toContainText('1.5 h1 h+50%');
  await expect(row('New exercises')).toContainText('42+100%');
  await expect(row('Right first try')).toContainText('75%50%+25 pts');
  await expect(row('Exercises per hour')).toContainText('42+100%');
  await expect(row('Reviews')).toContainText('00-');
  await expect(page.getByRole('heading', { name: 'Time by subject' }).locator('..')).toContainText('Math1 h1 hPhysics0.5 h0 h');

  // The digests have one setting for both sides.
  const weekly = page.getByRole('checkbox', { name: /Weekly summary/ });
  await weekly.click();
  await expect(weekly).toBeChecked();
  await page.getByRole('group', { name: 'Statistics of' }).getByRole('button', { name: 'Languages' }).click();
  await expect(page.getByRole('heading', { name: 'Reading speed' })).toBeVisible();
  await expect(weekly).toBeChecked();
  await expect(row('Immersion time')).toContainText('1 h0 h');
});

test('shows when the reading slows down in long sessions', async ({ page, request }) => {
  const pace = [...Array(12).fill(500), ...Array(6).fill(350), 1];
  const session = { type: 'vn', time: 92, chars: 8101, description: 'Long session', pace };
  for (let count = 0; count < 9; count += 1) await addLog(request, session);
  await page.goto('/user/learner/stats?side=languages&tab=insights');
  await expect(page.getByRole('heading', { name: 'Reading speed' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'When you slow down' })).toBeHidden();

  await addLog(request, session);
  await page.reload();
  const card = page.getByRole('region', { name: 'When you slow down' });
  await expect(card).toContainText('You read slower after about 60 minutes');
  await expect(card).toContainText('30% slower than in the first 30 minutes, in 10 sessions');
  await expect(card.locator('canvas')).toBeVisible();
});
