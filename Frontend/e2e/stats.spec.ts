import { readFile } from 'node:fs/promises';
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
  await expect(page.getByRole('region', { name: 'Today', exact: true })).toContainText('2 h 40 minLanguages 1 h 30 minSTEM 1 h 10 min');
  await expect(page.getByRole('region', { name: 'Last 14 days' })).toContainText('Languages 1 day, STEM 1 day');
  await scope(page, 'STEM');
  await expect(page.getByRole('region', { name: 'Today', exact: true })).toContainText('1 h 10 min5 exercises, 2 right');
  await scope(page, 'Both');

  await page.goto('/stem/stats?period=total');
  const progress = page.getByRole('region', { name: 'Progress' });
  const tile = (name: string) => progress.getByRole('button', { name: new RegExp(`^${name}`) });
  const rows = (name: string) => page.getByRole('region', { name }).getByRole('listitem');
  await expect(tile('Time')).toContainText('1.7 h');
  await expect(tile('New exercises')).toContainText('4');
  await expect(progress.getByRole('img', { name: 'Time by day' }).locator('canvas')).toBeVisible();
  await expect(rows('Time by subject')).toHaveText([/Math1.2 h, 70%/, /Physics30 min, 30%/]);
  await expect(page.getByRole('region', { name: 'Right answers' })).toContainText('First try2 of 4, 50%Reviews0 of 1, 0%');
  await expect(page.getByRole('region', { name: 'In this period' })).toContainText('Days with study2 of 41');
  await tile('XP').click();
  await expect(progress.getByRole('img', { name: 'XP by day' }).locator('canvas')).toBeVisible();
  await expect(rows('XP by subject')).toHaveText([/Math.*100%/]);
  await tile('New exercises').click();
  await expect(rows('New exercises by subject')).toHaveText([/Math4, 50% right/]);
  await tile('Time').click();

  // A press on a subject filters the page, and a second press shows all again.
  await rows('Time by subject').getByRole('button', { name: /^Physics/ }).click();
  await expect(tile('Time')).toContainText('30 min');
  await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
  await rows('Time by subject').getByRole('button', { name: /^Physics/ }).click();
  await expect(tile('Time')).toContainText('1.7 h');

  const tabs = page.getByRole('group', { name: 'Part of the statistics' });
  await tabs.getByRole('button', { name: 'Exercises' }).click();
  await expect(page.getByRole('region', { name: 'Right answers', exact: true })).toContainText('50% right on the first try');
  await expect(page.getByRole('region', { name: 'Right answers', exact: true })).toContainText('Right in reviews0%');
  await expect(page.getByRole('region', { name: 'Hardest sections' })).toContainText('LimitsCalculus · 2 of 4 right first try');
  await expect(page.getByRole('region', { name: 'Most often wrong' })).toContainText('Exercise 2Calculus › Limits · wrong 2 times');
  await tabs.getByRole('button', { name: 'Topics' }).click();
  await expect(page.getByRole('region', { name: 'No study in the last 30 days' })).toContainText('Physics');
  await expect(page.getByRole('region', { name: 'Resources' })).toContainText('0 of 2 sections done');
  await tabs.getByRole('button', { name: 'Overview' }).click();
  await page.getByRole('button', { name: 'Filters' }).click();
  await choose(page, 'Kind of resource', 'Video');
  await expect(tile('Time')).toContainText('0 min');
  await expect(page).toHaveURL(/kind=video/);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(tile('Time')).toContainText('1.7 h');

  await page.goto('/user/learner/stats');
  await expect(page.getByRole('region', { name: 'Time of both' })).toContainText('2 h 40 min: languages 1 h 30 min, STEM 1 h 10 min');
  await expect(page.getByRole('region', { name: 'Progress' })).toBeVisible();
  // The chart above has the period for the whole page.
  await expect(page.getByRole('group', { name: 'Period' })).toHaveCount(0);
  await page.getByRole('group', { name: 'Statistics of' }).getByRole('button', { name: 'STEM' }).click();
  await expect(tile('Time')).toContainText('1.2 h');
  await scope(page, 'Languages');
  await expect(page.getByRole('region', { name: 'Time of both' })).toBeHidden();
  await expect(page.getByRole('group', { name: 'Period' })).toBeVisible();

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
  await expect(page.getByRole('region', { name: 'In this period' })).toContainText('Episodes5');
});

