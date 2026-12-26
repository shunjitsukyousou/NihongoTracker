import { addLog, expect, test } from './test';

const anime = (mediaId: string, name: string, more: object = {}) => ({
  type: 'anime', episodes: 2, mediaId, mediaData: { contentTitleNative: name, episodes: 12 }, ...more,
});

test('moves all logs of a title to the right one', async ({ page, request }) => {
  await addLog(request, anime('1', '間違い'));
  await addLog(request, anime('1', '間違い', { description: 'With a friend' }));
  await addLog(request, anime('2', '正しい'));
  await page.goto('/anime/1');
  await page.getByRole('button', { name: 'Move all logs' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Move to another title' });
  await dialog.getByRole('textbox', { name: 'Search' }).fill('正しい');
  await dialog.getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByRole('button', { name: '正しい' }).click();
  await expect(dialog.getByRole('list', { name: 'Old title' })).toContainText('間違い');
  await expect(dialog.getByRole('list', { name: 'New title' })).toContainText('正しい');
  await dialog.getByRole('button', { name: 'Move 2 logs' }).click();

  await expect(page).toHaveURL(/\/anime\/2$/);
  await expect(page.getByText('3 / 3 logs')).toBeVisible();
  await expect(page.getByRole('paragraph').filter({ hasText: 'With a friend' })).toBeVisible();
});

test('says before the move that the type changes, and that an amount is missing', async ({ page, request }) => {
  await addLog(request, { type: 'vn', time: 60, chars: 9000, description: '物語', mediaTitle: '物語' });
  await addLog(request, { type: 'game', time: 30, mediaId: 'g1', mediaData: { contentTitleNative: '物語ゲーム' } });
  await addLog(request, anime('1', '物語アニメ'));
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: 物語', exact: true });
  await log.getByRole('button', { name: 'Log options' }).click();
  await log.getByRole('button', { name: 'Find the title' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Find the title' });
  await expect(dialog.getByRole('textbox', { name: 'Search' })).toHaveValue('物語');
  const pick = async (type: string, name: string) => {
    await dialog.getByRole('button', { name: 'Type', exact: true }).click();
    await page.getByRole('option', { name: type, exact: true }).click();
    await dialog.getByRole('button', { name }).click();
  };
  await pick('Anime', '物語アニメ');
  await expect(dialog.getByRole('alert')).toContainText('1 of 1 log has no episodes');
  await expect(dialog.getByRole('button', { name: /^Move/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Choose another title' }).click();

  await pick('Video Game', '物語ゲーム');
  await expect(dialog.getByRole('alert')).toContainText('changes from Visual Novel to Video Game');
  await dialog.getByRole('button', { name: 'Move 1 log' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('article', { name: 'Log entry: 物語ゲーム' })).toHaveCount(2);
});
