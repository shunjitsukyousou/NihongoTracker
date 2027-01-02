import type { Page } from '@playwright/test';
import { addLog, expect, test } from './test';

test.use({ celebrations: true });

const noon = (daysAgo: number) => new Date(new Date().setHours(12, 0, 0, 0) - daysAgo * 86_400_000).toISOString();

/** Opens Home and waits until the server knows what the owner saw. */
async function openHome(page: Page) {
  const checked = page.waitForResponse((answer) => answer.url().endsWith('/api/study/rewards'));
  await page.goto('/');
  await checked;
}

test('celebrates new personal records and shows them in the statistics', async ({ page, request }) => {
  for (let day = 10; day < 26; day += 1) await addLog(request, { type: 'reading', time: 30, chars: 5000, description: '本', date: noon(day) });
  await openHome(page);
  const card = page.getByRole('dialog', { name: 'New personal record' });
  await expect(card).toHaveCount(0);

  await addLog(request, { type: 'reading', time: 60, chars: 12000, description: '新しい本', date: noon(1) });
  await openHome(page);
  await expect(card).toContainText('Fastest reading session in Japanese');
  await expect(card).toContainText('12,000 characters per hour');
  await expect(card).toContainText('新しい本');
  // The day before can also unlock an achievement, such as the one for January 1st. The records come first.
  await card.getByRole('button', { name: /^Next \(1\/\d+\)$/ }).click();
  await expect(card).toContainText('Longest day of study');
  await expect(card).toContainText('Before: 30 min');
  await card.getByRole('button', { name: /^(Close|Skip all)$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/user/learner/stats');
  const records = page.getByRole('region', { name: 'Records of all time' }).last();
  await expect(records.getByRole('listitem').filter({ hasText: 'Longest day' })).toContainText('1 h');
  await expect(records.getByRole('listitem').filter({ hasText: 'Fastest reading session' })).toContainText('12,000/h');
  await openHome(page);
  await expect(card).toHaveCount(0);
});

test('celebrates 50 hours in one title', async ({ page, request }) => {
  await addLog(request, { type: 'vn', mediaId: 'v1', mediaData: { contentTitleNative: '本v1' }, time: 49 * 60, date: noon(3) });
  await openHome(page);
  await addLog(request, { type: 'vn', mediaId: 'v1', time: 60, date: noon(1) });
  await openHome(page);
  const card = page.getByRole('dialog', { name: 'Milestone' });
  await expect(card).toContainText('50 hours in one title');
  await expect(card).toContainText('本v1');
  // The hour also unlocks achievements.
  await card.getByRole('button', { name: 'Skip all' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('unlocks achievements and shows one as a title', async ({ page, request }) => {
  await addLog(request, { type: 'reading', time: 9 * 60, description: '本', date: noon(3) });
  await openHome(page);
  await addLog(request, { type: 'reading', time: 60, description: '本', date: noon(1) });
  await openHome(page);
  const card = page.getByRole('dialog', { name: 'Achievement unlocked' });
  await expect(card).toContainText('First Ten');
  await expect(card).toContainText('Log 10 total hours of immersion.');
  await card.getByRole('button', { name: 'Skip all' }).click();
  await expect(card).toHaveCount(0);

  await page.goto('/user/learner/achievements');
  await expect(page.getByText('145', { exact: true })).toBeVisible();
  await page.getByPlaceholder('Search achievements...').fill('total hours');
  await expect(page.getByRole('heading', { name: 'First Ten' })).toBeVisible();
  await page.getByPlaceholder('Search achievements...').fill('');
  await expect(page.getByRole('heading', { name: '???' }).first()).toBeVisible();

  await request.patch('/api/users/me/customization', { data: { equippedTitle: 'hours_10' } });
  await page.goto('/user/learner');
  await expect(page.getByText('First Ten').first()).toBeVisible();
  await page.goto('/settings?tab=customization');
  await expect(page.getByRole('button', { name: 'First Ten' })).toBeVisible();
});
