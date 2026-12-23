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

/** The dialog with this title. Another one can be open below it. */
const dialog = (page: Page, title: string) =>
  page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: title }) }).last();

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
  // Two exercises of difficulty 2 at level 3 give 8 XP, and the server must agree.
  await expect(page.getByRole('article', { name: 'Calculus' })).toContainText('1 h · 8 XP');
  await openForm(page, book._id);
  await page.getByRole('textbox', { name: 'Number of exercises of Algebra' }).fill('1');
  // The form starts with the section of the waiting log.
  await expect(page.getByRole('textbox', { name: 'Number of exercise 3' })).toBeVisible();
  await page.getByRole('group', { name: 'Difficulty of exercise 3' }).getByRole('button', { name: 'Difficulty 4' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();

  // The timer continues after the waiting exercises too.
  await page.goto(`/stem/resources/${book._id}`);
  await expect(page.getByRole('listitem').filter({ hasText: 'Limits' })).toContainText('3 exercises');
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
  expect((await serverLogs()).map((log: { xp: number }) => log.xp).sort()).toEqual([8, 8]);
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

test('keeps notes and retired exercises on the phone until the computer answers', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const date = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const exercises = ['One', 'Two', 'Three'].map((text) => ({
    where: { text }, topics: [topics[0]._id], difficulty: 3, result: 'wrong',
  }));
  expect((await request.post('/api/stem/logs', { data: { date, exercises } })).ok()).toBe(true);
  type Exercise = { note: string; retired: boolean; where: { text: string } };
  const saved = async () =>
    ((await (await request.get('/api/stem/exercises')).json()) as Exercise[])
      .map(({ where, note, retired }) => `${where.text}, ${note || 'none'}, ${retired}`).sort();

  await asPhone(page, request, baseURL!);
  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: 'Start Without a resource' }).click();
  await disconnect(page);
  const title = page.getByRole('article', { name: 'Review' }).getByRole('heading');
  const first = (await title.textContent())!;
  for (const [button, note] of [['Add note', 'Draw it'], ['Edit note', 'Draw it first']]) {
    await page.getByRole('button', { name: button }).click();
    await page.getByRole('textbox', { name: 'Note' }).fill(note);
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(note, { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(title).not.toHaveText(first);
  const second = (await title.textContent())!;
  await page.getByRole('button', { name: 'Retire' }).click();
  await expect(page.getByText('1 of 2')).toBeVisible();

  // The list and a new session show the changes that wait.
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await expect(page.getByText('2 due today')).toBeVisible();
  await page.getByRole('button', { name: 'Start Without a resource' }).click();
  await expect(title).toHaveText(first);
  await expect(page.getByText('Draw it first', { exact: true })).toBeVisible();
  expect((await saved()).every((text) => text.endsWith('none, false'))).toBe(true);

  await page.getByRole('button', { name: /pending/i }).click();
  await expect(page.getByRole('dialog').getByText(`${second} · retire`)).toBeVisible();
  await page.unroute('**/api/**');
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect.poll(saved).toContain(`${first}, Draw it first, false`);
  await expect.poll(saved).toContain(`${second}, none, true`);
});

test('shows a rejected note at once, and saves the next one', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const date = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const exercises = [{ where: { text: 'One' }, topics: [topics[0]._id], difficulty: 3, result: 'wrong' }];
  await request.post('/api/stem/logs', { data: { date, exercises } });
  await asPhone(page, request, baseURL!);
  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: 'Start Without a resource' }).click();
  await page.route('**/api/stem/exercises/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 400, json: { message: 'The note is too long' } })
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Add note' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Too long');
  const save = page.getByRole('dialog').getByRole('button', { name: 'Save' });
  await save.click();
  await expect(page.getByRole('dialog')).toContainText('The note is too long');
  await page.unroute('**/api/stem/exercises/*');
  await page.getByRole('textbox', { name: 'Note' }).fill('Short');
  await save.click();
  // The dialog closes only after the answer of the computer.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Short', { exact: true })).toBeVisible();
  const [exercise] = await (await request.get('/api/stem/exercises')).json();
  expect(exercise.note).toBe('Short');
});

