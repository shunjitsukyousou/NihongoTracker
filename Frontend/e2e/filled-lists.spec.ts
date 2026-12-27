import { addLog, expect, test } from './test';

test('makes a list that fills itself and changes its filter', async ({ page, request }) => {
  await addLog(request, {
    type: 'movie', time: 90, mediaId: '801', mediaData: { contentTitleNative: '猫の映画', runtime: 90 },
  });
  await addLog(request, {
    type: 'anime', episodes: 1, mediaId: '800', mediaData: { contentTitleNative: '猫物語', episodes: 12, episodeDuration: 25 },
  });
  await addLog(request, { type: 'book', chars: 100, mediaId: '802', mediaData: { contentTitleNative: '猫の本' } });

  await page.goto('/user/learner/lists');
  await page.getByRole('button', { name: 'New list' }).click();
  await page.getByPlaceholder('Best VNs for beginners').fill('Short ones');
  await page.getByRole('button', { name: 'Fill it by a filter' }).click();
  await page.getByLabel('At most').fill('few');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByText('Enter a number of hours, such as 10.')).toBeVisible();
  await page.getByLabel('At most').fill('2');
  await page.getByRole('button', { name: 'Create', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Short ones' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Filter' })).toHaveText('Up to 2 h');
  const titles = page.getByRole('list', { name: 'Titles', exact: true });
  await expect(titles.getByRole('listitem')).toHaveCount(1);
  await expect(titles).toContainText('猫の映画');
  await expect(page.getByRole('list', { name: 'Titles without a known length' })).toContainText('猫の本');
  await expect(page.getByRole('button', { name: 'Reorder items' })).toBeHidden();

  await page.getByRole('button', { name: 'Edit list and filter' }).click();
  await page.getByLabel('At most').fill('');
  await page.getByRole('button', { name: 'Anime', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(titles).toContainText('猫物語');
  await expect(titles.getByRole('listitem')).toHaveCount(1);

  // A new log changes the list by itself.
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '803', mediaData: { contentTitleNative: '新しい猫' } });
  await page.reload();
  await expect(titles.getByRole('listitem')).toHaveCount(2);
});
