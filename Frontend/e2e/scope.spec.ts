import type { APIRequestContext, Page } from '@playwright/test';
import { addLog, expect, test } from './test';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/** One log of each kind, and a book with a section. The STEM log is the newest one. */
async function addStudy(request: APIRequestContext) {
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date: minutesAgo(2) });
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3, topics: [topic] } })
  ).json();
  const { sections } = await (
    await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits\nIntegrals' } })
  ).json();
  await request.patch(`/api/stem/sections/${sections[0]._id}`, { data: { exerciseCount: 9 } });
  const row = (number: number, result: string) => ({
    where: { sectionId: sections[0]._id, number }, topics: [topic], difficulty: 3, result,
  });
  const log = { resourceId: book._id, sections: [sections[0]._id], minutes: 85, date: minutesAgo(1), exercises: [row(1, 'right'), row(2, 'wrong')] };
  expect((await request.post('/api/stem/logs', { data: log })).ok()).toBe(true);
}

const choose = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name, exact: true }).click();

test('switches Home between languages, STEM, and both', async ({ page, request }) => {
  await addStudy(request);
  await page.goto('/');
  const month = page.getByRole('heading', { name: "This Month's Immersion" });
  const today = page.getByRole('region', { name: 'Today', exact: true });
  await expect(month).toBeVisible();
  await expect(today).toContainText('1 h 25 min');
  await expect(today).toContainText('2 exercises, 1 right');
  await expect(page.getByText('Limits · 2 of 9 exercises')).toBeVisible();

  await choose(page, 'STEM');
  await expect(month).toBeHidden();
  await expect(page.getByRole('region', { name: 'Recent logs' }).getByRole('article', { name: 'Calculus' })).toBeVisible();

  // The choice stays, and nothing of STEM shows with Languages.
  await choose(page, 'Languages');
  await page.reload();
  await expect(month).toBeVisible();
  await expect(today).toBeHidden();
});

test('opens the log form of the chosen kind of study', async ({ page }) => {
  await page.goto('/');
  const create = page.getByRole('navigation').or(page.locator('.site-navbar')).getByText('Create Log').first();
  await create.click();
  await page.getByRole('menuitem', { name: 'STEM log' }).click();
  await expect(page).toHaveURL(/\/stem\/log$/);
  await page.goto('/');
  await create.click();
  await page.getByRole('menuitem', { name: 'Language log' }).click();
  await expect(page).toHaveURL(/\/log$/);
  await page.goto('/');
  await choose(page, 'STEM');
  await create.click();
  await expect(page.getByRole('heading', { name: 'New STEM log' })).toBeVisible();
});

test('mixes the logs of the profile by date', async ({ page, request }) => {
  await addStudy(request);
  await addLog(request, { type: 'audio', time: 10, description: 'Newest', date: minutesAgo(0) });
  await page.goto('/user/learner');
  const logs = page.getByRole('article').filter({ hasText: /Podcast|Calculus|Newest/ });
  await expect(logs).toHaveText([/Newest/, /Calculus/, /Podcast/]);

  await choose(page, 'STEM');
  await expect(logs).toHaveText([/Calculus/]);
  await choose(page, 'Languages');
  await expect(logs).toHaveText([/Newest/, /Podcast/]);
});
