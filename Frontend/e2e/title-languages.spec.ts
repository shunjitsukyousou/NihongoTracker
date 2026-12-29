import { addLog, expect, test } from './test';

test('watches a title in two languages at once', async ({ page, request }) => {
  const watch = (language: string, episodes: number) => addLog(request, {
    type: 'anime', episodes, language, mediaId: '7', mediaData: { contentTitleNative: '猫の話', episodes: 12 },
  });
  await watch('ja', 12);
  await page.goto('/anime/7/learner');
  const languages = page.getByRole('group', { name: 'Language of the progress' });
  await expect(page.getByRole('button', { name: 'Completed' }).first()).toBeVisible();
  await expect(languages).toHaveCount(0);

  await watch('zh', 5);
  await page.reload();
  await expect(languages.getByRole('button', { name: 'Chinese' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('5 / 12 episodes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'In progress' }).first()).toBeVisible();
  const table = page.getByRole('region', { name: 'Each watch' });
  await expect(table.getByRole('columnheader')).toHaveText(['First watch (Japanese)', 'First watch (Chinese)Not finished']);

  const repeats = page.getByRole('region', { name: 'Repeats' });
  await expect(repeats).toHaveCount(0);
  await languages.getByRole('button', { name: 'Japanese' }).click();
  await expect(page.getByRole('button', { name: 'Completed' }).first()).toBeVisible();
  await repeats.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('button', { name: 'Rewatching' })).toBeVisible();
  await expect(page.getByText('0 / 12 episodes')).toBeVisible();
  await languages.getByRole('button', { name: 'Chinese' }).click();
  await expect(page.getByText('5 / 12 episodes')).toBeVisible();

  await watch('ja', 2);
  await page.goto('/');
  const cards = page.getByRole('region', { name: 'Continue' }).getByRole('article', { name: '猫の話' });
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: 'Anime, Chinese' })).toContainText('+5 episodes');
  await cards.filter({ hasText: 'Anime, Chinese' }).getByRole('button', { name: /^Same again/ }).click();
  await page.goto('/anime/7/learner');
  await languages.getByRole('button', { name: 'Chinese' }).click();
  await expect(page.getByText('10 / 12 episodes')).toBeVisible();
});