test('shows the statuses of sections before the computer has the logs', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3, topics: [topics[0]._id] } })
  ).json();
  await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Chapter\n  One\n  Two\nAlone' } });
  type Section = { name: string; status: string };
  const saved = async () =>
    ((await (await request.get(`/api/stem/resources/${book._id}`)).json()).sections as Section[]).map(({ name, status }) => `${name}: ${status}`);

  await asPhone(page, request, baseURL!);
  const loaded = page.waitForResponse((answer) => answer.url().includes(`stem/exercises?resource=${book._id}`));
  await page.goto('/notifications');
  await loaded;
  await page.waitForTimeout(500);
  await disconnect(page);
  const addLog = async (sections: string[], done: string[]) => {
    await openForm(page, book._id);
    await page.getByRole('button', { name: /^(Select sections|Change)$/ }).click();
    for (const name of sections) await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Select', exact: true }).click();
    for (const name of done) await page.getByRole('checkbox', { name: `${name} is done` }).check();
    await page.getByRole('textbox', { name: 'Hours' }).fill('1');
    await page.getByRole('button', { name: 'Save log' }).click();
    await expect(page.getByText('Saved on this phone.')).toBeVisible();
  };
  const shown = async (statuses: Record<string, string>) => {
    await page.goto(`/stem/resources/${book._id}`);
    for (const [name, status] of Object.entries(statuses))
      await expect(page.getByLabel(`Status of ${name}`)).toHaveText(new RegExp(status));
  };

  await addLog(['One'], ['One']);
  await shown({ Chapter: 'In progress', One: 'Done', Two: 'Not started', Alone: 'Not started' });
  // The form starts with One of the first log, and its box is checked, so it stays done.
  await addLog(['Two', 'Alone'], ['Two']);
  await shown({ Chapter: 'Done', One: 'Done', Two: 'Done', Alone: 'In progress' });
  expect((await saved()).every((text) => text.endsWith('not-started'))).toBe(true);

  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect.poll(saved).toEqual(['Chapter: done', 'One: done', 'Two: done', 'Alone: in-progress']);
});

test('shows statistics that the phone never opened, also on the next day', async ({ page, request, baseURL }) => {
  // The day is in the middle of a month and of a week.
  const date = '2026-06-10T12:00:00Z';
  await page.clock.setFixedTime(new Date(date));
  const topics = await (await request.get('/api/stem/topics')).json();
  await request.post('/api/stem/logs', { data: { topics: [topics[0]._id], minutes: 90, date } });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date });
  await asPhone(page, request, baseURL!);
  // This request is in the last group.
  const loaded = page.waitForResponse((answer) => answer.url().includes('/immersionlist/stats'));
  await page.goto('/notifications');
  await loaded;
  await page.waitForTimeout(500);
  await disconnect(page);

  await page.clock.setFixedTime(new Date('2026-06-11T12:00:00Z'));
  const time = page.locator('dl > div').filter({ hasText: 'Time' });
  for (const period of ['week', 'month', 'year', 'total']) {
    await page.goto(`/stem/stats?period=${period}`);
    await expect(time).toContainText('1 h 30 min');
  }
  await page.goto('/user/learner/stats');
  await expect(page.getByRole('region', { name: 'Time of both' })).toContainText('languages 30 min, STEM 1 h 30 min');
  await expect(page.getByRole('heading', { name: "learner's Statistics" })).toBeVisible();
  await page.getByRole('button', { name: 'All Time' }).click();
  await page.getByRole('button', { name: 'This Month' }).click();
  await expect(page.getByRole('heading', { name: "learner's Statistics" })).toBeVisible();
  await page.goto('/user/learner/stats?tab=insights');
  await expect(page.getByText('Insights could not be loaded')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /reading speed/i }).first()).toBeVisible();
});