test('shows the numbers of a period by type, with filters', async ({ page, request }) => {
  const media = { contentTitleNative: '本', jitenDifficulty: 2.5 };
  await addLog(request, { type: 'vn', time: 90, chars: 15000, mediaId: 'v1', mediaData: media });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await addLog(request, { type: 'audio', time: 600, description: 'Old podcast', date: daysAgo(800) });

  await page.goto('/user/learner/stats');
  await scope(page, 'Languages');
  const progress = page.getByRole('region', { name: 'Progress' });
  const tile = (name: string) => progress.getByRole('button', { name: new RegExp(`^${name}`) });
  await expect(tile('Time')).toContainText('2 h');
  await expect(progress.getByRole('img', { name: 'Time by day' }).locator('canvas')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Reading and listening' })).toContainText('1.5 hReading, 75%30 minListening, 25%');
  await expect(page.getByRole('region', { name: 'Time by type' }).getByRole('listitem')).toHaveText([/Visual Novel1.5 h, 75%/, /Audio30 min, 25%/]);

  // A tile chooses what the chart and the types show.
  await tile('Characters').click();
  await expect(page.getByRole('region', { name: 'Characters by type' }).getByRole('listitem')).toHaveText([/Visual Novel15,000, 100%/]);
  await tile('Time').click();

  // The address keeps the period.
  await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: 'All time' }).click();
  await expect(tile('Time')).toContainText('12 h');
  await page.reload();
  await expect(tile('Time')).toContainText('12 h');

  await page.getByRole('button', { name: 'Filters' }).click();
  const types = page.getByRole('group', { name: 'Types' });
  await types.getByRole('button', { name: 'Audio' }).click();
  await expect(tile('Time')).toContainText('10.5 h');
  await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(tile('Time')).toContainText('12 h');

  const tabs = page.getByRole('group', { name: 'Part of the statistics' });
  await tabs.getByRole('button', { name: 'Reading' }).click();
  await expect(page.getByRole('region', { name: 'Reading speed' })).toContainText('10,000 characters per hour');
  await expect(page.getByRole('region', { name: 'Speed by Jiten difficulty' })).toContainText('2 to 310,000 per hour');
  // Without the internet, the VN waits for its genres.
  await tabs.getByRole('button', { name: 'Genres' }).click();
  await expect(page.getByRole('region', { name: 'Time by genre and date' })).toContainText('No title with a genre in this period.');
  await expect(page.getByRole('region', { name: 'Time by genre', exact: true })).toContainText('12 h have no genre');
  await expect(page.getByText('1 visual novel without genres yet.')).toBeVisible();
  await tabs.getByRole('button', { name: 'Timeline' }).click();
  await expect(page.getByRole('region', { name: 'Timeline' })).toContainText('本');
});

test('has the first Sunday of a week in the timeline', async ({ page, request }) => {
  expect((await request.put('/api/users', { multipart: { weekStartsOn: '0' } })).ok()).toBe(true);
  // March 8, 2026 is a Sunday.
  const mediaData = { contentTitleNative: '日曜の本' };
  await addLog(request, { type: 'book', time: 60, mediaId: 'b1', mediaData, date: '2026-03-08T15:00:00.000Z' });
  await page.clock.setFixedTime(new Date('2026-03-11T15:00:00.000Z'));
  await page.goto('/user/learner/stats?tab=timeline&period=week');
  await expect(page.getByRole('region', { name: 'Timeline' })).toContainText('日曜の本');
});

