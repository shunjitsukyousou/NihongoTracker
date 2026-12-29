import { expect, test } from './test';

test('reaches each goal with dates, also an inactive one', async ({ page, request }) => {
  const year = new Date().getFullYear();
  for (const totalTarget of [1000, 2000, 3000, 4000, 5000]) {
    const goal = { type: 'chars', totalTarget, startDate: `${year}-01-01`, targetDate: `${year + 1}-12-31`, isActive: totalTarget !== 5000 };
    const answer = await request.post('/api/goals/long-term', { data: goal });
    expect(answer.ok(), await answer.text()).toBe(true);
  }
  await page.goto('/user/learner/goals');
  const cards = page.getByRole('heading', { name: /characters Characters Goal$/ });
  await expect(cards).toHaveCount(3);
  await page.getByRole('button', { name: 'View all 4 goals' }).click();
  await expect(cards).toHaveCount(4);

  const inactive = page.getByRole('region', { name: 'Inactive goals' });
  await expect(inactive.getByRole('listitem')).toHaveCount(1);
  await inactive.getByRole('button', { name: /^Options for the goal/ }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit Goal' }) });
  await form.getByRole('checkbox', { name: 'Active Goal' }).check();
  await form.getByRole('button', { name: 'Save Changes' }).click();
  await expect(inactive).toHaveCount(0);
  await expect(cards).toHaveCount(5);
});
