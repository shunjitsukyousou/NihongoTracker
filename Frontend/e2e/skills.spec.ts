import { expect, test } from './test';

test('marks what the user knows in a field', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('button', { name: 'Topics below Math' }).click();
  await page.getByRole('link', { name: 'Calculus', exact: true }).click();
  await page.getByRole('link', { name: 'Mark what you know' }).click();
  await expect(page.getByRole('heading', { name: 'What do you know?' })).toBeVisible();

  const chain = page.getByRole('button', { name: 'Chain rule', exact: true });
  const limits = page.getByRole('button', { name: 'Limits of functions', exact: true });
  await expect(page.getByText(/^0 of \d+ known$/)).toBeVisible();
  await chain.click();
  await expect(chain).toHaveAttribute('aria-pressed', 'true');
  await expect(limits).toHaveAttribute('aria-pressed', 'true');
  await limits.click();
  await expect(limits).toHaveAttribute('aria-pressed', 'false');
  await expect(chain).toHaveAttribute('aria-pressed', 'true');
  await chain.click();
  await expect(page.getByText(/^0 of \d+ known$/)).toBeVisible();
});

test('shows and changes what a skill needs', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('chain rule');
  await page.getByRole('link', { name: 'Chain rule', exact: true }).click();
  const needs = page.getByRole('region', { name: 'Needs' });
  await expect(needs.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'I know this' }).click();
  await expect(needs.getByRole('img', { name: 'Known' })).toHaveCount(2);

  // A need of another field, and what it says about the mark above it.
  await needs.getByRole('link', { name: 'Composition of functions' }).click();
  await expect(page.getByRole('heading', { name: 'Composition of functions' })).toBeVisible();
  await expect(page.getByText('Known through Chain rule')).toBeVisible();
  await page.getByRole('region', { name: 'Opens' }).getByRole('link', { name: 'Chain rule', exact: true }).click();

  await page.getByRole('button', { name: 'Edit needs' }).click();
  const dialog = page.getByRole('dialog');
  // Only the fields with a need are open.
  await expect(dialog.getByRole('button', { name: 'Composition of functions' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Percentages' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Topics below Algebra', exact: true }).click();
  await dialog.getByRole('button', { name: 'Percentages' }).click();
  await dialog.getByRole('searchbox').fill('chain rule');
  await expect(dialog.getByRole('button', { name: 'Chain rule', exact: false }).first()).toBeDisabled();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(needs.getByRole('listitem')).toHaveCount(3);
  await page.reload();
  await expect(needs.getByRole('link', { name: 'Percentages' })).toBeVisible();
});

test('follows a target to the next skill', async ({ page }) => {
  await page.goto('/stem');
  const next = page.getByRole('region', { name: 'Next skills' });
  await expect(next.getByText('Choose a skill or a field that you want to reach')).toBeVisible();
  await next.getByRole('button', { name: 'Targets' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('chain rule');
  await dialog.getByRole('button', { name: 'Chain rule Math › Calculus' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(next.getByText('0 of 20 skills')).toBeVisible();
  const ready = next.getByRole('region', { name: 'Ready' });
  const first = ready.getByRole('listitem').first();
  const name = await first.getByRole('link').innerText();
  await first.getByRole('button', { name: 'I know this' }).click();
  await expect(ready.getByRole('link', { name, exact: true })).toHaveCount(0);
  await expect(next.getByText('1 of 20 skills')).toBeVisible();

  // The page of the target has its state, and the mark of the user reaches it.
  await next.getByRole('link', { name: 'Chain rule', exact: true }).click();
  await expect(page.getByText('Not started')).toBeVisible();
  const target = page.getByRole('button', { name: 'Target', exact: true });
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'I know this' }).click();
  await expect(page.getByText('Solid', { exact: true })).toBeVisible();
  await page.goto('/stem');
  await expect(next.getByText('You reached all your targets')).toBeVisible();

  await next.getByRole('link', { name: 'Chain rule', exact: true }).click();
  await target.click();
  await expect(target).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Next skills' })).toHaveCount(0);
});

test('shows why a skill is not solid', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('chain rule');
  await page.getByRole('link', { name: 'Chain rule', exact: true }).click();
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const row = (name: string, result: string) => ({ where: { text: name }, topics: [id], difficulty: 3, result });
  const answer = await page.request.post('/api/stem/logs', {
    data: { topics: [id], minutes: 20, exercises: [row('a', 'right'), row('b', 'right'), row('c', 'wrong')] },
  });
  expect(answer.ok()).toBe(true);
  await page.getByRole('button', { name: 'Target', exact: true }).click();
  await page.goto('/stem');
  const fix = page.getByRole('region', { name: 'Fix first' });
  await expect(fix.getByText('3 of 5 exercises, right answers on 1 of 2 days, score 66% of 80%')).toBeVisible();
  await expect(fix.getByRole('img', { name: 'Learning' })).toBeVisible();
  await fix.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByRole('dialog').getByText('Chain rule')).toBeVisible();
});