test('shows statistics with a filter that the phone never opened', async ({ page, request, baseURL }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const [math, other] = topics.filter((topic: { parents: string[] }) => !topic.parents.length);
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Calculus', kind: 'textbook', level: 3, topics: [math._id] } })
  ).json();
  await request.post('/api/stem/logs', { data: { resourceId: book._id, minutes: 60 } });
  await request.post('/api/stem/logs', { data: { topics: [other._id], minutes: 30 } });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await addLog(request, { type: 'video', time: 90, description: 'Video' });

  const filtered: string[] = [];
  page.on('request', (sent) => {
    if (/stats\?.*(kind|resource|topic|type)=/.test(sent.url())) filtered.push(sent.url());
  });
  await asPhone(page, request, baseURL!);
  await page.goto('/notifications');
  // One kind, one resource, two subjects, and two types, each with five periods.
  await expect.poll(() => filtered.length).toBe(30);
  await page.waitForTimeout(500);
  // Nothing changed, so the next start does not load them again.
  const again = page.waitForResponse((answer) => answer.url().includes('/immersionlist/stats'));
  await page.reload();
  await again;
  await page.waitForTimeout(1000);
  expect(filtered).toHaveLength(30);
  await disconnect(page);

  const time = page.locator('dl > div').filter({ hasText: 'Time' });
  await page.goto('/stem/stats?period=week');
  await expect(time).toContainText('1 h 30 min');
  await choose(page, 'Resource', 'Calculus');
  await expect(time).toContainText('1 h');
  await expect(time).not.toContainText('30 min');
  await page.goto(`/stem/stats?period=year&topic=${other._id}`);
  await expect(time).toContainText('30 min');
  await expect(time).not.toContainText('1 h');

  await page.goto('/user/learner/stats');
  await expect(page.getByText('2 hours').first()).toBeVisible();
  await page.getByRole('button', { name: 'All Types' }).click();
  await page.getByRole('button', { name: 'Select none' }).click();
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await expect(page.getByText('0.5 hours').first()).toBeVisible();
  await expect(page.getByText('2 hours')).toHaveCount(0);
  // The phone does not have two types together. The user can go back to the whole statistics.
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('does not answer');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('heading', { name: "learner's Statistics" })).toBeVisible();
});

test('adds a resource, sections, and a topic without the computer', async ({ page, request, baseURL }) => {
  test.slow();
  const topics = await (await request.get('/api/stem/topics')).json();
  const algebra = topics.find((topic: { name: string }) => topic.name === 'Algebra');
  await asPhone(page, request, baseURL!);
  const loaded = page.waitForResponse((answer) => answer.url().includes('/immersionlist/stats'));
  await page.goto('/notifications');
  await loaded;
  await page.waitForTimeout(500);
  await disconnect(page);

  // The form adds a topic, a resource with it, and two sections.
  await page.goto('/stem/resources');
  await page.getByRole('button', { name: 'New resource' }).first().click();
  const form = dialog(page, 'New resource');
  await form.getByRole('textbox', { name: 'Title' }).fill('Abstract Algebra');
  await form.getByRole('radio').nth(2).check();
  await form.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Filter topics' }).last().fill('Groups');
  await page.getByRole('button', { name: 'Add “Groups”' }).click();
  await dialog(page, 'Add “Groups” below').getByText('Algebra', { exact: true }).click();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await form.getByRole('textbox', { name: /Table of contents/ }).fill('Basics\n  Subgroups');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Abstract Algebra Pending' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Subgroups Pending' })).toBeVisible();
  const id = new URL(page.url()).pathname.split('/').pop()!;

  // It also opens after a restart, and a log can use it.
  await openForm(page, id);
  await page.getByRole('button', { name: 'Select sections' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Subgroups' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Subgroups is done' }).check();
  await page.getByRole('textbox', { name: 'Hours' }).fill('1');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();
  await page.goto(`/stem/resources/${id}`);
  await expect(page.getByLabel('Status of Basics')).toHaveText(/Done/);
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('Groups');
  await expect(page.getByRole('listitem').filter({ hasText: 'Groups' }).last()).toContainText('Pending');

  // The computer gets the same topic in the meantime, so the one of the phone joins it.
  const twin = await (await request.post('/api/stem/topics', { data: { name: 'Groups', parents: [algebra._id] } })).json();
  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('No changes are pending.')).toBeVisible();
  const book = await (await request.get(`/api/stem/resources/${id}`)).json();
  expect(book).toMatchObject({ title: 'Abstract Algebra', topics: [twin._id], minutes: 60, logs: 1 });
  expect(book.sections.map(({ name, status }: { name: string; status: string }) => `${name}: ${status}`)).toEqual(['Basics: done', 'Subgroups: done']);
  const after = await (await request.get('/api/stem/topics')).json();
  expect(after.filter((topic: { name: string }) => topic.name === 'Groups')).toHaveLength(1);
});

