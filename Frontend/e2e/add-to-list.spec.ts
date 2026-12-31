import { addLog, expect, test } from './test';

test('adds titles to a list on its own page', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '800', mediaData: { contentTitleNative: '猫物語' } });
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '801', mediaData: { contentTitleNative: '猫の恩返し' } });
  const { list } = await (await request.post('/api/lists', { data: { title: 'Cats' } })).json();

  await page.goto(`/lists/${list._id}`);
  await expect(page.getByText('This list is empty.')).toBeVisible();
  await page.getByRole('button', { name: 'Add titles' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Add titles' });
  await dialog.getByRole('button', { name: 'Type', exact: true }).click();
  await page.getByRole('option', { name: 'Anime', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Search' }).fill('猫');
  await dialog.getByRole('button', { name: 'Search', exact: true }).click();

  // The dialog stays open, so one search can give more than one title.
  for (const name of ['猫物語', '猫の恩返し']) {
    const card = dialog.getByRole('button', { name });
    await card.click();
    await expect(card.getByLabel('Added')).toBeVisible();
    await expect(card).toBeDisabled();
  }
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('link', { name: '猫物語' })).toBeVisible();
  await expect(page.getByRole('link', { name: '猫の恩返し' })).toBeVisible();
  await expect(page.getByText('2 items')).toBeVisible();

  await page.getByRole('button', { name: 'Reorder items' }).click();
  await expect(page.getByRole('button', { name: 'Add titles' })).toBeHidden();
});