test('shows the makers with the most time', async ({ page, request }) => {
  const book = (id: string, name: string, authors: string[]) => ({ mediaId: id, mediaData: { contentTitleNative: name, authors } });
  await addLog(request, { type: 'book', time: 60, ...book('b1', '猫の本', ['猫太郎']) });
  await addLog(request, { type: 'book', time: 30, ...book('b2', '犬の本', ['猫太郎', '犬次郎']) });
  await addLog(request, { type: 'vn', time: 90, mediaId: 'v1', mediaData: { contentTitleNative: '物語' } });
  await page.goto('/user/learner/stats?tab=makers');
  await expect(page.getByText('No title with a known studio in this period.')).toBeVisible();
  await expect(page.getByText(/^The makers of 1 title are still missing/)).toBeVisible();
  await page.getByRole('group', { name: 'Makers' }).getByRole('button', { name: 'Writers' }).click();
  const writers = page.getByRole('region', { name: 'Writers' });
  await expect(writers.getByRole('listitem').getByRole('button')).toHaveText([/猫太郎1.5 h2 titles/, /犬次郎30 min1 title/]);
  await writers.getByRole('button', { name: /猫太郎/ }).click();
  await expect(writers.getByRole('list').nth(1).getByRole('listitem')).toHaveText([/猫の本1 h/, /犬の本30 min/]);
});

test('races this year against the last one', async ({ page, request }) => {
  const lastYear = new Date().getFullYear() - 1;
  await addLog(request, { type: 'audio', time: 180, description: 'Podcast' });
  await page.goto('/user/learner/stats?tab=years');
  // Without study in the last year, there is nothing to race against.
  await expect(page.getByRole('region', { name: 'This year' })).toContainText('3 h');
  await addLog(request, { type: 'audio', time: 60, description: 'Old podcast', date: `${lastYear}-01-01T12:00:00Z` });
  const topics = await (await request.get('/api/stem/topics')).json();
  await request.post('/api/stem/logs', { data: { topics: [topics[0]._id], minutes: 60 } });
  await page.reload();
  const race = page.getByRole('region', { name: 'Race against last year' });
  await expect(race).toContainText('3 h ahead4 h this year, 1 h last year up to this day');
  await expect(race.getByRole('img').locator('canvas')).toBeVisible();
  await scope(page, 'Languages');
  await expect(race).toContainText('2 h ahead3 h this year');
  await scope(page, 'STEM');
  await expect(page.getByRole('region', { name: 'This year' })).toContainText('1 h');
});

test('shows a row for each year', async ({ page, request }) => {
  const year = new Date().getFullYear();
  await addLog(request, { type: 'reading', time: 60, chars: 9000, description: 'Novel', date: `${year - 1}-03-04T12:00:00Z` });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await addLog(request, { type: 'audio', time: 120, description: 'Tape', unknownDate: true });
  await page.goto('/user/learner/stats?tab=years');
  const table = page.getByRole('table', { name: 'Year by year' });
  await expect(table.getByRole('row')).toHaveText([
    /^YearTime/,
    new RegExp(`^${year}so far30 min00-1 day$`),
    new RegExp(`^${year - 1}since Mar 41 h9,00009,0001 day$`),
    /^No date2 h00--$/,
  ]);
  await page.getByRole('group', { name: 'Statistics of' }).getByRole('button', { name: 'STEM' }).click();
  await expect(page.getByText('No logs yet.')).toBeVisible();
  await page.getByRole('group', { name: 'Statistics of' }).getByRole('button', { name: 'Languages' }).click();
  await table.getByRole('link', { name: String(year - 1) }).click();
  await expect(page).toHaveURL(new RegExp(`/wrapped\\?year=${year - 1}$`));
});

test('shows when the titles are from', async ({ page, request }) => {
  const book = (id: string, time: number, publishedDate?: string) =>
    addLog(request, { type: 'book', time, mediaId: id, mediaData: { contentTitleNative: id, publishedDate } });
  await book('b1', 60, '1999');
  await book('b2', 30, '2004');
  await book('b3', 120, '2010-05');
  await book('b4', 15);
  await page.goto('/user/learner/stats?tab=years');
  const card = page.getByRole('region', { name: 'When your titles are from' });
  await expect(card).toContainText('Half of your titles are from 2004 or later.');
  await expect(card).toContainText('1 title has no known year.');
  await expect(card.getByRole('img', { name: 'Titles by release year' }).locator('canvas')).toBeVisible();
  await card.getByRole('button', { name: 'Hours' }).click();
  await expect(card).toContainText('Half of your time is in titles from 2010 or later.');
  await expect(card).toContainText('no known year (15 min).');
  await expect(card.getByRole('img', { name: 'Hours by release year' }).locator('canvas')).toBeVisible();
});

