import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { addLog, expect, test } from './test';

const NAMES = ['長い話', '猫の話', '春の歌', '雪の国', '海の道', '夜の森'];
const ITEMS = NAMES.map((name, place) => ({
  contentId: `v${place + 1}`, type: 'vn', title: { contentTitleNative: name }, contentImage: null, coverImage: null,
  isAdult: false, isAdultImage: false, jitenDifficulty: null, genres: [], year: 2010, readers: 0, rating: null,
}));
const SHIFT = { modifiers: ['Shift' as const] };

const logTitle = (request: APIRequestContext, place: number) =>
  addLog(request, { type: 'vn', mediaId: `v${place + 1}`, mediaData: { contentTitleNative: NAMES[place] }, chars: 3000, time: 20 });

async function openBrowse(page: Page, items = ITEMS) {
  await page.route('**/api/media/browse/vns?*', (route) => route.fulfill({ json: { items, page: 1, hasMore: false } }));
  await page.goto('/browse?types=vn&sort=popular');
  await expect(page.getByRole('link', { name: NAMES[0] })).toBeVisible();
}

const card = (page: Page, place: number) => page.getByRole('link', { name: NAMES[place] });
const marked = (page: Page) => page.locator('[data-marked]');

/** Draws from the middle of one card to the middle of another one. */
async function draw(page: Page, from: Locator, to: Locator, release = true) {
  const middle = async (part: Locator) => {
    const box = (await part.boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const [start, end] = [await middle(from), await middle(to)];
  await page.keyboard.down('Shift');
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(...end, { steps: 8 });
  if (!release) return;
  await page.mouse.up();
  await page.keyboard.up('Shift');
}

test('sets one status for the titles that Shift chose', async ({ page, request, context }) => {
  for (const place of [0, 1, 2]) await logTitle(request, place);
  await openBrowse(page);
  const bar = page.getByRole('status').filter({ hasText: 'selected' });

  await card(page, 0).click(SHIFT);
  await card(page, 1).click(SHIFT);
  await card(page, 2).click(SHIFT);
  await expect(bar).toContainText('3 titles selected');
  await card(page, 2).click(SHIFT);
  await expect(bar).toContainText('2 titles selected');
  await expect(marked(page)).toHaveCount(2);
  expect(context.pages()).toHaveLength(1);
  await expect(page).toHaveURL(/\/browse/);

  // Another card still has its own menu, and the choice stays.
  await card(page, 2).click({ button: 'right' });
  await expect(page.getByRole('menu', { name: `Actions for ${NAMES[2]}` })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar).toContainText('2 titles selected');

  await card(page, 1).click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Actions for 2 titles' });
  await expect(menu.getByRole('menuitemradio', { name: 'In progress' })).toBeChecked();
  await menu.getByRole('menuitemradio', { name: 'Paused' }).click();
  await expect(page.getByText('Updated 2 items.')).toBeVisible();
  await expect(bar).toHaveCount(0);
  for (const place of [0, 1]) await expect(card(page, place).getByRole('img', { name: 'Paused' })).toBeVisible();
  await expect(card(page, 2).getByRole('img', { name: 'In progress' })).toBeVisible();
});

test('adds the titles to a list, turns on their notes, and removes them', async ({ page, request }) => {
  for (const place of [0, 1]) await logTitle(request, place);
  await openBrowse(page);
  const menu = page.getByRole('menu', { name: 'Actions for 2 titles' });
  const openMenu = async () => {
    await card(page, 0).click(SHIFT);
    await card(page, 1).click(SHIFT);
    await card(page, 0).click({ button: 'right' });
  };
  await openMenu();
  await menu.getByRole('menuitem', { name: 'Turn on story notes' }).click();
  await expect(page.getByText('Updated 2 items.')).toBeVisible();
  await expect(marked(page)).toHaveCount(0);

  await openMenu();
  await expect(menu.getByRole('menuitem', { name: 'Turn off story notes' })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Add to list' }).click();
  await page.getByRole('dialog').getByLabel('New list title').fill('次に読む');
  await page.getByRole('button', { name: 'Create list with selected items' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(marked(page)).toHaveCount(0);

  await openMenu();
  await menu.getByRole('menuitem', { name: 'Remove from list' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(card(page, 0).getByRole('img', { name: 'In progress' })).toHaveCount(0);
  const list = await (await request.get('/api/users/learner/immersionlist')).json();
  expect(list.vn ?? []).toHaveLength(0);
});

test('chooses the titles in the box that Shift and the pointer draw', async ({ page }) => {
  await openBrowse(page);
  await draw(page, card(page, 0), card(page, 2));
  await expect(marked(page)).toHaveCount(3);
  await expect(page.getByTestId('selection-box')).toHaveCount(0);
  await expect(page).toHaveURL(/\/browse/);

  // A second box adds to the choice, and Escape takes only this box back.
  await draw(page, card(page, 3), card(page, 4), false);
  await expect(page.getByTestId('selection-box')).toBeVisible();
  await expect(marked(page)).toHaveCount(5);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(marked(page)).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(marked(page)).toHaveCount(0);

  // The next click opens a title as before.
  await card(page, 0).click(SHIFT);
  await card(page, 1).click();
  await expect(page).toHaveURL(/\/vn\/v2/);
  await expect(page.getByText('1 title selected')).toHaveCount(0);
});

test('scrolls the page while the box is at the edge', async ({ page }) => {
  const many = Array.from({ length: 60 }, (_, place) => ({ ...ITEMS[0], contentId: `v${place + 1}`, title: { contentTitleNative: place ? `話${place}` : NAMES[0] } }));
  await openBrowse(page, many);
  const start = (await card(page, 0).boundingBox())!;
  const height = page.viewportSize()!.height;
  await page.keyboard.down('Shift');
  await page.mouse.move(start.x - 4, start.y + 20);
  await page.mouse.down();
  await page.mouse.move(start.x + 20, height - 5, { steps: 5 });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(900);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await marked(page).count()).toBeGreaterThan(3);
  await expect(card(page, 0)).toHaveAttribute('data-marked', 'true');
});

test('shares the choice with "Select titles" in the list', async ({ page, request }) => {
  for (const place of [0, 1, 2]) await logTitle(request, place);
  await page.goto('/user/learner/list');
  const title = (place: number) => page.getByRole('heading', { name: NAMES[place] });
  await title(0).click(SHIFT);
  await title(1).click(SHIFT);
  await expect(page).toHaveURL(/\/list/);
  await expect(page.getByText('2 titles selected')).toBeVisible();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Select titles' }).click();
  const bar = page.getByRole('region', { name: 'Selected titles' });
  await expect(bar).toContainText('2 selected');
  // The bar of the list takes the place of the other one.
  await expect(page.getByText('2 titles selected')).toHaveCount(0);
  await title(2).click();
  await title(2).click({ button: 'right' });
  await page.getByRole('menu', { name: 'Actions for 3 titles' }).getByRole('menuitemradio', { name: 'Completed' }).click();
  await expect(page.getByText('Updated 3 items.')).toBeVisible();
  const list = await (await request.get('/api/users/learner/immersionlist')).json();
  expect(list.vn.map((item: { mediaStatus: string }) => item.mediaStatus)).toEqual(['completed', 'completed', 'completed']);
});

test('draws the box over the list, also while "Select titles" is on', async ({ page, request }) => {
  for (const place of [0, 1, 2]) await logTitle(request, place);
  await page.goto('/user/learner/list');
  const title = (place: number) => page.getByRole('heading', { name: NAMES[place] });
  await expect(title(0)).toBeVisible();
  // The last log comes first.
  await draw(page, title(2), title(1));
  await expect(page.getByText('2 titles selected')).toBeVisible();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Select titles' }).click();
  await draw(page, title(1), title(0));
  const bar = page.getByRole('region', { name: 'Selected titles' });
  await expect(bar).toContainText('3 selected');
  await bar.getByRole('button', { name: 'Done' }).click();
  await expect(marked(page)).toHaveCount(0);
});
