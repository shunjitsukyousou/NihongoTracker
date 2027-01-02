import { addLog, expect, test } from './test';

const ITEM = {
  contentId: 'v1', type: 'vn', title: { contentTitleNative: '長い話' }, contentImage: null, coverImage: null, isAdult: false,
  isAdultImage: false, jitenDifficulty: null, genres: [], year: 2010, readers: 0, rating: null,
};

test('sets a status from the right-click menu of a card', async ({ page, request }) => {
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData: { contentTitleNative: '長い話' }, chars: 3000, time: 20 });
  // The tests have no internet, so the sources know no titles.
  await page.route('**/api/media/browse/vns?*', (route) =>
    route.fulfill({ json: { items: [ITEM], page: 1, hasMore: false } }));
  await page.goto('/browse?types=vn&sort=popular');
  const card = page.getByRole('link', { name: '長い話' });
  const menu = page.getByRole('menu', { name: 'Actions for 長い話' });
  const status = (name: string) => menu.getByRole('menuitemradio', { name });

  await card.click({ button: 'right' });
  await expect(status('In progress')).toBeChecked();
  await expect(menu.getByRole('menuitem')).toContainText(['Add to list', 'Plan a finish date']);
  await expect(menu.getByRole('menuitem').last()).toHaveText('Remove from list');
  await status('Planning').hover();
  await expect(menu.getByRole('group', { name: 'Set status' })).toContainText('Planning');
  await status('Planning').click();
  await expect(menu).toBeHidden();
  await expect(page.getByText('Marked as planning.')).toBeVisible();
  await expect(card.getByRole('img', { name: 'Planning' })).toBeVisible();
  await expect(page).toHaveURL(/\/browse/);

  // The keyboard reaches each status and each action.
  await card.click({ button: 'right' });
  await expect(status('Planning')).toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(status('Planning')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(status('In progress')).toBeFocused();
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitem', { name: 'Remove from list' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(card).toBeFocused();

  await card.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Nicknames' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Nicknames' })).toBeVisible();
  await page.keyboard.press('Escape');

  await card.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Remove from list' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText('Removed from your list. Your logs were kept.')).toBeVisible();
  await expect(card.getByRole('img', { name: 'Planning' })).toHaveCount(0);

  await card.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Remove from list' })).toHaveCount(0);
  await page.getByRole('heading', { level: 1 }).dispatchEvent('pointerdown');
  await expect(menu).toBeHidden();
});

test('opens the right-click menu in the list and keeps it in the window', async ({ page, request }) => {
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData: { contentTitleNative: '長い話' }, chars: 3000, time: 20 });
  await page.setViewportSize({ width: 700, height: 500 });
  await page.goto('/user/learner/list');
  await page.getByRole('img', { name: '長い話' }).or(page.getByText('長い話')).first().click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Actions for 長い話' });
  await expect(menu.getByRole('menuitemradio', { name: 'In progress' })).toBeChecked();
  const box = (await menu.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(500);
  await menu.getByRole('menuitemradio', { name: 'Paused' }).click();
  await expect(page.getByText('Marked as paused.')).toBeVisible();
  await expect(page).toHaveURL(/\/list/);
});

test('shows no error for a source that fails until an action needs it', async ({ page }) => {
  await page.route('**/api/media/browse/vns?*', (route) =>
    route.fulfill({ json: { items: [ITEM], page: 1, hasMore: false } }));
  await page.goto('/browse?types=vn&sort=popular');
  const failed = page.waitForResponse((answer) => answer.url().includes('/api/media/vn/v1') && !answer.ok());
  await page.getByRole('link', { name: '長い話' }).click({ button: 'right' });
  await failed;
  const menu = page.getByRole('menu', { name: 'Actions for 長い話' });
  await expect(menu).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Nicknames' }).click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
});

test('sets a status with one press on the page of a title', async ({ page, request }) => {
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData: { contentTitleNative: '長い話' }, chars: 3000, time: 20 });
  await page.goto('/vn/v1');
  const statuses = page.getByRole('group', { name: 'Status', exact: true });
  const status = (name: string, pressed: boolean) => statuses.getByRole('button', { name, pressed });
  await expect(status('In progress', true)).toBeVisible();
  await status('Paused', false).click();
  await expect(status('Paused', true)).toBeVisible();
  await expect(status('In progress', false)).toBeVisible();
  await page.reload();
  await expect(status('Paused', true)).toBeVisible();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Remove from list' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(status('Paused', false)).toBeVisible();
});

test('opens the right-click menu above the search', async ({ page, request }) => {
  for (const [mediaId, name] of [['v1', '長い話'], ['v2', '長い夜']])
    await addLog(request, { type: 'vn', mediaId, mediaData: { contentTitleNative: name }, chars: 3000, time: 20 });
  await page.goto('/check-up');
  const search = page.getByPlaceholder('Search media...');
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  await search.fill('長い');
  const row = (status: string) => page.getByRole('button', { name: new RegExp(`^長い話.*${status}$`) });
  const menu = page.getByRole('menu', { name: 'Actions for 長い話' });
  const action = (name: string) => menu.getByRole('menuitem', { name });

  await row('In progress').click({ button: 'right' });
  await menu.getByRole('menuitemradio', { name: 'Paused' }).click();
  await expect(menu).toBeHidden();
  await expect(row('Paused')).toBeVisible();
  await expect(search).toBeFocused();

  // The keys belong to the menu, and Escape closes only the menu.
  await row('Paused').click({ button: 'right' });
  await page.keyboard.press('End');
  await expect(action('Remove from list')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(search).toBeFocused();

  // Enter in a dialog of the menu does not open the title.
  await row('Paused').click({ button: 'right' });
  await action('Nicknames').click();
  const nickname = page.getByRole('textbox', { name: 'New nickname' });
  await nickname.fill('nagai');
  await nickname.press('Enter');
  await expect(nickname).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(nickname).toBeHidden();
  await expect(search).toBeVisible();

  await row('Paused').click({ button: 'right' });
  await action('Remove from list').click();
  const question = page.getByRole('heading', { name: 'Remove from your list?' });
  await expect(question).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(question).toBeHidden();
  await expect(search).toBeFocused();
  await expect(page).toHaveURL(/\/check-up$/);
  await row('Paused').click({ button: 'right' });
  await action('Remove from list').click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(row('No status')).toBeVisible();

  // An action with a page of its own closes the search.
  await row('No status').click({ button: 'right' });
  await action('Compare').click();
  await expect(page).toHaveURL(/\/compare/);
  await expect(search).toBeHidden();
});
