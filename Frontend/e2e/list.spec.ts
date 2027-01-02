import type { APIRequestContext } from '@playwright/test';
import { addLog, choose, expect, test } from './test';

const LIST = '/user/learner/list';

const title = (type: string, mediaId: string, name: string) => ({
  type,
  mediaId,
  mediaData: { contentTitleNative: name },
});

async function addTitles(request: APIRequestContext) {
  await addLog(request, { ...title('vn', 'v1', '長い話'), chars: 30000, time: 180, date: '2026-01-05T12:00:00.000Z' });
  await addLog(request, { ...title('book', 'b1', '猫の本'), chars: 9000, time: 45, date: '2026-02-05T12:00:00.000Z' });
  await addLog(request, { ...title('anime', '7', '春の歌'), episodes: 2, date: '2026-03-05T12:00:00.000Z' });
}

test('sorts the table of all titles by each column', async ({ page, request }) => {
  await addTitles(request);
  await page.goto(LIST);
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  const table = page.getByRole('table', { name: 'All titles' });
  const titles = table.locator('tbody').getByRole('link');

  await table.getByRole('button', { name: 'Hours' }).click();
  await expect(titles).toHaveText(['長い話', '春の歌', '猫の本']);
  await expect(table.getByRole('row', { name: /春の歌/ })).toContainText('0.8');

  // Anime has no reading speed, so it stays last in both directions.
  await table.getByRole('button', { name: 'Characters per hour' }).click();
  await expect(titles).toHaveText(['猫の本', '長い話', '春の歌']);
  await table.getByRole('button', { name: 'Characters per hour' }).click();
  await expect(titles).toHaveText(['長い話', '猫の本', '春の歌']);

  await page.reload();
  await expect(titles).toHaveText(['長い話', '猫の本', '春の歌']);
  await titles.first().click();
  await expect(page).toHaveURL(/\/vn\/v1/);
});

