import { addLog, expect, test } from './test';

test('says when the sources of a search do not answer', async ({ page }) => {
  await page.goto('/');
  const search = page.getByPlaceholder('Search media...');
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  // The server of the tests has no internet.
  await search.fill('zelda');
  await expect(page.getByRole('alert')).toContainText('did not answer');
  await expect(page.getByText('No results found')).toHaveCount(0);

  await page.route('**/api/media/multi-search?*', (route) =>
    route.fulfill({
      headers: { 'x-failed-sources': 'IGDB' },
      json: [{ contentId: 'v1', type: 'vn', title: { contentTitleNative: 'ゼルダ' } }],
    }));
  await search.fill('zelda 2');
  await expect(page.getByText('ゼルダ')).toBeVisible();
  await expect(page.getByText('IGDB did not answer, so titles can be missing.')).toBeVisible();
});

test('starts with the last type of the search', async ({ page }) => {
  await page.goto('/');
  const search = page.getByPlaceholder('Search media...');
  const type = page.getByRole('button', { name: 'Filter by media type' });
  const open = () => expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();

  await open();
  await expect(type).toHaveText('All types');
  await type.click();
  await page.getByRole('menuitem', { name: 'Manga' }).click();
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  await open();
  await expect(type).toHaveText('Manga');

  await page.reload();
  await open();
  await expect(type).toHaveText('Manga');
});

test('shows the status of each title, and the type only with all types', async ({ page, request }) => {
  await addLog(request, { type: 'book', time: 60, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
  await request.post('/api/own-titles', { data: { type: 'vn', name: '猫の詩' } });
  await request.post('/api/users/media/status', { data: { type: 'book', mediaId: 'test-1', status: 'paused' } });
  await page.goto('/check-up');
  const search = page.getByPlaceholder('Search media...');
  const type = page.getByRole('button', { name: 'Filter by media type' });
  const book = page.getByRole('button', { name: /^猫の本.*Paused$/ });
  const vn = page.getByRole('button', { name: /^猫の詩.*No status$/ });
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  await search.fill('猫の');
  await expect(book).toContainText('Book');
  await expect(vn).toContainText('Visual Novel');

  await type.click();
  await page.getByRole('menuitem', { name: 'Visual Novel' }).click();
  await expect(vn).toBeVisible();
  await expect(vn).not.toContainText('Visual Novel');
  await expect(book).toHaveCount(0);

  // Backspace in the empty field goes back to all types.
  await expect(search).toBeFocused();
  await search.fill('');
  await search.press('Backspace');
  await expect(type).toHaveText('All types');
  await search.fill('猫の');
  await expect(book).toBeVisible();
});

test('logs a title from the search, and goes back to the page', async ({ page, request }) => {
  const short = { contentTitleNative: '猫の話', episodeDuration: 12 };
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '7', mediaData: short });
  await addLog(request, { type: 'book', time: 60, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
  const count = async () => (await (await request.get('/api/users/learner/logs')).json()).length;
  await page.goto('/check-up');
  const search = page.getByPlaceholder('Search media...');
  const name = page.getByPlaceholder('Search for media...');
  const find = async (text: string, title = text) => {
    await expect(async () => {
      if (!(await search.isVisible())) await page.keyboard.press('Control+k');
      await expect(search).toBeVisible({ timeout: 1000 });
    }).toPass();
    await search.fill(text);
    await expect(page.getByRole('button', { name: `Log ${title}` })).toBeVisible();
  };

  // The button works with a click, and with Enter when it has the focus.
  await find('猫の本');
  await page.getByRole('button', { name: 'Log 猫の本' }).click();
  await expect(name).toHaveValue('猫の本');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/check-up$/);
  await find('猫の', '猫の本');
  await page.getByRole('button', { name: 'Log 猫の本' }).press('Enter');
  await expect(name).toHaveValue('猫の本');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/check-up$/);

  // Enter in the search still opens the page.
  await find('猫の本');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/book\/test-1$/);
  await page.goto('/check-up');

  // The key logs the selected title. The form uses its length of an episode.
  await find('猫の話');
  await search.press('Shift+Enter');
  await expect(search).toHaveCount(0);
  const episodes = page.getByPlaceholder('Number of episodes');
  await expect(episodes).toBeFocused();
  await page.keyboard.type('2');
  await expect(page.getByText('Auto-calculated time: 0h 24m')).toBeVisible();

  // A second search keeps the draft.
  await find('猫の', '猫の話');
  await page.keyboard.press('Escape');
  await expect(episodes).toHaveValue('2');

  // Another title asks before it replaces the draft.
  await find('猫の本');
  await page.getByRole('button', { name: 'Log 猫の本' }).click();
  const question = page.getByRole('dialog').filter({ hasText: 'Unsaved changes' });
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(episodes).toHaveValue('2');
  await episodes.press('Enter');
  await expect.poll(count).toBe(3);
  const [log] = await (await request.get('/api/users/learner/logs')).json();
  expect(log).toMatchObject({ type: 'anime', mediaId: '7', episodes: 2, time: 24 });
  await expect(page).toHaveURL(/\/check-up$/);
});

test('finds a title in all forms of its characters', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '7', mediaData: { contentTitleNative: '天官賜福' } });
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '8', mediaData: { contentTitleNative: 'ひぐらし' } });
  const [chinese, japanese] = ['天官賜福', 'ひぐらし'].map((name) => page.getByRole('heading', { name }));

  await page.goto('/user/learner/list');
  await expect(chinese).toBeVisible();
  await expect(japanese).toBeVisible();
  const filter = page.getByPlaceholder('Search by title, romaji, or english...');
  await filter.fill('赐福');
  await expect(japanese).toHaveCount(0);
  await expect(chinese).toBeVisible();
  await filter.fill('ヒグラシ');
  await expect(chinese).toHaveCount(0);
  await expect(japanese).toBeVisible();
});

test('finds a title by its nickname', async ({ page, request }) => {
  await addLog(request, { type: 'book', pages: 10, mediaId: 'b1', mediaData: { contentTitleNative: '吾輩は猫である' } });
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '8', mediaData: { contentTitleNative: 'ひぐらし' } });
  await page.goto('/book/b1');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Nicknames' }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Nicknames' }) });
  const field = form.getByRole('textbox', { name: 'New nickname' });
  const names = form.getByRole('list', { name: 'Nicknames' }).getByRole('listitem');
  for (const name of ['wagacat', 'soseki']) {
    await field.fill(name);
    await field.press('Enter');
    await expect(names.filter({ hasText: name })).toBeVisible();
    await expect(field).toHaveValue('');
  }
  await field.fill('Wagacat');
  await field.press('Enter');
  await expect(form.getByRole('alert')).toHaveText('This title has this nickname already.');
  await expect(names).toHaveCount(2);
  await form.getByRole('button', { name: 'Remove soseki' }).click();
  await expect(names).toHaveText(['wagacat']);

  // The page and the lists keep the real name.
  await page.goto('/user/learner/list');
  await page.getByPlaceholder('Search by title, romaji, or english...').fill('wagacat');
  await expect(page.getByRole('heading', { name: 'ひぐらし' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '吾輩は猫である' })).toBeVisible();
  const search = page.getByPlaceholder('Search media...');
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  await search.fill('wagacat');
  await expect(page.getByRole('button', { name: 'Log 吾輩は猫である' })).toBeVisible();
});
