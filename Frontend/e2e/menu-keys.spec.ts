import { addLog, expect, test } from './test';

test('chooses in a list of a dialog with the keyboard', async ({ page }) => {
  await page.goto('/user/learner/goals');
  await page.getByRole('region', { name: 'STEM goals' }).getByRole('button', { name: 'Goal', exact: true }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'New STEM goal' }) });
  const period = form.getByRole('button', { name: 'Period', exact: true });
  const list = page.getByRole('listbox');
  const option = (name: string) => page.getByRole('option', { name, exact: true });

  await period.focus();
  await page.keyboard.press('ArrowDown');
  await expect(option('Each day')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(option('Until a date')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(option('Each day')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(option('Each week')).toBeFocused();
  await page.keyboard.type('unt');
  await expect(option('Until a date')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(list).toHaveCount(0);
  await expect(period).toBeFocused();
  await expect(period).toHaveText('Each week');

  // The list opens on the current choice. Escape keeps it, and closes only the list.
  await page.keyboard.press('Enter');
  await expect(option('Each week')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(form).toBeVisible();
  await expect(period).toBeFocused();
  await expect(period).toHaveText('Each week');

  // Tab leaves the list for the next field.
  await page.keyboard.press('ArrowDown');
  await expect(option('Each week')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list).toHaveCount(0);
  await expect(period).not.toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(period).toBeFocused();
});

test('ticks more than one type with the keyboard', async ({ page, request }) => {
  await addLog(request, {
    type: 'vn',
    mediaId: 'v1',
    mediaData: { contentTitleNative: '長い話' },
    chars: 3000,
    time: 20,
  });
  await page.goto('/user/learner/stats?tab=list');
  const types = page.getByRole('button', { name: 'All Types' });
  await types.focus();
  await page.keyboard.press('ArrowDown');
  const boxes = page.getByRole('checkbox');
  await expect(boxes.first()).toBeFocused();
  await page.keyboard.press('Space');
  await expect(boxes.first()).not.toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(boxes.nth(1)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(boxes.nth(1)).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(boxes).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^\d+ Types$/ })).toBeFocused();
});

test('uses the menus of the profile with the keyboard', async ({ page, request }) => {
  await addLog(request, { type: 'reading', description: '本', time: 30, chars: 5000 });
  await page.goto('/user/learner');
  await page.getByRole('button', { name: 'Filters' }).click();
  const sort = page.getByRole('button', { name: /^Sort:/ });
  const newest = page.getByRole('button', { name: 'Newest First' });

  await sort.focus();
  await page.keyboard.press('Escape');
  await expect(newest).toBeHidden();
  await expect(sort).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Date', exact: true })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Oldest First' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(newest).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(sort).not.toContainText('Date');

  await page.getByRole('button', { name: 'Log options' }).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  const remove = page.getByRole('button', { name: 'Delete', exact: true }).first();
  await expect(remove).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(remove).toBeHidden();
});

test('keeps the place on Wrapped while another month loads', async ({ page, request }) => {
  const year = new Date().getFullYear() - 1;
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date: `${year}-03-10T12:00:00.000Z` });
  await page.goto(`/user/learner/wrapped?year=${year}`);
  const month = page.getByRole('button', { name: 'Month', exact: true });
  await expect(month).toHaveText('Whole year');
  // A slow answer shows the page while it loads.
  let answer = () => {};
  const waits = new Promise<void>((resolve) => (answer = resolve));
  await page.route(/wrapped.*month=3/, async (route) => {
    await waits;
    await route.continue();
  });

  await month.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('mar');
  await page.keyboard.press('Enter');
  await expect(month).toHaveText('March');
  await expect(month).toBeFocused();
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download' })).toBeDisabled();
  answer();
  await expect(page.getByRole('article')).toContainText('March');
  await expect(month).toBeFocused();
});
