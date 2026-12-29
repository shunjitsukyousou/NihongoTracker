import { expect, test } from './test';

test('edits a weekly goal above the limit of one day', async ({ page, request }) => {
  const answer = await request.post('/api/goals/daily', { data: { type: 'chars', target: 150_000, cadence: 'weekly' } });
  expect(answer.ok(), await answer.text()).toBe(true);
  await page.goto('/user/learner/goals');
  await page.getByRole('button', { name: 'Manage Goals' }).first().click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Manage Goals' }) });
  await form.locator('button:has(.lucide-pencil)').click();
  const target = form.getByRole('spinbutton', { name: 'Target' });
  await target.fill('');
  await expect(target).toHaveValue('');
  await target.fill('160000');
  await form.locator('button:has(.lucide-save)').click();
  await expect(form).toContainText('Target: 160,000 characters');
});