test('edits and deletes records without the computer, and the last change wins', async ({ page, request, baseURL }) => {
  test.slow();
  const topics = await (await request.get('/api/stem/topics')).json();
  const add = async (title: string) =>
    (await (await request.post('/api/stem/resources', { data: { title, kind: 'textbook', level: 3, topics: [topics[0]._id] } })).json())._id;
  const [book, gone] = [await add('Calculus'), await add('Old notes')];
  await request.post(`/api/stem/resources/${book}/sections/bulk`, { data: { text: 'Limits\nSeries' } });
  for (const [resourceId, note] of [[book, 'First'], [book, 'Second'], [gone, 'Kept']])
    await request.post('/api/stem/logs', { data: { resourceId, minutes: 30, note } });
  const read = async (id: string) => (await request.get(`/api/stem/resources/${id}`)).json();
  const notes = async () =>
    (await (await request.get('/api/stem/logs')).json()).logs.map((log: { note: string; minutes: number }) => `${log.note}: ${log.minutes}`).sort();

  await asPhone(page, request, baseURL!);
  const loaded = page.waitForResponse((answer) => answer.url().includes('/immersionlist/stats'));
  await page.goto('/notifications');
  await loaded;
  await page.goto('/stem/logs');
  await expect(page.getByText('Second')).toBeVisible();
  await page.waitForTimeout(500);
  await disconnect(page);

  // A saved log can change twice, and another one goes.
  const card = (text: string) => page.getByRole('article').filter({ hasText: text });
  for (const [from, to] of [['First', 'Edited'], ['Edited', 'Edited twice']]) {
    await card(from).getByRole('button', { name: /^Options for the log/ }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.getByRole('textbox', { name: 'Note' }).fill(to);
    await page.getByRole('button', { name: 'Save log' }).click();
    await expect(card(to)).toContainText('Pending');
  }
  const remove = async () => {
    await card('Second').getByRole('button', { name: /^Options for the log/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await dialog(page, 'Delete this log?').getByRole('button', { name: 'Delete' }).click();
    await expect(card('Second')).toHaveCount(0);
  };
  await remove();
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).click();
  await expect(card('Second')).toHaveCount(1);
  await remove();

  // The phone changes the title and the level, and then the computer changes the title.
  await page.goto(`/stem/resources/${book}`);
  await page.getByRole('button', { name: 'Options for the resource' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const form = dialog(page, 'Edit resource');
  await form.getByRole('textbox', { name: 'Title' }).fill('Phone title');
  await form.getByRole('radio').nth(4).check();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Phone title Pending' })).toBeVisible();
  await choose(page, 'Status of Limits', 'Done');
  await expect(page.getByRole('heading', { name: 'Limits Pending' })).toBeVisible();
  await page.getByRole('button', { name: 'Options for Series' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await dialog(page, 'Delete “Series”?').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Series' })).toHaveCount(0);
  await page.waitForTimeout(2500);
  await request.patch(`/api/stem/resources/${book}`, { data: { title: 'Computer title' } });
  // The phone changes a resource that the computer deletes.
  await page.goto(`/stem/resources/${gone}`);
  await choose(page, 'Status', 'Paused');
  await expect(page.getByRole('heading', { name: 'Old notes Pending' })).toBeVisible();
  await request.delete(`/api/stem/resources/${gone}`);

  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('“Old notes” was deleted on your computer')).toBeVisible();
  await expect(page.getByText('No changes are pending.')).toBeVisible();
  const after = await read(book);
  expect(after).toMatchObject({ title: 'Computer title', level: 5 });
  expect(after.sections.map(({ name, status }: { name: string; status: string }) => `${name}: ${status}`)).toEqual(['Limits: done']);
  expect(await notes()).toEqual(['Edited twice: 30', 'Kept: 30']);
  expect((await request.get(`/api/stem/resources/${gone}`)).status()).toBe(404);
});

test('counts waiting logs in the totals as the computer does later', async ({ page, request, baseURL }) => {
  test.slow();
  const topics = await (await request.get('/api/stem/topics')).json();
  const algebra = topics.find((topic: { name: string }) => topic.name === 'Algebra')._id;
  const book = (
    await (await request.post('/api/stem/resources', { data: { title: 'Book', kind: 'textbook', level: 5, topics: [algebra] } })).json()
  )._id;
  const rows = (from: number, count: number) =>
    Array.from({ length: count }, (_, index) => ({ where: { number: from + index }, topics: [algebra], difficulty: 5, result: 'right' }));
  for (const [note, minutes, from] of [['Short', 30, 1], ['Long', 90, 3]] as const)
    await request.post('/api/stem/logs', { data: { resourceId: book, minutes, note, exercises: rows(from, 2) } });

  await asPhone(page, request, baseURL!);
  const loaded = page.waitForResponse((answer) => answer.url().includes('/immersionlist/stats'));
  await page.goto('/notifications');
  await loaded;
  await page.goto('/stem/logs');
  await expect(page.getByText('Long')).toBeVisible();
  await page.waitForTimeout(500);
  await disconnect(page);

  const card = page.getByRole('article').filter({ hasText: 'Short' });
  await card.getByRole('button', { name: /^Options for the log/ }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await dialog(page, 'Delete this log?').getByRole('button', { name: 'Delete' }).click();
  await expect(card).toHaveCount(0);
  await openForm(page, book);
  await page.getByRole('textbox', { name: 'Hours' }).fill('2');
  await page.getByRole('textbox', { name: 'Number of exercises of Algebra' }).fill('6');
  for (const number of [5, 6, 7, 8, 9, 10])
    await page.getByRole('group', { name: `Difficulty of exercise ${number}` }).getByRole('button', { name: 'Difficulty 5' }).click();
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('Saved on this phone.')).toBeVisible();

  // 90 minutes stay, and 120 come. Two exercises of 20 XP stay, and six come.
  const read = async () => {
    const texts: string[] = [];
    await page.goto(`/stem/topics/${algebra}`);
    await expect(page.locator('dl').first()).toContainText('3 h 30 min');
    await expect(page.locator('header.surface')).toContainText('Progress');
    texts.push(await page.locator('header.surface').innerText());
    await page.goto(`/stem/resources/${book}`);
    await expect(page.locator('dl').first()).toContainText('3 h 30 min');
    texts.push(await page.locator('dl').first().innerText());
    await page.goto('/stem/topics');
    await expect(page.getByRole('listitem').filter({ hasText: 'Math' }).first()).toContainText(/3 h 30 min.*160/s);
    texts.push(await page.getByRole('listitem').filter({ hasText: 'Math' }).first().innerText());
    return texts;
  };
  const onPhone = await read();
  expect(onPhone[2]).toContain('160');
  await page.unroute('**/api/**');
  await page.getByRole('button', { name: /pending/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('No changes are pending.')).toBeVisible();
  expect((await (await request.get('/api/levels')).json()).stem.xp).toBe(160);
  expect(await read()).toEqual(onPhone);
});
