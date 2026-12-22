import { expect, test } from './test';

test('creates, edits, and selects a tag', async ({ page }) => {
  await page.goto('/settings?tab=preferences');
  await page.getByRole('button', { name: 'Create Tag' }).click();
  let form = page.getByRole('dialog').filter({ hasText: 'Create New Tag' });
  await form.getByPlaceholder('e.g., Study, Fun, Practice').fill('Study');
  await form.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'Edit tag' }).click();
  form = page.getByRole('dialog').filter({ hasText: 'Edit Tag' });
  await form.getByPlaceholder('e.g., Study, Fun, Practice').fill('Practice');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Practice', { exact: true })).toBeVisible();

  // The log form contains the same tag form, and saving a tag does not send the log.
  await page.goto('/log');
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create new tag' }).click();
  form = page.getByRole('dialog').filter({ hasText: 'Create New Tag' });
  await form.getByPlaceholder('e.g., Study, Fun, Practice').fill('Fun');
  await form.getByRole('button', { name: 'Create & Add' }).click();
  await expect(page.getByText('1 selected')).toBeVisible();
  await expect(page).toHaveURL(/\/log$/);
});
