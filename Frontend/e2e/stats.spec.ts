import type { Page } from '@playwright/test';
import { addLog, choose, expect, test } from './test';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const scope = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name, exact: true }).click();

test('shows the study of both sides', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const idOf = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const data = { title: 'Calculus', kind: 'textbook', level: 3, topics: [idOf('Algebra')] };
  const book = await (await request.post('/api/stem/resources', { data })).json();
  const { sections } = await (
    await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits\nSeries' } })
  ).json();
  const exercises = ['right', 'wrong', 'wrong', 'right'].map((result, index) => ({
    where: { sectionId: sections[0]._id, number: index + 1 }, topics: [idOf('Algebra')], difficulty: 3, result,
  }));
  const log = (fields: object) => request.post('/api/stem/logs', { data: fields });
  await log({ resourceId: book._id, sections: [sections[0]._id], minutes: 60, date: daysAgo(0), exercises });
  await log({ topics: [idOf('Dynamics')], minutes: 30, date: daysAgo(40) });
  await addLog(request, { type: 'audio', time: 90, description: 'Podcast', date: daysAgo(0) });
  const [, second] = await (await request.get('/api/stem/exercises')).json();
  await request.post(`/api/stem/exercises/${second._id}/attempts`, { data: { result: 'wrong', seconds: 600 } });

  // Home: the sum, the parts, and the review in the numbers of STEM.
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'All study today' })).toContainText('2 h 40 minLanguages 1 h 30 minSTEM 1 h 10 min');
  await expect(page.getByRole('region', { name: 'Streak of both' })).toContainText('1 day');
  await expect(page.getByRole('region', { name: 'Today', exact: true })).toContainText('1 h 10 min5 exercises, 2 right');

  await page.goto('/stem/stats?period=total');
  const card = (name: string) => page.locator('dl > div').filter({ hasText: name });
  await expect(card('Time')).toContainText('1 h 40 min');
  await expect(card('New exercises')).toContainText('4');
  await expect(card('Right first try')).toContainText('50%');
  await expect(card('Exercises per hour')).toContainText('4');
  await expect(card('Right in reviews')).toContainText('0%');
  await expect(page.getByRole('img', { name: 'Time by subject' }).locator('canvas')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Hardest sections' })).toContainText('LimitsCalculus · 2 of 4 right first try');
  await expect(page.getByRole('region', { name: 'Most often wrong' })).toContainText('Exercise 2Calculus › Limits · wrong 2 times');
  await expect(page.getByRole('region', { name: 'No study in the last 30 days' })).toContainText('Physics');
  await expect(page.getByRole('region', { name: 'Resources' })).toContainText('0 of 2 sections done');
  await choose(page, 'Kind of resource', 'Video');
  await expect(page.getByText('No study in this period.')).toBeVisible();
  await expect(page).toHaveURL(/kind=video/);

  await page.goto('/user/learner/stats');
  await expect(page.getByRole('region', { name: 'Time of both' })).toContainText('2 h 40 min: languages 1 h 30 min, STEM 1 h 10 min');
  await expect(page.getByRole('heading', { name: "learner's Statistics" })).toBeVisible();
  await page.getByRole('group', { name: 'Statistics of' }).getByRole('button', { name: 'STEM' }).click();
  await expect(card('Time')).toContainText('1 h 10 min');
  await scope(page, 'Languages');
  await expect(page.getByRole('region', { name: 'Time of both' })).toBeHidden();
  await expect(page.getByRole('heading', { name: "learner's Statistics" })).toBeVisible();

  // The heatmap counts XP for languages, and minutes with STEM.
  await page.goto('/user/learner');
  const today = page.locator('[data-tip*="(today)"]');
  await expect(today).toHaveAttribute('data-tip', /XP, 1 h 30 min, 0 characters$/);
  await scope(page, 'Both');
  await expect(today).toHaveAttribute('data-tip', /: 2 h 40 min: languages 1 h 30 min, STEM 1 h 10 min, 0 characters$/);
});

test('counts the episodes of TV shows', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 2, description: 'Anime' });
  await addLog(request, { type: 'tv show', episodes: 3, time: 90, description: 'Drama' });
  await page.goto('/user/learner/stats');
  const card = page.getByRole('heading', { name: 'Episodes', exact: true }).locator('xpath=ancestor::*[contains(., "Total episodes watched")][1]');
  await expect(card).toContainText('5');
});
