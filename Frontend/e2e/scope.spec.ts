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
  const part = (name: string) => page.getByRole('region', { name, exact: true });
  const [goOn, activity] = [part('Continue'), part('Activity')];
  const today = page.getByRole('region', { name: 'Today', exact: true });
  await expect(today).toContainText('1 h 55 min');
  await expect(today).toContainText('Languages 30 min');
  await expect(today).toContainText('STEM 1 h 25 min');
  await expect(today).toContainText('2 exercises, 1 right');
  await expect(activity).toContainText('2 exercises · 1 right · 1 h 55 min');
  await expect(goOn.getByRole('article', { name: 'Calculus' })).toContainText('Limits, 2 of 9 exercises');
  await expect(activity.getByRole('article')).toHaveText([/Calculus.*2 exercises, 1 right/, /Podcast/]);

  await choose(page, 'STEM');
  await expect(today).toContainText('1 h 25 min');
  await expect(today).toContainText('2 exercises, 1 right');
  await expect(activity.getByRole('article')).toHaveText([/Calculus/]);

  // The choice stays, and nothing of STEM shows with Languages.
  await choose(page, 'Languages');
  await page.reload();
  await expect(today).toContainText('30 min');
  await expect(activity.getByRole('article')).toHaveText([/Podcast/]);
  await expect(goOn.getByRole('article')).toHaveCount(0);
});

test('shows the time of Anki and quizzes in the month on Home', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 60 });
  await page.goto('/');
  const card = page.getByRole('region').filter({ hasText: 'Compared with the same days of last month' });
  const rows = card.getByRole('listitem');
  await expect(rows).toHaveText([/^Reading/, /^Listening1 h/, /^STEM/]);

  await addLog(request, { type: 'anki', time: 30 });
  await addLog(request, { type: 'quiz', time: 90 });
  await page.reload();
  await expect(rows).toHaveText([/^Reading/, /^Listening1 h/, /^Anki30 min/, /^Quiz1.5 h/, /^STEM/]);
  await expect(card).toContainText('3 h');
  await choose(page, 'STEM');
  await expect(rows).toHaveText([/^STEM/]);
});