test('picks a title that fits in the time', async ({ page, request }) => {
  const anime = { contentTitleNative: '春の歌', episodes: 12, episodeDuration: 24 };
  await addLog(request, { type: 'anime', mediaId: '7', episodes: 2, mediaData: anime });
  await addLog(request, { ...title('vn', 'v1', '長い話'), chars: 3000, time: 20 });
  await page.goto(LIST);
  await page.getByRole('button', { name: 'Pick for me' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Whole backlog' }).click();
  await dialog.getByRole('button', { name: '1 h', exact: true }).click();
  // The visual novel has no known length, so each pick is the anime.
  for (let pick = 0; pick < 4; pick++) {
    await expect(dialog.getByRole('link')).toContainText('春の歌');
    await expect(dialog.getByRole('link')).toContainText('A part of it: 2 episodes, about 48 min');
    await dialog.getByRole('button', { name: 'Pick another' }).click();
  }
  await dialog.getByRole('spinbutton').fill('20');
  await expect(dialog.getByText('No title with a known length fits in this time.')).toBeVisible();
  await dialog.getByRole('spinbutton').fill('0');
  await expect(dialog.getByText('Enter a whole number from 1 to 1440')).toBeVisible();
});

test('continues, pauses, or drops a title that goes cold', async ({ page, request }) => {
  await addTitles(request);
  await addLog(request, { ...title('manga', 'm1', '新しい本'), chars: 500, time: 5 });
  await page.goto(LIST);
  await page.getByRole('button', { name: 'Going cold 3' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('listitem')).toHaveCount(3);
  await dialog.getByRole('button', { name: 'Continue 長い話' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Pause 猫の本' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Drop 春の歌' }).click();
  await expect(dialog.getByText('Nothing is going cold.')).toBeVisible();

  const list = await (await request.get('/api/users/learner/immersionlist')).json();
  expect([list.vn[0].mediaStatus, list.book[0].mediaStatus, list.anime[0].mediaStatus]).toEqual(['in_progress', 'paused', 'dropped']);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Up next' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Going cold/ })).toHaveCount(0);
});

test('scores a title, sorts by the score, and copies the scores', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await addTitles(request);
  await request.put('/api/users/media/anime/7/score', { data: { score: 6 } });
  await page.goto('/vn/v1');
  await choose(page, 'Your score', 'Your score: 9');
  await expect.poll(async () => (await (await request.get('/api/users/learner/immersionlist')).json()).vn[0].score).toBe(9);

  await page.goto(`${LIST}?view=table&order=score.desc&progress=all`);
  await expect(page.getByRole('table', { name: 'All titles' }).locator('tbody').getByRole('link')).toHaveText(['長い話', '春の歌', '猫の本']);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Copy scores for a tier list' }).click();
  await expect(page.getByText('Copied 2 scores.')).toBeVisible();
  // The clipboard of Windows has other line ends.
  const text = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '');
  expect(text).toContain('- [長い話](https://vndb.org/v1) - 9\n- [春の歌](https://anilist.co/anime/7) - 6');
});

test('shows what the owner drops', async ({ page, request }) => {
  const vn = async (id: string, chars: number, status?: string) => {
    const data = { contentTitleNative: `物語${id}`, characters: 10000 };
    if (chars) await addLog(request, { type: 'vn', time: 60, chars, mediaId: id, mediaData: data });
    if (status) await request.post('/api/users/media/status', { data: { mediaId: id, type: 'vn', status, mediaData: data } });
  };
  await vn('v1', 1000, 'dropped');
  await vn('v2', 3000, 'dropped');
  await vn('v3', 500);
  await addLog(request, { type: 'book', time: 90, mediaId: 'b1', mediaData: { contentTitleNative: '本' } });
  await request.post('/api/users/media/status', { data: { mediaId: 'b1', type: 'book', status: 'dropped' } });
  await page.goto('/user/learner/stats?tab=list');
  const card = page.getByRole('region', { name: 'What you drop' });
  await expect(card).toContainText('3 of 4 started titles, usually at 20%.');
  await expect(card.getByRole('list', { name: 'Point of the drop' }).getByRole('listitem')).toHaveText(['First quarter1', 'Second quarter1', 'Third quarter0', 'Last quarter0']);
  await expect(card.getByRole('table', { name: 'Drops by type' }).getByRole('row')).toHaveText([/^Type/, 'Book1 of 1, 100%-', 'Visual Novel2 of 3, 67%20%']);
  const titles = card.getByRole('list', { name: 'Dropped titles' }).getByRole('listitem');
  await expect(titles.filter({ hasText: '物語v2' })).toContainText('30%');
  await expect(titles.filter({ hasText: '本' })).toContainText('1.5 h');
  await expect(card).toContainText('1 title has no known length, so it shows its time.');
});

for (const place of ['list', 'page']) {
  test(`removes a title with its logs from its ${place}`, async ({ page, request }) => {
    const openMenu = () =>
      place === 'list'
        ? page.getByRole('button', { name: 'Set status' }).first().click()
        : page.getByRole('button', { name: 'More actions' }).click();
    const mediaData = { contentTitleNative: '長い話' };
    await addLog(request, { type: 'vn', mediaId: 'v1', mediaData, chars: 3000, time: 20 });
    await addLog(request, { type: 'vn', mediaId: 'v1', chars: 2000, time: 10 });
    await page.goto(place === 'list' ? '/user/learner/list' : '/vn/v1');
    await openMenu();
    const remove = page.getByRole('menuitem', { name: 'Remove from list' });
    await remove.click();
    const dialog = page.locator('dialog.modal-open');
    await expect(dialog).toContainText('長い話');
    await expect(dialog).toContainText('Your logs and XP are kept');
    const withLogs = dialog.getByRole('checkbox', { name: 'Also delete my 2 logs for this media' });
    await withLogs.check();
    await expect(dialog.getByRole('alert')).toContainText(/This deletes 2 logs and \d+ XP\. Your level/);

    // The next question starts without the choice to delete the logs.
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await openMenu();
    await remove.click();
    await expect(withLogs).not.toBeChecked();

    await withLogs.check();
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByText(/Removed from your list \(2 logs deleted\)/)).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect((await (await request.get('/api/users/learner/logs')).json()).length).toBe(0);
  });
}

