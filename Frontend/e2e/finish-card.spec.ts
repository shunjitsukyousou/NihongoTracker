import { addLog, expect, test } from './test';

test('shows a card with the numbers of a finished title', async ({ page, request }) => {
  const watch = (episodes: number, date: string) =>
    addLog(request, { type: 'anime', episodes, date, mediaId: '7', mediaData: { contentTitleNative: '猫の話' } });
  await watch(3, '2026-03-01T12:00:00Z');
  await watch(2, '2026-03-04T12:00:00Z');

  await page.goto('/anime/7');
  await page.getByRole('button', { name: 'In progress' }).click();
  await page.getByRole('button', { name: 'Completed' }).click();
  const card = page.getByRole('dialog', { name: 'Finished' });
  await expect(card).toContainText('猫の話');
  await expect(card).toContainText(/Time2 h/);
  await expect(card).toContainText(/Episodes5/);
  await expect(card).toContainText(/Days from first to last4/);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
});
