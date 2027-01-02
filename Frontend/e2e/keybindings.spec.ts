import { expect, test } from './test';

test('opens the log forms with shortcuts, and changes a shortcut', async ({ page }) => {
  await page.goto('/settings?tab=keybindings');
  await expect(page.getByRole('heading', { name: 'Keybindings' })).toBeVisible();
  await page.keyboard.press('Control+Shift+A');
  await expect(page).toHaveURL(/\/log$/);
  await page.keyboard.press('Control+Shift+S');
  await expect(page).toHaveURL(/\/stem\/log$/);

  await page.goto('/settings?tab=keybindings');
  await page.getByRole('button', { name: 'Change the shortcut of New STEM log' }).click();
  await page.keyboard.press('Control+Shift+A');
  await expect(page.getByRole('alert')).toContainText('already the shortcut of "New language log"');
  await page.keyboard.press('Alt+M');
  await expect(page.getByRole('button', { name: 'New STEM log, now Alt+M' })).toBeVisible();
  await expect(page).toHaveURL(/tab=keybindings/);

  await page.reload();
  await page.getByRole('heading', { name: 'Keybindings' }).waitFor();
  await page.keyboard.press('Control+Shift+S');
  await expect(page).toHaveURL(/tab=keybindings/);
  await page.keyboard.press('Alt+M');
  await expect(page).toHaveURL(/\/stem\/log$/);

  await page.goto('/settings?tab=keybindings');
  await page.getByRole('button', { name: 'Reset the shortcut of New STEM log' }).click();
  await page.keyboard.press('Control+Shift+S');
  await expect(page).toHaveURL(/\/stem\/log$/);
});

test('takes a letter with Shift as a shortcut, which a field still types', async ({ page }) => {
  await page.goto('/settings?tab=keybindings');
  await page.getByRole('button', { name: 'Change the shortcut of Search' }).click();
  await page.keyboard.press('x');
  await expect(page.getByRole('alert')).toHaveText('Use this key with Ctrl, Alt, or Shift');
  await page.keyboard.press('Shift+X');
  await expect(page.getByRole('button', { name: 'Search, now Shift+X' })).toBeVisible();
  await page.keyboard.press('Shift+X');
  const field = page.getByRole('dialog').getByRole('textbox').or(page.getByRole('dialog').getByRole('combobox')).first();
  await expect(field).toBeFocused();
  await page.keyboard.press('Shift+X');
  await expect(field).toHaveValue('X');
});