test('logs a title again from Home, and hides it', async ({ page, request }) => {
  const image = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const book = { type: 'book', mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本', contentImage: image } };
  await addLog(request, { ...book, time: 60, pages: 40 });
  await page.goto('/');
  const part = (name: string) => page.getByRole('region', { name, exact: true });
  const card = part('Continue').getByRole('article', { name: '猫の本' });
  await expect(card).toContainText('1 h');
  // A line of the activity keeps the cover of its title.
  await expect(part('Activity').getByRole('article', { name: '猫の本' }).locator('img')).toHaveCount(1);

  await card.getByRole('button', { name: 'Log 猫の本' }).click();
  await expect(page.getByPlaceholder('Search for media...')).toHaveValue('猫の本');
  await page.getByRole('button', { name: 'Cancel' }).click();

  await card.getByRole('button', { name: 'Options for 猫の本' }).click();
  await page.getByRole('menuitem', { name: 'Hide from Continue' }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Manage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unhide' }).click();
  await page.keyboard.press('Escape');
  await expect(card).toBeVisible();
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

  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('button', { name: 'All Types' }).click();
  await page.getByRole('button', { name: 'STEM', exact: true }).click();
  await expect(logs).toHaveText([/Calculus/]);
  // The menu stays open until the focus leaves it.
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await expect(logs).toHaveText([/Newest/, /Podcast/]);
});

test('selects logs of both kinds in the mixed list', async ({ page, request }) => {
  await addStudy(request);
  await page.goto('/user/learner');
  await page.getByRole('button', { name: 'Logs', exact: true }).click();
  const box = (text: string) =>
    page.locator('div').filter({ has: page.getByRole('checkbox', { name: 'Select log' }), hasText: text }).last().getByRole('checkbox', { name: 'Select log' });
  await box('Calculus').check();
  const bar = page.getByRole('toolbar', { name: 'Selected STEM logs' });
  await expect(bar).toContainText('1 STEM log selected');
  await box('Podcast').check();
  await expect(page.getByText('Language logs')).toBeVisible();
  await expect(page.getByText('1 log selected', { exact: true })).toBeVisible();

  // The bar of STEM changes only the STEM log.
  await bar.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toContainText('This also deletes 2 tries of exercises.');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('article').filter({ hasText: 'Calculus' })).toHaveCount(0);
  await expect(box('Podcast')).toBeChecked();
  expect((await (await request.get('/api/stem/logs')).json()).total).toBe(0);
});

test('filters the STEM logs without a jump of the page', async ({ page, request }) => {
  await addStudy(request);
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Dynamics')._id;
  for (let day = 1; day <= 12; day += 1)
    await request.post('/api/stem/logs', { data: { topics: [topic], minutes: 20, note: `Lecture ${day}`, date: minutesAgo(day * 1440) } });
  await page.goto('/stem/logs');
  const logs = page.getByRole('article');
  await expect(logs).toHaveCount(13);
  const search = page.getByRole('searchbox', { name: 'Search logs' });
  await page.evaluate(() => window.scrollTo(0, 300));
  await search.fill('Lecture');
  await expect(logs).toHaveCount(12);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await page.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Math', exact: true }).click();
  await expect(page.getByText('No log matches these filters.')).toBeVisible();

  // Back from another page returns to the same filters.
  await page.getByRole('button', { name: 'Clear the topic' }).click();
  await expect(logs).toHaveCount(12);
  await page.goto('/stem/topics');
  await page.goBack();
  await expect(search).toHaveValue('Lecture');
  await expect(logs).toHaveCount(12);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(logs).toHaveCount(13);
});

test('shows the current content of both kinds of study', async ({ page, request }) => {
  await addStudy(request);
  await addLog(request, { type: 'anime', mediaId: '1', episodes: 3, mediaData: { contentTitleNative: '題', episodes: 12 } });
  await page.goto('/user/learner');
  const current = page.getByRole('region', { name: 'Current content' });
  await expect(current.getByRole('progressbar', { name: 'Progress of 題' })).toHaveAttribute('aria-valuetext', '3 of 12 episodes');
  await expect(current.getByRole('link', { name: 'Calculus', exact: true })).toBeVisible();
});

test('shows this day in the years before', async ({ page, request }) => {
  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'ko'] } });
  await addStudy(request);
  await page.goto('/');
  const part = (name: string) => page.getByRole('region', { name, exact: true });
  const card = part('On this day');
  await expect(part('Activity').getByRole('article')).toHaveCount(2);
  await expect(card).toHaveCount(0);

  const { today } = await (await request.get('/api/study')).json();
  // Four years keep February 29 in the calendar.
  const past = (years: number, minute = 0) =>
    `${Number(today.slice(0, 4)) - years}${today.slice(4)}T12:${String(minute).padStart(2, '0')}:00Z`;
  const audio = { type: 'audio', time: 30 };
  for (let number = 1; number <= 4; number += 1)
    await addLog(request, { ...audio, description: `Episode ${number}`, date: past(4, number) });
  await addLog(request, { ...audio, description: 'Hangul', language: 'ko', date: past(8) });
  await addLog(request, { ...audio, description: 'No date', unknownDate: true, date: past(4) });
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Dynamics')._id;
  await request.post('/api/stem/logs', { data: { topics: [topic], minutes: 20, date: past(8, 1) } });

  await page.reload();
  const rows = card.getByRole('article');
  await expect(card.getByRole('heading', { level: 3 })).toHaveText([/4 years ago/, /8 years ago/]);
  await expect(rows).toHaveText([/Episode 4/, /Episode 3/, /Episode 2/, /Dynamics/, /Hangul/]);
  await card.getByRole('button', { name: 'Show 1 more' }).click();
  await expect(rows).toHaveCount(6);
  await expect(card).not.toContainText('No date');

  await choose(page, 'STEM');
  await expect(rows).toHaveText([/Dynamics/]);
  await choose(page, 'Languages');
  await page.getByRole('group', { name: 'Language of the statistics' }).getByRole('button', { name: 'Korean' }).click();
  await expect(rows).toHaveText([/Hangul/]);
});
