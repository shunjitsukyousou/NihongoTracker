import { devices, type Page } from '@playwright/test';
import { addLog, choose, expect, test } from './test';

const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor } = devices['Pixel 7'];
test.use({ viewport, userAgent, isMobile, hasTouch, deviceScaleFactor });

test('opens the app in the browser of a phone with the code of the computer', async ({ page, request }) => {
  await addLog(request, { type: 'reading', description: 'A long evening', time: 45 });
  const access = await (await request.put('/api/phone', { data: { enabled: true } })).json();
  // The test runs on the computer, so the address of the network does not matter.
  const phone = `http://127.0.0.1:${access.addresses[0].split(':')[1]}`;

  // A page inside the app also asks for the code first.
  await page.goto(`${phone}/stem`);
  await expect(page.getByRole('heading', { name: 'Connect this phone' })).toBeVisible();
  const send = async (code: string) => {
    await page.getByRole('textbox', { name: 'Code' }).fill(code);
    await page.getByRole('button', { name: 'Connect' }).click();
  };
  const { code } = await (await request.post('/api/phone/code')).json();
  await send(code === '000000' ? '000001' : '000000');
  await expect(page.getByRole('alert')).toContainText('This code is not valid');
  await send(code);
  await expect(page.getByRole('heading', { name: 'STEM', exact: true })).toBeVisible();

  // The phone stays connected, and it shows and saves the logs of the computer.
  await page.reload();
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByText('A long evening').first()).toBeVisible();
  const saved = await page.evaluate(async () => {
    const body = JSON.stringify({ type: 'reading', description: 'On the train', time: 10, date: new Date().toISOString() });
    return (await fetch('/api/logs', { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status;
  });
  expect(saved).toBe(200);
  expect(JSON.stringify(await (await request.get('/api/users/learner/logs')).json())).toContain('On the train');

  // Only the computer has the backups and the sync.
  await page.goto(`${phone}/settings?tab=advanced`);
  await expect(page.getByRole('heading', { name: 'This phone' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Backup' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Disconnect this phone' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('heading', { name: 'Connect this phone' })).toBeVisible();
  expect((await (await request.get('/api/phone')).json()).phones).toEqual([]);
});

test('connects a phone that scans the picture of the computer', async ({ page, request }) => {
  const access = await (await request.put('/api/phone', { data: { enabled: true } })).json();
  const phone = `http://127.0.0.1:${access.addresses[0].split(':')[1]}`;
  const sent: string[] = [];
  page.on('request', (other) => sent.push(other.url()));
  const newCode = async () => (await (await request.post('/api/phone/code')).json()).code as string;

  // An old picture does not work, and the form for a code stays.
  const old = await newCode();
  const code = await newCode();
  await page.goto(`${phone}/#code=${old === code ? '000000' : old}`);
  await expect(page.getByRole('alert')).toContainText('This code is not valid');
  // The camera can open the next one in the same tab.
  await page.evaluate((next) => { window.location.hash = `code=${next}`; }, code);
  await expect(page.getByRole('region', { name: 'Activity' })).toBeVisible();
  expect(page.url()).toBe(`${phone}/`);
  await page.goBack();
  expect(page.url()).not.toContain(code);
  expect(sent.filter((url) => url.includes(code))).toEqual([]);
  expect((await (await request.get('/api/phone')).json()).phones).toHaveLength(1);
});

test('times a session, and logs it', async ({ page, request }) => {
  await addLog(request, { type: 'book', time: 60, pages: 40, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
  await page.goto('/book/test-1');
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page).toHaveURL(/session/);
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();

  // The timer continues on other pages, and after a reload.
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Home' }).click();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Open session' })).toBeVisible();
  await page.getByRole('link', { name: 'Log session' }).click();
  const name = page.getByPlaceholder('Search for media...');
  await expect(name).toHaveValue('猫の本');

  // Cancel goes back to the timer, which still has the time.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/session$/);
  await page.getByRole('button', { name: 'Log session' }).click();
  await expect(name).toHaveValue('猫の本');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  await expect(page.getByRole('region', { name: 'Activity' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open session' })).toHaveCount(0);
  await expect.poll(async () => (await (await request.get('/api/users/learner/logs')).json()).length).toBe(2);
  const [log] = await (await request.get('/api/users/learner/logs')).json();
  expect(Date.parse(log.startedAt)).toBeLessThanOrEqual(Date.parse(log.endedAt));
  expect(Date.parse(log.endedAt)).toBeLessThanOrEqual(Date.parse(log.date));
});

test('asks for the real time of a forgotten session', async ({ page, request }) => {
  const book = { type: 'book', pages: 10, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } };
  for (const time of [40, 50, 60]) await addLog(request, { ...book, time });
  await page.clock.install();
  await page.goto('/book/test-1');
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.clock.fastForward(7 * 60 * 60_000);
  await page.getByRole('button', { name: 'Log session' }).click();

  const question = page.getByRole('dialog').filter({ hasText: 'Did you forget the timer?' });
  await expect(question).toContainText('It ran for 7 h');
  await expect(question).toContainText('Usually 50 min');
  await expect(question.getByRole('spinbutton', { name: 'Minutes' })).toHaveValue('50');
  await question.getByRole('button', { name: 'Keep all' }).click();
  await expect(page.getByPlaceholder('Hours')).toHaveValue('7');
  await page.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Log session' }).click();
  await question.getByRole('spinbutton', { name: 'Hours' }).fill('8');
  await question.getByRole('button', { name: 'Use this time' }).click();
  await expect(question).toContainText('Enter a time from 1 min to 7 h');
  await question.getByRole('spinbutton', { name: 'Hours' }).fill('1');
  await question.getByRole('spinbutton', { name: 'Minutes' }).fill('10');
  await question.getByRole('button', { name: 'Use this time' }).click();
  await expect(page.getByPlaceholder('Minutes')).toHaveValue('10');
  await expect(page.getByPlaceholder('Search for media...')).toHaveValue('猫の本');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();

  const logs = async () => await (await request.get('/api/users/learner/logs')).json();
  await expect.poll(async () => (await logs()).length).toBe(4);
  const log = (await logs()).find(({ time }: { time: number }) => time === 70);
  // The end moves back with the time.
  expect(Math.round((Date.parse(log.endedAt) - Date.parse(log.startedAt)) / 60_000)).toBe(70);
});

/** The pages of the app, in parts that run at the same time. */
const NARROW_PAGES: [part: string, paths: string[]][] = [
  ['Home and the logs', ['/', '/day', '/book/test-1', '/log', '/log-check', '/log-check?tab=gaps', '/deleted-logs', '/bring-back']],
  ['the profile', ['/user/learner', '/user/learner/stats', '/user/learner/stats?tab=years', '/user/learner/goals', '/user/learner/goals?tab=week', '/user/learner/wrapped', '/user/learner/story', '/user/learner/wrapped?view=covers', '/user/learner/list', '/user/learner/list?view=table', '/user/learner/list?view=table&order=speed.desc']],
  ['the quizzes and the settings', ['/quiz', '/quiz?tab=quizzes', '/quiz?tab=reports', '/quiz?tab=mistakes', '/settings', '/check-up', '/whats-new']],
  ['STEM', ['/stem', '/stem/log', '/stem/resources', '/stem/map', '/stem/map/57e000000000010000000008', '/stem/topics', '/stem/topics/57e000000000010000000008', '/stem/topics/57e000000000010000000008/known']],
  ['the rest of STEM', ['/stem/logs', '/stem/reviews', '/stem/practice', '/stem/mistakes', '/stem/stats', '/stem/stats?tab=exercises', '/stem/stats?tab=topics', '/stem/stats?tab=insights']],
];

for (const [part, paths] of NARROW_PAGES)
  test(`has no page that is wider than a phone: ${part}`, async ({ page, request }) => {
    test.slow();
    await addLog(request, { type: 'reading', description: 'A long evening', time: 45 });
    await addLog(request, { type: 'book', time: 60, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
    await addLog(request, { type: 'vn', time: 60, chars: 90000, description: 'Odd' });
    for (const path of paths) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect.soft(await tooWide(page), path).toEqual([]);
    }
  });

test('shows all tabs and choices of the statistics on a small phone', async ({ page, request }) => {
  await addLog(request, { type: 'vn', time: 60, chars: 9000, description: 'Novel' });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/user/learner/stats');
  await page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name: 'Languages', exact: true }).click();
  const tabs = page.getByRole('group', { name: 'Part of the statistics' }).getByRole('button');
  await expect(tabs).toHaveText([/Overview/, /Reading/, /Genres/, /Makers/, /Timeline/, /Years/, /List/, /Insights/]);
  for (const part of [...(await tabs.all()), page.getByRole('link', { name: 'Achievements', exact: true }), page.getByRole('button', { name: 'Filters' })]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
  await choose(page, 'Period', 'All time');
  await expect(page).toHaveURL(/period=total/);

  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'zh'] } });
  await page.goto('/user/learner/stats?tab=languages');
  await expect(page.getByRole('table', { name: 'Numbers of the languages' })).toBeVisible();
  expect(await tooWide(page)).toEqual([]);

  await page.goto('/stem/stats');
  await expect(tabs).toHaveText([/Overview/, /Exercises/, /Topics/, /Years/, /Insights/]);
  for (const part of [...(await tabs.all()), page.getByRole('link', { name: 'Statistics', exact: true })]) {
    const box = (await part.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
});

test('has a list of logs without a title that is not wider than a phone', async ({ page, request }) => {
  await addLog(request, { type: 'vn', time: 60, chars: 9000, description: 'A visual novel with a very long name' });
  await page.goto('/log-check?tab=titles');
  await expect(page.getByRole('article')).toBeVisible();
  expect(await tooWide(page)).toEqual([]);
});

/** The page hides what is past its edge, so its own width does not show it. A part that scrolls is fine. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const isClipped = (element: Element) => {
      for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement)
        if (getComputedStyle(parent).overflowX !== 'visible') return true;
      return false;
    };
    return [...document.querySelectorAll('body *')]
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1 && !isClipped(element))
      .map((element) => `${element.tagName} ${element.getAttribute('class')}`);
  });
