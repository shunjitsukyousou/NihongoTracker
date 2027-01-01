import { addLog, choose, expect, test } from './test';

test('logs a typed time of a deck with the options of the other logs', async ({ page, request }) => {
  const answer = await request.post('/api/anki/decks', { data: { name: 'Mining', language: 'ja' } });
  expect(answer.ok()).toBe(true);
  await page.goto('/anki');
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page).toHaveURL(/\/log$/);
  await expect(page.getByPlaceholder('Search for media...')).toHaveValue('Mining');
  await page.getByPlaceholder('Hours').fill('1');
  await page.getByPlaceholder('Minutes').fill('5');
  await page.getByRole('checkbox', { name: 'Advanced Options' }).check();
  await page.getByRole('textbox', { name: 'Date' }).fill('2026-03-01');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  await expect(page).toHaveURL(/\/anki$/);

  const [saved] = await (await request.get('/api/users/learner/logs')).json();
  expect(saved).toMatchObject({ type: 'anki', time: 65, xp: 146, mediaTitle: 'Mining', dayOnly: true });
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Mining' });
  await expect(log).toContainText('1 h 5 min');
  await expect(log).toContainText('146 XP');
});

test('logs the review time of a deck with one press', async ({ page, request }) => {
  // The tests have no Anki, so the page gets its reviews from here. The log is real.
  const deck = { _id: 'deck', name: 'Mining', language: 'zh', createdAt: '2026-12-01T00:00:00.000Z', found: true };
  const autoLog = { isOn: true, at: '2026-12-31T02:55:00.000Z', problem: null };
  let loggedUntil = 100;
  let pending = { reviews: 40, time: 900_000, until: 300 };
  await page.route('**/api/anki', (route) =>
    route.fulfill({
      json: { connected: true, error: null, ankiDecks: ['Mining'], decks: [{ ...deck, loggedUntil, pending }], autoLog },
    }));
  await page.route('**/api/anki/decks/deck', (route) => {
    ({ loggedUntil } = route.request().postDataJSON());
    pending = { reviews: 0, time: 0, until: loggedUntil };
    return route.fulfill({ json: { ...deck, loggedUntil } });
  });
  await page.goto('/anki');
  await expect(page.getByText('40 reviews, 15 min to log')).toBeVisible();
  // Reviews after the page loaded count too.
  pending = { reviews: 50, time: 1_200_000, until: 400 };
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.getByText('Mining: 20 min logged')).toBeVisible();
  await expect(page.getByText('No new reviews')).toBeVisible();
  await expect(page).toHaveURL(/\/anki$/);
  expect(loggedUntil).toBe(400);

  const logs = await (await request.get('/api/users/learner/logs')).json();
  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({ type: 'anki', time: 20, mediaTitle: 'Mining', language: 'zh', clientOperationId: 'anki:deck:100' });
});

test('edits an old Anki log, which has the type Other', async ({ page, request }) => {
  await addLog(request, { type: 'other', time: 60, description: 'Anki: Mining' });
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Anki: Mining' });
  await expect(log).toContainText('1 h');
  const form = page.getByRole('dialog').filter({ hasText: 'Update Log' });
  const openEdit = async () => {
    await log.getByRole('button', { name: 'Log options' }).click();
    await log.getByRole('button', { name: 'Edit', exact: true }).click();
  };

  await openEdit();
  await form.getByPlaceholder('Minutes').fill('30');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  await expect(log).toContainText('1 h 30 min');

  await openEdit();
  await choose(page, 'Other', 'Anki');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  await expect(log).toContainText('202 XP');
});

test('estimates the known words of a title', async ({ page, request }) => {
  for (const [mediaId, name] of [['v1', '易しい話'], ['v2', '難しい話']]) {
    const mediaData = { contentTitleNative: name };
    await addLog(request, { type: 'vn', mediaId, mediaData, chars: 3000, time: 30 });
  }
  await request.post('/api/anki/decks', { data: { name: 'Mining', language: 'ja' } });
  // The tests have no Anki and no Jiten.
  await page.route('**/api/anki/decks/*/fields', (route) =>
    route.fulfill({
      json: { fields: [{ name: 'Sentence', example: '猫がいる' }, { name: 'Word', example: '猫' }], suggested: 'Word' },
    }));
  await page.route('**/api/anki/decks/*/words', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ field: 'Word' });
    await route.fulfill({ json: { isOn: true, words: 1234, readAt: null, titles: 0, waiting: 2 } });
  });
  await page.route('**/api/users/learner/immersionlist*', async (route) => {
    const response = await route.fetch();
    const list = await response.json();
    for (const title of list.vn) title.knownWords = title.contentId === 'v1' ? 91 : 62;
    await route.fulfill({ response, json: list });
  });

  await page.goto('/anki');
  await page.getByRole('button', { name: 'Known words' }).click();
  const words = page.getByRole('dialog').filter({ hasText: 'Field with the word' });
  await expect(words.getByRole('radio', { name: 'Word' })).toBeChecked();
  await words.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('1,234 known words')).toBeVisible();

  await page.goto('/user/learner/list');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  const table = page.getByRole('table', { name: 'All titles' });
  await table.getByRole('button', { name: 'Known words' }).click();
  await expect(table.locator('tbody').getByRole('link')).toHaveText(['易しい話', '難しい話']);
  await expect(table.getByRole('row', { name: /易しい話/ })).toContainText('91%');

  await page.getByRole('button', { name: 'Pick for me' }).click();
  const pick = page.getByRole('dialog').filter({ hasText: 'What should I start next?' });
  await pick.getByRole('button', { name: 'Whole backlog' }).click();
  await pick.getByRole('button', { name: '80%' }).click();
  await expect(pick.getByRole('link')).toContainText('You know about 91% of its words');
});

test('turns off the automatic log, and the start of Anki', async ({ page, request }) => {
  await request.post('/api/anki/decks', { data: { name: 'Mining', language: 'ja' } });
  await page.goto('/anki');
  const card = page.getByRole('region', { name: 'Automatic log' });
  const open = card.getByRole('checkbox', { name: /Open Anki/ });
  await expect(open).toBeChecked();
  await card.getByLabel('Path of Anki').fill('/no/such/anki');
  await card.getByRole('button', { name: 'Save path' }).click();
  await expect(card.getByText('/no/such/anki does not exist')).toBeVisible();
  await open.click();
  await expect(open).not.toBeChecked();
  await expect(card.getByLabel('Path of Anki')).toHaveCount(0);

  const automatic = card.getByRole('checkbox', { name: /log the reviews at 11:55/ });
  await expect(automatic).toBeChecked();
  await automatic.click();
  await expect(automatic).not.toBeChecked();
  await expect(open).toHaveCount(0);
  await page.reload();
  await expect(automatic).not.toBeChecked();
});