test.describe('in one time zone', () => {
  test.use({ timezoneId: 'UTC' });

  test('shows the best hours of the day', async ({ page, request }) => {
    const at = (day: number, hour: number) => `2026-03-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:15:00Z`;
    for (const day of [1, 2, 3, 4, 5]) {
      await addLog(request, { type: 'reading', time: 30, chars: 6000, description: 'Evening', date: at(day, 21) });
      await addLog(request, { type: 'reading', time: 30, chars: 4000, description: 'Morning', date: at(day, 8) });
      // A chosen day has no time.
      await addLog(request, { type: 'reading', time: 30, chars: 60000, description: 'Some day', date: at(day, 12), dayOnly: true });
    }
    await page.goto('/user/learner/stats?tab=reading&period=total');
    const speed = page.getByRole('region', { name: 'Speed by hour of the day' });
    await expect(speed).toContainText(/You read fastest from 9.PM to 10.PM, with 12,000 characters per hour\./);
    await expect(speed.getByRole('img').locator('canvas')).toBeVisible();

    const topics = await (await request.get('/api/stem/topics')).json();
    const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
    const log = async (hour: number, right: number) => {
      const exercises = Array.from({ length: 10 }, (_, index) => ({
        where: { text: `Page ${hour}, ${index}` },
        topics: [topic],
        difficulty: 3,
        result: index < right ? 'right' : 'wrong',
      }));
      const answer = await request.post('/api/stem/logs', { data: { topics: [topic], minutes: 60, date: at(1, hour), exercises } });
      expect(answer.ok(), await answer.text()).toBe(true);
    };
    await log(9, 9);
    await log(20, 5);
    await page.goto('/stem/stats?tab=exercises&period=total');
    await expect(page.getByRole('region', { name: 'Right answers by hour of the day' })).toContainText(/First try: best from 9.AM to 10.AM, with 90% right\./);
  });
});

test('saves and copies a chart as an image', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await addLog(request, { type: 'reading', time: 60, chars: 9000, description: 'Novel' });
  await page.goto('/user/learner/stats?tab=reading&period=month');
  const button = page.getByRole('button', { name: 'Picture of Reading speed', exact: true });
  await button.click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Save image' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^reading-speed-\d{4}-\d{2}-\d{2}\.png$/);
  const image = await readFile(await file.path());
  // The first bytes of a PNG, and its width in two pixels for each one of the page.
  expect(image.subarray(1, 4).toString()).toBe('PNG');
  const card = await page.getByRole('region', { name: 'Reading speed' }).boundingBox();
  expect(Math.abs(image.readUInt32BE(16) - 2 * (card!.width + 48))).toBeLessThan(4);

  await button.click();
  await page.getByRole('menuitem', { name: 'Copy image' }).click();
  await expect(page.getByText('Image copied')).toBeVisible();
  expect(await page.evaluate(async () => (await navigator.clipboard.read())[0].types)).toEqual(['image/png']);
});

test('names the tags of the filter in a saved picture', async ({ page, request }) => {
  const tag = async (name: string) => (await (await request.post('/api/tags', { data: { name, color: '#3b82f6' } })).json())._id as string;
  const [study] = [await tag('Study'), await tag('Fun')];
  await addLog(request, { type: 'reading', time: 60, chars: 9000, description: 'Novel', tags: [study] });
  await page.goto('/user/learner/stats?tab=reading&period=month');
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: /^Tags/ }).click();
  await page.getByRole('button', { name: 'Study', exact: true }).nth(0).click();
  await page.getByRole('button', { name: 'Fun', exact: true }).nth(1).click();
  // The texts of the picture are on the page only while the app makes it.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seenTexts: seen });
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes) for (const node of addedNodes) seen.push(node.textContent ?? '');
    }).observe(document.documentElement, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Picture of Reading speed', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Save image' }).click();
  await download;
  const texts = await page.evaluate(() => (window as unknown as { seenTexts: string[] }).seenTexts.join('\n'));
  expect(texts).toContain('With Study');
  expect(texts).toContain('Without Fun');
});
