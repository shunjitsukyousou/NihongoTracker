import { addLog, expect, test } from './test';

test('joins titles into one series and counts all of it', async ({ page, request }) => {
  const own = async (type: string, name: string) =>
    (await (await request.post('/api/own-titles', { data: { type, name } })).json()).contentId as string;
  const book = await own('book', '猫の本');
  const vn = await own('vn', '猫のゲーム');
  await addLog(request, { type: 'book', time: 90, chars: 9000, mediaId: book });
  await addLog(request, { type: 'vn', time: 60, mediaId: vn });

  await page.goto(`/book/${book}`);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Series' }).click();
  const titles = page.getByRole('list', { name: 'Titles of the series' });
  await expect(titles.getByRole('listitem')).toHaveCount(1);

  await page.getByRole('button', { name: 'Add a title' }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Add a title to the series' }) });
  await dialog.getByRole('button', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Visual Novel' }).click();
  await dialog.getByLabel('Search').fill('猫のゲーム');
  await dialog.getByRole('button', { name: 'Search' }).click();
  await dialog.getByRole('button', { name: '猫のゲーム' }).click();
  await expect(titles.getByRole('listitem')).toHaveCount(2);
  const total = page.getByRole('region', { name: 'Total' });
  await expect(total).toContainText('2.5 h');
  await expect(total).toContainText('9,000');
  await expect(page.getByRole('region', { name: 'Time by type' })).toContainText('Visual Novel');

  // The page of the other title shows the same series.
  await titles.getByRole('link', { name: '猫のゲーム' }).click();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Series' }).click();
  await expect(total).toContainText('2.5 h');
  await page.getByRole('button', { name: 'Actions for 猫の本' }).click();
  await page.getByRole('menuitem', { name: 'Remove from the series' }).click();
  await expect(titles.getByRole('listitem')).toHaveCount(1);
  await expect(total).toContainText('1 h');
});
