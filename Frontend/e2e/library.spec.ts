import { choose, expect, test } from './test';

const PROGRAM = process.platform === 'win32' ? 'C:\\Windows\\System32\\whoami.exe' : '/bin/true';

test('keeps a game with its link before it is installed', async ({ page }) => {
  // The test must not open a real program of the computer.
  const opened: string[] = [];
  await page.route('**/api/library/*/*/open-link', (route) => {
    opened.push(route.request().url());
    return route.fulfill({ status: 204 });
  });

  await page.goto('/programs');
  await expect(page).toHaveURL(/\/library$/);
  await page.getByText('Your library is empty. Add your first game.').waitFor();
  await page.getByRole('complementary', { name: 'Filters' }).getByRole('button', { name: 'Add to library' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'Custom name' }).click();
  await form.getByLabel('Name').fill('Kanon');
  await form.getByLabel('Download link').fill('kanon.exe');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form.getByText('Enter a link that starts with https:// or magnet:')).toBeVisible();
  await form.getByLabel('Download link').fill('magnet:?xt=urn:btih:1');
  await expect(form.getByText('Opens in your torrent program.')).toBeVisible();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();

  const card = page.getByRole('article', { name: 'Kanon' });
  await expect(page.getByRole('heading', { name: /^Not installed\s*1$/ })).toBeVisible();
  await card.getByRole('button', { name: 'Open magnet' }).click();
  await expect.poll(() => opened.length).toBe(1);

  // Without the dialog of the system, the button opens the field of the path.
  await card.getByRole('button', { name: 'Choose program' }).click();
  await expect(form.getByLabel('Program, or a link that starts it')).toBeFocused();
  await form.getByLabel('Program, or a link that starts it').fill(PROGRAM);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('heading', { name: /^On this computer\s*1/ })).toBeVisible();
  await card.getByRole('button', { name: 'Launch' }).click();
  await expect(page.getByText('Kanon started')).toBeVisible();

  await card.getByRole('button', { name: 'Actions for Kanon' }).click();
  await expect(page.getByRole('menuitem', { name: 'Open magnet' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Remove from this computer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Not installed\s*1$/ })).toBeVisible();

  await card.getByRole('button', { name: 'Actions for Kanon' }).click();
  await page.getByRole('menuitem', { name: 'Delete from library' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Your library is empty. Add your first game.')).toBeVisible();
});

test('filters the library and keeps the filters in the address', async ({ page, request }) => {
  const entries = [
    { type: 'vn', mediaId: 'v1', media: { title: { contentTitleNative: '空の詩', contentTitleEnglish: 'Poem of the Sky' } }, program: { path: PROGRAM } },
    { type: 'game', mediaId: '7', media: { title: { contentTitleNative: '海の詩' } }, link: 'https://example.com/umi' },
    { type: 'custom', name: 'PC-98 emulator', logType: 'game' },
  ];
  for (const data of entries) expect((await request.post('/api/library', { data })).ok()).toBe(true);
  const card = (name: string) => page.getByRole('article', { name });

  await page.goto('/library');
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(card('海の詩').getByRole('button', { name: 'Download page' })).toBeVisible();
  await expect(card('PC-98 emulator').getByRole('button', { name: 'Add a link' })).toBeVisible();
  await page.getByLabel('Search your library').fill('sky');
  await expect(card('空の詩')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByLabel('Search your library').fill('');
  await page.getByRole('group', { name: 'Where' }).getByRole('button', { name: /^Not installed/ }).click();
  await page.getByRole('group', { name: 'Type' }).getByRole('button', { name: /^Custom names/ }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page).toHaveURL(/where=none&type=custom&view=list/);
  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'PC-98 emulator' })).toBeVisible();
  await expect(page.getByText('海の詩')).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 800 });
  await choose(page, 'Type', 'All types (2)');
  await expect(page.getByText('海の詩')).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test('the page of a title has the buttons of the library', async ({ page, request }) => {
  await request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } });
  await page.goto('/library');
  await page.getByRole('complementary', { name: 'Filters' }).getByRole('button', { name: 'Add to library' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Search').fill('空の詩');
  await form.getByRole('button', { name: 'Search' }).click();
  await form.getByRole('button', { name: '空の詩' }).first().click();
  await form.getByLabel('Download link').fill('https://example.com/sora');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('article', { name: '空の詩' }).getByRole('link').click();
  await expect(page.getByRole('button', { name: 'Download page' })).toBeVisible();
  await expect(page.getByText('Not installed')).toBeVisible();
  await page.getByRole('button', { name: 'Edit in library' }).click();
  await form.getByLabel('Program, or a link that starts it').fill(PROGRAM);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Launch' })).toBeVisible();
});
