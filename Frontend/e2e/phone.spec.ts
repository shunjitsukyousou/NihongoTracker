import type { APIRequestContext, Page } from '@playwright/test';
import { addLog, choose, expect, test } from './test';

/**
 * Runs the page as the Android app, connected to the server. SecureStorage is in localStorage, and
 * the session timer keeps its state there too, and the other plugins of Android answer nothing.
 */
async function asPhone(page: Page, request: APIRequestContext, baseURL: string) {
  const { user, session } = await (await request.post('/api/auth/mobile/session', { data: { name: 'Test' } })).json();
  await page.addInitScript(
    ({ computer, user, session }) => {
      const secure = ['internalGetItem', 'internalSetItem', 'internalRemoveItem'].map((name) => ({ name, rtype: 'promise' }));
      const headers = {
        find: (is: (header: { name: string }) => boolean) =>
          is({ name: 'SecureStorage' }) ? { methods: secure } : { methods: { find: () => ({ rtype: 'promise' }) } },
      };
      const nativePromise = async (plugin: string, method: string, options: { prefixedKey: string; data: string; before: string }) => {
        if (plugin === 'NihongoSessionTimer') {
          const state = localStorage.getItem('timer');
          if (method === 'replace' && options.before !== state) return { state, replaced: false };
          if (method === 'start' || method === 'replace') localStorage.setItem('timer', options.data);
          if (method === 'stop') localStorage.removeItem('timer');
          return { state: localStorage.getItem('timer'), replaced: true, notifications: 'granted' };
        }
        if (plugin !== 'SecureStorage') return {};
        if (method === 'internalSetItem') localStorage.setItem('secure', options.data);
        return { data: localStorage.getItem('secure'), success: true };
      };
      Object.assign(window, {
        androidBridge: { postMessage: () => undefined },
        Capacitor: { PluginHeaders: headers, nativePromise, nativeCallback: () => 'id' },
      });
      if (localStorage.getItem('secure')) return;
      localStorage.setItem('secure', JSON.stringify(session));
      localStorage.setItem('nihongo.computer', computer);
      localStorage.setItem('userData', JSON.stringify({ state: { user }, version: 0 }));
    },
    { computer: new URL(baseURL).origin, user, session },
  );
}

/** The computer does not answer, but the app itself still loads. */
const disconnect = (page: Page) => page.route('**/api/**', (route) => route.abort());

async function openForm(page: Page, resource: string) {
  await page.goto(`/stem/log?resource=${resource}`);
  await expect(page.getByRole('textbox', { name: 'Hours' })).toBeVisible();
}

test('keeps STEM logs on the phone until the computer answers', async ({ page, request, baseURL }) => {
  test.slow();
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3, topics: [topic] } })
  ).json();
  await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits' } });
  const serverLogs = async () => (await (await request.get('/api/stem/logs')).json()).logs;

  // The app loads the book before the user opens it. The page of the book comes last.
  await asPhone(page, request, baseURL!);
  const loaded = page.waitForResponse((answer) => answer.url().includes(`stem/exercises?resource=${book._id}`));
  await page.goto('/notifications');
  await loaded;
  await page.waitForTimeout(500);
  await disconnect(page);

  await openForm(page, book._id);
  await page.getByRole('button', { name: 'Select sections' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Limits' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Limits is done' }).check();
  await page.getByRole('textbox', { name: 'Hours' }).fill('1');
  await page.getByRole('textbox', { name: 'Number of exercises of Algebra' }).fill('2');
  for (const number of [1, 2])
    await page.getByRole('group', { name: `Difficulty of exercise ${number}` }).getByRole('button', { name: 'Difficulty 2' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();

  // The lists and the numbers have the log, and the next one continues after its exercises.
  await page.goto('/stem');
  await expect(page.getByRole('region', { name: 'Today', exact: true })).toContainText('1 h2 exercises');
  await expect(page.getByRole('article', { name: 'Calculus' })).toContainText('Pending');
  await openForm(page, book._id);
  await page.getByRole('textbox', { name: 'Number of exercises of Algebra' }).fill('1');
  await expect(page.getByRole('textbox', { name: 'Number of exercise 1' })).toHaveValue('1');
  await page.getByRole('button', { name: 'Select sections' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Limits' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Select', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Number of exercise 3' })).toBeVisible();
  await page.getByRole('group', { name: 'Difficulty of exercise 3' }).getByRole('button', { name: 'Difficulty 4' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();

  // The timer continues after the waiting exercises too.
  await page.goto(`/stem/resources/${book._id}`);
  await page.getByRole('button', { name: 'Start timer' }).click();
  await choose(page, 'Section', 'Limits');
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'First exercise' })).toHaveValue('4');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await page.goto('/stem');

  // The first log can still change.
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Edit log' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Hours' })).toHaveValue('1');
  await page.getByRole('textbox', { name: 'Hours' }).fill('2');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();
  expect(await serverLogs()).toEqual([]);

  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect.poll(async () => (await serverLogs()).length).toBe(2);
  // The logs of a phone that was away give one animation when they arrive.
  await expect(page.getByText(/^\+\d+ XP$/)).toBeVisible();
  const minutes = (await serverLogs()).map((log: { minutes: number | null }) => log.minutes).sort();
  expect(minutes).toEqual([120, null]);
  const { sections } = await (await request.get(`/api/stem/resources/${book._id}`)).json();
  expect(sections[0]).toMatchObject({ status: 'done', exercises: { tried: 3, lastNumber: 3 } });
  await page.goto('/stem/logs');
  await expect(page.getByRole('article', { name: 'Calculus' })).toHaveCount(2);
  await expect(page.getByRole('article').getByText('Pending')).toHaveCount(0);
});

