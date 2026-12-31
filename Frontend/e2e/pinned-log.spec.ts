import { addLog, expect, test } from './test';

test('pins a log to the top of the profile, filters it, and unpins it', async ({ page, request }) => {
  await addLog(request, { type: 'reading', time: 30, description: 'Old book', date: new Date(Date.now() - 3 * 86_400_000).toISOString() });
  await addLog(request, { type: 'audio', time: 20, description: 'New podcast' });
  await page.goto('/user/learner');
  const cards = page.getByRole('article', { name: /^Log entry/ });
  const pinned = cards.filter({ hasText: 'Pinned' });
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toHaveAccessibleName('Log entry: New podcast');
  await expect(pinned).toHaveCount(0);

  const menuOf = (name: string) => cards.filter({ hasText: name }).getByRole('button', { name: 'Log options' });
  await menuOf('Old book').click();
  await page.getByRole('button', { name: 'Pin to profile' }).click();
  await expect(pinned).toHaveAccessibleName('Log entry: Old book');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toHaveAccessibleName('Log entry: Old book');
  await expect(pinned.getByRole('link', { name: 'learner' })).toBeVisible();

  const search = page.getByPlaceholder(/^Search/).first();
  await search.fill('podcast');
  await expect(cards).toHaveCount(1);
  await expect(pinned).toHaveCount(0);
  await search.fill('');
  await expect(cards).toHaveCount(2);

  await menuOf('Old book').click();
  await page.getByRole('button', { name: 'Unpin from profile' }).click();
  await expect(pinned).toHaveCount(0);
  await expect(cards.first()).toHaveAccessibleName('Log entry: New podcast');
});

test('shows a new log in the activity of Home', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 20, description: 'First podcast' });
  await addLog(request, { type: 'audio', time: 20, description: 'No day', unknownDate: true });
  await page.goto('/');
  await expect(page.getByRole('article', { name: 'First podcast' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'No day' })).toHaveCount(0);
});
