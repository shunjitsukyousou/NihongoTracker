import { addLog, expect, test } from './test';

const savedLogs = async (request: Parameters<typeof addLog>[0]) =>
  (await (await request.get('/api/users/learner/logs?limit=0')).json()) as Record<string, unknown>[];

test('asks before it saves an odd log', async ({ page, request }) => {
  await page.goto('/log');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.getByPlaceholder('https://... or a title').fill('Long evening');
  await page.getByPlaceholder('Hours').fill('1');
  await page.getByPlaceholder('Number of characters').fill('90000');
  const create = page.locator('form').getByRole('button', { name: 'Create Log' });
  await create.click();
  const question = page.getByRole('dialog').filter({ hasText: '90,000 characters per hour' });
  await question.getByRole('button', { name: 'Go back' }).click();
  await expect(question).toBeHidden();
  expect(await savedLogs(request)).toHaveLength(0);
  await expect(page.getByPlaceholder('Hours')).toHaveValue('1');

  await create.click();
  await question.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await savedLogs(request)).map((log) => log.checked)).toEqual([['odd']]);

  // The owner already decided, so the list does not have it.
  await page.goto('/log-check');
  await expect(page.getByText('No odd logs.')).toBeVisible();
});

test('lists the old odd logs, to correct them or to keep them', async ({ page, request }) => {
  await addLog(request, { type: 'vn', time: 60, chars: 90_000, description: 'Fast evening' });
  await addLog(request, { type: 'book', time: 600, chars: 900, description: 'Slow book' });
  await addLog(request, { type: 'vn', time: 60, chars: 9_000, description: 'Normal evening' });
  await page.goto('/log-check');
  await expect(page.getByRole('button', { name: 'Odd logs (2)' })).toBeVisible();
  const fast = page.getByRole('article', { name: 'Log entry: Fast evening' });
  await expect(fast).toContainText('90,000 characters per hour');
  await fast.getByRole('button', { name: 'It is right' }).click();
  await expect(fast).toHaveCount(0);

  const slow = page.getByRole('article', { name: 'Log entry: Slow book' });
  await expect(slow).toContainText('90 characters per hour');
  await slow.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Update Log' });
  await form.getByPlaceholder('Number of characters').fill('90000');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(page.getByText('No odd logs.')).toBeVisible();
});

test('fills the gaps with the keyboard', async ({ page, request }) => {
  const day = (date: string) => ({ date: `2026-01-${date}T12:00:00Z` });
  await addLog(request, { type: 'vn', chars: 9_000, description: 'First novel', ...day('09') });
  await addLog(request, { type: 'book', time: 60, description: 'A book', ...day('08') });
  await addLog(request, { type: 'vn', time: 60, description: 'Lost count', ...day('07') });
  await addLog(request, { type: 'vn', time: 60, description: 'Later', ...day('06') });
  await page.goto('/log-check');
  await page.getByRole('button', { name: 'Gaps (4)' }).click();

  await expect(page.getByRole('heading', { name: 'First novel' })).toBeVisible();
  await expect(page.getByText('9,000 characters')).toBeVisible();
  await expect(page.getByLabel('Hours')).toBeFocused();
  await expect(page.getByLabel('Characters')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Enter an amount.' })).toBeVisible();
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'A book' })).toBeVisible();
  await expect(page.getByLabel('Characters')).toBeFocused();
  await expect(page.getByLabel('Characters')).toHaveValue('');
  await expect(page.getByRole('status').filter({ hasText: 'XP' })).toContainText(/^\+[\d,]+ XP \(.+\), level/);
  await page.getByLabel('Pages').fill('30');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Lost count' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark as complete' }).click();
  await expect(page.getByRole('heading', { name: 'Later' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByText('That was the last log with a gap.')).toBeVisible();

  const logs = await savedLogs(request);
  const saved = (name: string) => logs.find((log) => log.description === name);
  expect(saved('First novel')).toMatchObject({ time: 180, chars: 9_000 });
  expect(saved('A book')).toMatchObject({ time: 60, pages: 30 });
  expect(saved('A book')).not.toHaveProperty('chars');
  expect(saved('Lost count')).toMatchObject({ checked: ['gaps'] });
  expect(saved('Later')).not.toHaveProperty('checked');

  // Only the log that was skipped comes back.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Gaps (1)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Later' })).toBeVisible();
});

test('gives a title to the logs with the same name', async ({ page, request }) => {
  const named = (time: number, date: string) => ({ type: 'vn', time, mediaTitle: '物語', description: '物語', date: `2026-01-${date}T12:00:00Z` });
  await addLog(request, named(10, '05'));
  await addLog(request, named(20, '06'));
  await addLog(request, named(30, '07'));
  await addLog(request, { type: 'vn', time: 60, mediaId: 'v1', mediaData: { contentTitleNative: '猫の物語' } });
  await page.goto('/log-check?tab=titles');
  await expect(page.getByRole('button', { name: 'No title (1)' })).toBeVisible();
  const group = page.getByRole('article', { name: '物語, Visual Novel' });
  await group.getByRole('button', { name: 'Choose logs' }).click();
  await group.getByRole('checkbox', { name: /10 min/ }).uncheck();
  await group.getByRole('button', { name: 'Find the title of 2' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Find the title' });
  await expect(dialog.getByRole('textbox', { name: 'Search' })).toHaveValue('物語');
  await dialog.getByRole('button', { name: '猫の物語' }).click();
  await expect(dialog.getByRole('list', { name: 'Old title' })).toContainText('2 logs');
  await dialog.getByRole('button', { name: 'Move 2 logs' }).click();

  // The log that the owner took out stays, and one press links it too.
  await expect(group).toContainText('10 min');
  await group.getByRole('button', { name: 'Find the title', exact: true }).click();
  await dialog.getByRole('button', { name: '猫の物語' }).click();
  await dialog.getByRole('button', { name: 'Move 1 log' }).click();
  await expect(page.getByText('No logs without a title.')).toBeVisible();
  expect((await savedLogs(request)).map((log) => log.mediaId)).toEqual(['v1', 'v1', 'v1', 'v1']);
});

test('shows the way to the title after a log with only a name', async ({ page }) => {
  await page.goto('/log');
  await page.getByRole('button', { name: 'Visual Novel', exact: true }).click();
  await page.getByPlaceholder('Search for media...').fill('Unknown novel');
  await page.getByPlaceholder('Hours').fill('1');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  await page.getByRole('link', { name: 'Find the title' }).click();
  await expect(page).toHaveURL(/\/log-check\?tab=titles$/);
  await expect(page.getByRole('article', { name: 'Unknown novel, Visual Novel' })).toBeVisible();
});
