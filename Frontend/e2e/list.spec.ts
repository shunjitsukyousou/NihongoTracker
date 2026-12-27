import type { APIRequestContext } from '@playwright/test';
import { addLog, expect, test } from './test';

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
