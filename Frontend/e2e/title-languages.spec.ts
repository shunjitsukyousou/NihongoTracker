import { addLog, expect, test } from './test';

test('watches a title in two languages at once', async ({ page, request }) => {
  const watch = (language: string, episodes: number) => addLog(request, {
    type: 'anime', episodes, language, mediaId: '7', mediaData: { contentTitleNative: '猫の話', episodes: 12 },
  });
  await watch('ja', 12);
  await page.goto('/anime/7/learner');
  const languages = page.getByRole('group', { name: 'Language of the progress' });
  await expect(page.getByRole('button', { name: 'Completed', pressed: true })).toBeVisible();
  await expect(languages).toHaveCount(0);

  await watch('zh', 5);
  await page.reload();
  await expect(languages.getByRole('button', { name: 'Chinese' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('5 / 12 episodes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'In progress', pressed: true })).toBeVisible();
  const table = page.getByRole('region', { name: 'Each watch' });
  await expect(table.getByRole('columnheader')).toHaveText(['First watch (Japanese)', 'First watch (Chinese)Not finished']);

  const repeats = page.getByRole('region', { name: 'Repeats' });
  await expect(repeats).toHaveCount(0);
  await languages.getByRole('button', { name: 'Japanese' }).click();
  await expect(page.getByRole('button', { name: 'Completed', pressed: true })).toBeVisible();
  await repeats.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('button', { name: 'Rewatching', pressed: true })).toBeVisible();
  await expect(page.getByText('0 / 12 episodes')).toBeVisible();
  await languages.getByRole('button', { name: 'Chinese' }).click();
  await expect(page.getByText('5 / 12 episodes')).toBeVisible();

  await watch('ja', 2);
  await page.goto('/');
  const cards = page.getByRole('region', { name: 'Continue' }).getByRole('article', { name: '猫の話' });
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: 'Anime, Chinese' })).toContainText('+5 episodes');
  // The log page opens in the language of the card.
  await cards.getByRole('button', { name: 'Log 猫の話 (Chinese)' }).click();
  await expect(page).toHaveURL('/log');
  await expect(page.getByRole('group', { name: 'Language', exact: true }).getByRole('button', { name: 'Chinese' })).toBeVisible();
  await page.goto('/');
  await cards.filter({ hasText: 'Anime, Chinese' }).getByRole('button', { name: /^Same again/ }).click();
  await page.goto('/anime/7/learner');
  await languages.getByRole('button', { name: 'Chinese' }).click();
  await expect(page.getByText('10 / 12 episodes')).toBeVisible();
});

test('shows each language in the chart of a title', async ({ page, request }) => {
  const watch = (language: string, day: string) => addLog(request, {
    type: 'anime', episodes: 3, language, date: `${day}T15:00:00Z`, mediaId: '7', mediaData: { contentTitleNative: '猫の話', episodes: 12 },
  });
  await watch('ja', '2026-01-05');
  await watch('ja', '2026-01-07');
  await watch('zh', '2026-01-06');
  await watch('zh', '2026-01-09');
  await page.goto('/anime/7');
  const chart = page.getByRole('region', { name: 'Activity Chart' });
  await expect(chart).toContainText('Episodes in total, Jan 5, 2026 to Jan 9, 2026');
  await chart.getByRole('button', { name: 'Amount' }).click();
  await expect(chart).toContainText('Episodes per day');
});
