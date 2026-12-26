import { expect, test } from './test';

const session = (id: string, name: string, seconds: number) => ({
  _id: id,
  program: `custom:${id}`,
  mediaId: id,
  type: 'custom',
  logType: 'vn',
  media: { contentId: id, type: 'custom', title: { contentTitleNative: name }, isAdult: false },
  startedAt: '2026-12-20T10:00:00.000Z',
  lastSeenAt: '2026-12-20T12:00:00.000Z',
  seconds,
  open: false,
});

test('logs the play time and the Anki time with one press', async ({ page, request }) => {
  // The tests have no programs and no Anki, so the page gets both from here. The logs are real.
  let sessions = [session('one', 'Game one', 3600), session('two', 'Game two', 1800)];
  const deck = { _id: 'deck', name: 'Mining', language: 'ja', loggedUntil: 100, createdAt: '2026-12-01T00:00:00.000Z', found: true };
  let pending = { reviews: 40, time: 900_000, until: 300 };
  await page.route('**/api/programs/status', (route) => route.fulfill({ json: { tracking: true, canPick: false } }));
  await page.route('**/api/programs/detected', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/play-sessions', (route) => route.fulfill({ json: sessions }));
  let isBroken = true;
  await page.route('**/api/play-sessions/*', (route) => {
    const id = route.request().url().split('/').pop();
    if (id === 'two' && isBroken) return route.fulfill({ status: 500, json: { message: 'The disk is full' } });
    sessions = sessions.filter((item) => item._id !== id);
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/anki', (route) =>
    route.fulfill({ json: { connected: true, error: null, ankiDecks: ['Mining'], decks: [{ ...deck, pending }] } }));
  await page.route('**/api/anki/decks/deck', (route) => {
    expect(route.request().postDataJSON()).toEqual({ loggedUntil: 300 });
    pending = { reviews: 0, time: 0, until: 300 };
    return route.fulfill({ json: { ...deck, loggedUntil: 300 } });
  });

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Anki time of Mining' })).toContainText('15 min in Anki, not logged');
  const bar = page.getByRole('region', { name: 'Time to log' });
  await expect(bar).toContainText('3 not logged, 1 h 45 min');
  await bar.getByRole('button', { name: 'Log all' }).click();

  // The log of the second game is saved, but its time is still in the list.
  await expect(page.getByText('2 of 3 logged. Still in the list: Game two. The disk is full')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tracked time of Game one' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Anki time of Mining' })).toHaveCount(0);

  // Another press for the same time makes no second log.
  isBroken = false;
  sessions = [...sessions, session('three', 'Game three', 600)];
  await page.reload();
  await expect(bar).toContainText('2 not logged, 40 min');
  await bar.getByRole('button', { name: 'Log all' }).click();
  await expect(page.getByText('2 logs saved, 40 min')).toBeVisible();
  await expect(bar).toHaveCount(0);

  const logs: { type: string; description: string; time: number; startedAt?: string }[] = await (await request.get('/api/users/learner/logs')).json();
  expect(logs.map(({ description, time }) => `${description} ${time}`).sort()).toEqual([
    'Game one 60',
    'Game three 10',
    'Game two 30',
    'Mining 15',
  ]);
  expect(logs.find(({ description }) => description === 'Mining')?.type).toBe('anki');
  expect(logs.find(({ description }) => description === 'Game one')?.startedAt).toBe('2026-12-20T10:00:00.000Z');
});

test('shows no Anki time while Anki is closed', async ({ page }) => {
  await page.route('**/api/anki', (route) => route.fulfill({ status: 502, json: { message: 'Anki did not answer' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Continue' })).toBeVisible();
  await expect(page.getByText('Anki did not answer')).toHaveCount(0);
});
