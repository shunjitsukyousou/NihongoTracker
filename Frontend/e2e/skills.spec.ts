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