test('keeps review answers on the phone until the computer answers', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const date = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const exercises = ['One', 'Two'].map((text) => ({
    where: { text }, topics: [topics[0]._id], difficulty: 3, result: 'wrong',
  }));
  expect((await request.post('/api/stem/logs', { data: { date, exercises } })).ok()).toBe(true);
  const due = async () => (await (await request.get('/api/stem/reviews')).json()).exercises.length;

  await asPhone(page, request, baseURL!);
  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: 'Start Without a resource' }).click();
  await disconnect(page);
  await page.getByRole('button', { name: 'Right' }).click();
  await expect(page.getByText('2 of 2')).toBeVisible();
  // The answer never left the phone, so an undo takes it out of the outbox.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Wrong' }).click();
  await expect(page.getByText('2 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Right' }).click();
  await expect(page.getByRole('heading', { name: 'Reviews done' })).toBeVisible();
  await expect(page.getByText('XP of 1 answer pending')).toBeVisible();
  await page.goto('/stem/reviews');
  await expect(page.getByText('No reviews due today')).toBeVisible();
  expect(await due()).toBe(2);

  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect.poll(due).toBe(0);
  const list = await (await request.get('/api/stem/exercises')).json();
  expect(list.map((exercise: { tries: number }) => exercise.tries)).toEqual([2, 2]);
});

test('times problems on the phone without the computer', async ({ page, request, baseURL }) => {
  test.slow();
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const data = { title: 'Calculus', kind: 'textbook', level: 3, topics: [topic] };
  const book = await (await request.post('/api/stem/resources', { data })).json();
  await page.clock.install();
  await asPhone(page, request, baseURL!);
  const loaded = page.waitForResponse((answer) => answer.url().includes(`stem/exercises?resource=${book._id}`));
  await page.goto('/notifications');
  await loaded;
  await page.waitForTimeout(500);
  await disconnect(page);

  await page.goto(`/stem/resources/${book._id}`);
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  const title = page.getByRole('region', { name: 'Current problem' }).getByRole('heading');
  await expect(title).toHaveText('Exercise 1');
  await page.clock.fastForward(120_000);
  await page.getByRole('button', { name: 'Right' }).click();
  await expect(title).toHaveText('Exercise 2');

  // A press on the notification changes the state of the phone before the app reads it.
  await page.clock.fastForward(60_000);
  await page.evaluate(() => {
    const timer = JSON.parse(localStorage.getItem('timer')!);
    timer.events.push({ type: 'wrong', at: Date.now() });
    localStorage.setItem('timer', JSON.stringify(timer));
  });
  await page.clock.fastForward(60_000);
  await page.getByRole('button', { name: 'Right' }).click();
  await expect(title).toHaveText('Exercise 4');

  await page.goto('/stem');
  await page.getByRole('region', { name: 'Problem timer' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('region', { name: 'Problem timer' }).getByRole('link', { name: 'Stop' }).click();
  await expect(page.getByRole('textbox', { name: 'Minutes', exact: true })).toHaveValue('4');
  for (const number of [1, 2, 3])
    await page.getByRole('group', { name: `Difficulty of exercise ${number}` }).getByRole('button', { name: 'Difficulty 2' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('timer'))).toBeNull();

  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  const logs = async () => (await (await request.get('/api/stem/logs')).json()).logs;
  await expect.poll(async () => (await logs()).length).toBe(1);
  expect((await logs())[0].minutes).toBe(4);
});

test('goes back from an exercise to its resource without history', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3, topics: [topics[0]._id] } })
  ).json();
  const exercises = [{ where: { number: 1 }, topics: [topics[0]._id], difficulty: 3, result: 'right' }];
  await request.post('/api/stem/logs', { data: { resourceId: book._id, exercises } });
  const [exercise] = await (await request.get('/api/stem/exercises')).json();

  await asPhone(page, request, baseURL!);
  await page.goto(`/stem/exercises/${exercise._id}`);
  await expect(page.getByText('Calculus').first()).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('nihongo:native-back', { cancelable: true })));
  await expect(page).toHaveURL(new RegExp(`/stem/resources/${book._id}\\?tab=exercises$`));
});

test('selects logs of both kinds on the phone', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  await request.post('/api/stem/logs', { data: { topics: [topics[0]._id], minutes: 30, note: 'Lecture' } });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await asPhone(page, request, baseURL!);
  await page.goto('/records');
  const row = (text: string) => page.getByRole('checkbox', { name: 'Select log' }).filter({ hasText: text });
  await expect(row('Lecture')).toBeVisible();

  // Hold the language log, then a tap selects the STEM log too.
  await row('Podcast').hover();
  await page.mouse.down();
  await expect(row('Podcast')).toBeChecked();
  await page.mouse.up();
  await row('Lecture').getByText('Lecture').click();
  await expect(row('Lecture')).toBeChecked();
  await expect(page.getByRole('toolbar', { name: 'Selected STEM logs' })).toContainText('1 STEM log selected');
  await expect(page.getByText('Language logs')).toBeVisible();
  await expect(page).toHaveURL(/\/records$/);
});
