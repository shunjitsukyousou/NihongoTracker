import { addLog, choose, expect, test } from './test';

test('adds a language and shows its statistics alone', async ({ page, request }) => {
  await page.goto('/settings?tab=preferences');
  await choose(page, 'Add', 'Chinese');
  await page.getByText('Add', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove Chinese' })).toBeVisible();

  await addLog(request, { type: 'audio', time: 60, description: 'Japanese podcast' });
  await addLog(request, { type: 'audio', time: 120, description: 'Chinese podcast', language: 'zh' });

  await page.goto('/user/learner/stats');
  const chinese = page.getByRole('group', { name: 'Language of the statistics' }).getByRole('button', { name: 'Chinese' });
  const hours = (count: number) => page.getByText(`${count} hours`, { exact: true });
  await expect(hours(3).first()).toBeVisible();
  await chinese.click();
  await expect(hours(2).first()).toBeVisible();
  await expect(hours(3)).toHaveCount(0);

  await page.reload();
  await expect(chinese).toHaveAttribute('aria-pressed', 'true');
  await expect(hours(2).first()).toBeVisible();
});
