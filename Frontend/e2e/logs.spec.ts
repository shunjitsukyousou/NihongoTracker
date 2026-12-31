import type { Page } from '@playwright/test';
import { addLog, expect, test } from './test';

/** Opens the edit form of the only log on the profile. The first page of a new browser can be the profile. */
async function openEdit(page: Page, name = 'Podcast') {
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: `Log entry: ${name}` });
  await log.getByRole('button', { name: 'Log options' }).click();
  await log.getByRole('button', { name: 'Edit', exact: true }).click();
  return page.getByRole('dialog').filter({ hasText: 'Update Log' });
}

test('creates a log', async ({ page }) => {
  await page.goto('/log');
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await page.getByPlaceholder('Search for media...').fill('Podcast');
  await page.getByPlaceholder('Hours').fill('1');
  await page.getByPlaceholder('Minutes').fill('30');
  const saved = page.waitForResponse((answer) => answer.request().method() === 'POST' && new URL(answer.url()).pathname === '/api/logs');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  expect((await saved).ok()).toBe(true);

  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Podcast' });
  await expect(log).toContainText('1h 30m');
  await expect(log).toContainText('XP');
});

test('gives a log the title that was chosen last', async ({ page }) => {
  // The tests have no internet, so the answers of the source come from here.
  const names: Record<string, string> = { '1': '猫の話', '2': '犬の話' };
  const titles = Object.entries(names).map(([contentId, contentTitleNative]) => ({
    contentId, type: 'manga', title: { contentTitleNative },
  }));
  await page.route('**/api/media/search?*', (route) => {
    const search = new URL(route.request().url()).searchParams.get('search') ?? '';
    return route.fulfill({ json: titles.filter(({ title }) => title.contentTitleNative.includes(search)) });
  });
  const save = async (press: () => Promise<void>) => {
    const saved = page.waitForResponse((answer) => answer.request().method() === 'POST' && new URL(answer.url()).pathname === '/api/logs');
    await press();
    const answer = await saved;
    expect(answer.ok(), await answer.text()).toBe(true);
    return answer.request().postDataJSON();
  };

  const name = page.getByPlaceholder('Search for media...');
  const pick = async (text: string, title: string) => {
    await name.fill(text);
    await page.getByRole('listitem').filter({ hasText: title }).click();
    await expect(name).toHaveValue(title);
  };
  const open = async () => {
    await page.goto('/log');
    await page.getByRole('button', { name: 'Manga', exact: true }).click();
    await page.getByPlaceholder('Number of pages').fill('20');
  };
  const create = () => save(() => page.locator('form').getByRole('button', { name: 'Create Log' }).click());

  await open();
  await pick('猫', '猫の話');
  await pick('犬', '犬の話');
  const second = await create();
  expect([second.mediaId, second.pages]).toEqual(['2', 20]);

  // A name without a choice makes a log with only this name.
  await open();
  await pick('猫', '猫の話');
  await name.fill('鳥の話');
  const typed = await create();
  expect([typed.mediaId || null, typed.mediaTitle]).toEqual([null, '鳥の話']);

  // The form that opens with a title has the same rule.
  const search = page.getByPlaceholder('Search media...');
  await page.route('**/api/media/multi-search?*', (route) => route.fulfill({ json: titles.slice(0, 1) }));
  await page.goto('/check-up');
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  await search.fill('猫の話');
  await page.getByRole('button', { name: 'Log 猫の話' }).click();
  await expect(name).toHaveValue('猫の話');
  await page.getByPlaceholder('Number of pages').fill('30');
  await pick('犬', '犬の話');
  const changed = await save(() => page.locator('form').getByRole('button', { name: 'Create Log' }).click());
  expect([changed.mediaId, changed.pages]).toEqual(['2', 30]);
  await expect(page).toHaveURL(/\/check-up$/);
});

test('edits a log', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  let form = await openEdit(page);
  await expect(form.getByPlaceholder('Minutes')).toHaveValue('30');
  await form.getByPlaceholder('Minutes').fill('45');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('article', { name: 'Log entry: Podcast' })).toContainText('45m');

  // The server has the new time, not only the page.
  form = await openEdit(page);
  await expect(form.getByPlaceholder('Minutes')).toHaveValue('45');
});

