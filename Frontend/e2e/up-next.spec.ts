import type { APIRequestContext } from '@playwright/test';
import { addLog, expect, test } from './test';

const setStatus = (request: APIRequestContext, mediaId: string, status: string) =>
  request.post('/api/users/media/status', { data: { type: 'vn', mediaId, status } });

test('orders the planned titles and starts the first one after a finished title', async ({ page, request }) => {
  for (const [id, name] of [['v1', '終わる話'], ['v2', '二番目'], ['v3', '三番目']]) {
    await addLog(request, { type: 'vn', time: 30, mediaId: id, mediaData: { contentTitleNative: name } });
    if (id !== 'v1') await setStatus(request, id, 'planning');
  }
  await page.goto('/user/learner/list');
  await page.getByRole('button', { name: 'Up next' }).click();
  const rows = page.getByRole('list', { name: 'Up next' }).getByRole('listitem');
  await expect(rows).toHaveText([/二番目/, /三番目/]);
  await page.getByRole('button', { name: 'Move 三番目 to the top' }).click();
  await expect(rows).toHaveText([/三番目/, /二番目/]);
  await page.reload();
  await page.getByRole('button', { name: 'Up next' }).click();
  await expect(rows).toHaveText([/三番目/, /二番目/]);

  // The tests have no internet, so the sources know no sequel.
  await page.route('**/api/series/vn/v1/next', (route) =>
    route.fulfill({
      json: [{ contentId: 'v8', type: 'vn', title: { contentTitleNative: '続き' }, isAdult: false, mediaStatus: null, isOut: true, released: '2020' }],
    }));
  await page.goto('/vn/v1');
  await page.getByRole('button', { name: 'In progress' }).click();
  await page.getByRole('button', { name: 'Completed' }).click();
  const card = page.getByRole('dialog', { name: 'Finished' });
  await expect(card).toContainText('Next in the series');
  await expect(card.getByRole('listitem')).toHaveText([/続き/, /三番目/]);
  await card.getByRole('button', { name: 'Close' }).click();

  await page.goto('/');
  const next = page.getByRole('region', { name: 'Start next' });
  await expect(next).toContainText('You finished 終わる話');
  await next.getByRole('button', { name: 'Start 三番目' }).click();
  await expect(page).toHaveURL(/\/vn\/v3$/);
  await expect(page.getByRole('button', { name: 'In progress' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Continue' })).toBeVisible();
  await expect(next).toBeHidden();
});