test('opens the titles in progress, and filters with one press', async ({ page, request }) => {
  await addTitles(request);
  await request.post('/api/users/media/status', { data: { mediaId: 'b1', type: 'book', status: 'completed' } });
  await request.post('/api/users/media/status', { data: { mediaId: '7', type: 'anime', status: 'paused' } });
  await page.goto(LIST);
  const titles = page.getByRole('heading', { level: 3 });
  const filters = page.getByRole('complementary', { name: 'Filters' });
  await expect(titles).toHaveText(['長い話']);
  await expect(filters.getByRole('button', { name: 'In progress 1', pressed: true })).toBeVisible();

  await filters.getByRole('button', { name: 'All 3', exact: true }).click();
  await expect(titles).toHaveText(['長い話', '春の歌', '猫の本']);
  await filters.getByRole('button', { name: 'Anime 1' }).click();
  await expect(titles).toHaveText(['春の歌']);
  // The counts of the statuses follow the type.
  await expect(filters.getByRole('button', { name: 'Completed 0' })).toBeVisible();
  await page.reload();
  await expect(titles).toHaveText(['春の歌']);

  // The search finds the titles that the filter hides.
  await page.getByPlaceholder('Search your list').fill('猫');
  await page.getByRole('button', { name: '1 more match in the rest of your list' }).click();
  await expect(titles).toHaveText(['猫の本']);
  await page.getByPlaceholder('Search your list').fill('');
  await filters.getByRole('button', { name: 'Completed 1' }).click();
  await expect(page.getByRole('region', { name: 'Completed' }).getByRole('heading', { level: 3 })).toHaveText(['猫の本']);
});

test('shows the status of a title in the chosen language', async ({ page, request }) => {
  await addLog(request, { ...title('anime', '7', '春の歌'), episodes: 2 });
  await addLog(request, { ...title('anime', '7', '春の歌'), episodes: 2, language: 'zh' });
  await addLog(request, { ...title('vn', 'v1', '长话'), chars: 3000, time: 20, language: 'zh' });
  await request.post('/api/users/media/status', { data: { mediaId: '7', type: 'anime', status: 'dropped', language: 'ja' } });
  await page.goto(`${LIST}?progress=all`);
  const language = page.getByRole('group', { name: 'Language' });
  await language.getByRole('button', { name: 'Japanese 1' }).click();
  await expect(page.getByRole('region', { name: 'Dropped' }).getByRole('heading', { level: 3 })).toHaveText(['春の歌']);
  await language.getByRole('button', { name: 'Chinese 2' }).click();
  await expect(page.getByRole('region', { name: 'In progress' }).getByRole('heading', { level: 3 })).toHaveCount(2);
});

test('changes the status of selected titles', async ({ page, request }) => {
  await addTitles(request);
  await page.goto(LIST);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Select titles' }).click();
  await page.getByRole('checkbox', { name: 'Select 長い話' }).check();
  await page.getByRole('checkbox', { name: 'Select 猫の本' }).check();
  const bar = page.getByRole('region', { name: 'Selected titles' });
  await expect(bar).toContainText('2 selected');
  await bar.getByRole('button', { name: 'Paused' }).click();
  await expect(page.getByText('Updated 2 items.')).toBeVisible();
  await bar.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['春の歌']);
  await page.getByRole('button', { name: 'Paused 2' }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['猫の本', '長い話']);
});

test('opens the menu of a title with its status button', async ({ page, request }) => {
  await addTitles(request);
  await page.goto(LIST);
  const button = page.getByRole('button', { name: 'Set status: In progress' }).first();
  const menu = page.getByRole('menu', { name: 'Actions for 春の歌' });
  await button.click();
  await expect(menu).toBeVisible();
  await button.click();
  await expect(menu).toBeHidden();
  await button.click();
  await menu.getByRole('menuitemradio', { name: 'Completed' }).click();
  await expect(page.getByRole('heading', { level: 3, name: '春の歌' })).toHaveCount(0);
});

test('shows the banner only on the overview', async ({ page }) => {
  await page.goto('/user/learner');
  const share = page.getByRole('button', { name: 'Share stats' });
  await expect(share).toBeVisible();
  for (const tab of ['Immersion List', 'Goals']) {
    await page.getByRole('link', { name: tab, exact: true }).last().click();
    await expect(share).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(share).toBeVisible();
});

test('asks about a log draft on the way back to a filtered list', async ({ page, request }) => {
  await addTitles(request);
  await page.goto(LIST);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByPlaceholder('Search your list').fill('猫');
  await expect(page).toHaveURL(/view=list/);
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['猫の本']);
  await page.getByRole('button', { name: 'Log', exact: true }).first().click();
  const pages = page.getByPlaceholder('Number of pages');
  await pages.fill('12');
  await page.goBack();
  const question = page.getByRole('dialog').filter({ hasText: 'Unsaved changes' });
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(pages).toHaveValue('12');
  await page.goBack();
  await question.getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/user\/learner\/list\?.*view=list/);
  await expect(page.getByPlaceholder('Search your list')).toHaveValue('猫');
});