test('keeps the times of a log until it moves to another day', async ({ page, request }) => {
  const [startedAt, endedAt] = ['2026-03-01T12:00:00.000Z', '2026-03-01T12:40:00.000Z'];
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date: endedAt, startedAt, endedAt });
  const saved = async () => (await (await request.get('/api/users/learner/logs')).json())[0];

  let form = await openEdit(page);
  await form.getByPlaceholder('Minutes').fill('35');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  expect(await saved()).toMatchObject({ time: 35, startedAt, endedAt });

  form = await openEdit(page);
  await form.locator('input[type="time"]').fill('08:15');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  const moved = await saved();
  expect([moved.startedAt, moved.endedAt, moved.dayOnly]).toEqual([undefined, undefined, undefined]);
});

for (const type of ['book', 'vn']) {
  test(`shows the characters, the speed, and the time of a ${type} log`, async ({ page, request }) => {
    await addLog(request, { type, description: '猫の話', chars: 6000, time: 30, ...(type === 'book' && { pages: 12 }) });
    await page.goto('/user/learner');
    await expect(page.locator('[data-tip="6,000 characters • 30 min • 12000 chars/hour"]').first()).toBeVisible();
    await expect(page.locator('[data-tip="Reading speed: 12000 characters per hour"]').first()).toBeVisible();
    await expect(page.locator('[data-tip="30 minutes spent reading"]').first()).toBeVisible();
    await expect(page.locator('[data-tip="12 pages • 6,000 characters"]')).toHaveCount(type === 'book' ? 1 : 0);
  });
}

test('keeps the description of a log empty in the edit form', async ({ page, request }) => {
  const media = { type: 'anime', episodes: 2, mediaData: { contentTitleNative: '猫の話', contentTitleRomaji: 'Neko', episodes: 12 } };
  await addLog(request, { ...media, mediaId: '7' });
  let form = await openEdit(page, '猫の話');
  const text = () => form.getByPlaceholder('Enter description');
  /** Saves the form, and gives the description that the server then has. */
  const save = async () => {
    const saved = page.waitForResponse((answer) => answer.request().method() === 'PATCH');
    await form.getByRole('button', { name: 'Update Log' }).click();
    const answer = await saved;
    expect(answer.ok(), await answer.text()).toBe(true);
    await expect(form).toBeHidden();
    return (await answer.json()).description;
  };

  await expect(text()).toHaveValue('');
  expect(await save()).toBe('');

  form = await openEdit(page, '猫の話');
  await expect(text()).toHaveValue('');
  await text().fill('With a friend');
  expect(await save()).toBe('With a friend');
  await expect(page.getByRole('paragraph').filter({ hasText: 'With a friend' })).toBeVisible();

  form = await openEdit(page, '猫の話');
  await expect(text()).toHaveValue('With a friend');
  await text().fill('');
  expect(await save()).toBe('');
  await expect(page.getByRole('article', { name: 'Log entry: 猫の話' })).not.toContainText('With a friend');
});

test('shows no description that only repeats the title', async ({ page, request }) => {
  // An older version saved the title as the description after an edit.
  await addLog(request, {
    type: 'anime', episodes: 2, description: '猫の話', mediaId: '7', mediaData: { contentTitleNative: '猫の話', episodes: 12 },
  });
  let form = await openEdit(page, '猫の話');
  await expect(form.getByPlaceholder('Enter description')).toHaveValue('');
  await page.keyboard.press('Escape');

  // A log without a title keeps its name.
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', mediaTitle: 'Podcast' });
  form = await openEdit(page);
  await expect(form.getByPlaceholder('Title of the work')).toHaveValue('Podcast');
  await expect(form.getByPlaceholder('Enter description')).toHaveValue('');
  await form.getByPlaceholder('Title of the work').fill('Radio');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  form = await openEdit(page, 'Radio');
  await expect(form.getByPlaceholder('Enter description')).toHaveValue('');
});
