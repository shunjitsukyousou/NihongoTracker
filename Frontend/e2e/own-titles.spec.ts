import { expect, test } from './test';

test('adds a title by hand, logs it, changes it, and deletes it', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Create Log' }).first()).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Search media...').fill('手作りの本');
  await page.getByRole('button', { name: 'Add a title by hand' }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Add a title by hand' }) });
  await expect(form.getByLabel('Name')).toHaveValue('手作りの本');
  await form.getByRole('button', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Book' }).click();
  await form.getByLabel('Characters').fill('many');
  await form.getByRole('button', { name: 'Add title' }).click();
  await expect(form.getByRole('alert')).toHaveText('Enter a whole number above 0.');
  await form.getByLabel('Characters').fill('1,000');
  await form.getByLabel('Pages').fill('90');
  await form.getByLabel('Picture for the cover').setInputFiles('public/favicon.png');
  await expect(form.getByRole('img', { name: 'Chosen cover' })).toBeVisible();
  await form.getByLabel('Name').press('Enter');

  await expect(page).toHaveURL(/\/book\/own-/);
  const id = page.url().match(/own-\w+/)![0];
  await expect(page.getByRole('img', { name: '手作りの本' }).first()).toHaveAttribute('src', /^\/api\/uploads\/covers\//);
  await expect(page.getByText('1,000', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'External links' })).toBeHidden();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit title' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('新しい本');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: '新しい本' })).toBeVisible();

  const log = await (await request.post('/api/logs', { data: { type: 'book', mediaId: id, chars: 100 } })).json();
  await page.reload();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete title' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Move or delete the logs of this title first')).toBeVisible();
  await request.delete(`/api/logs/${log._id}`);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete title' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await request.get(`/api/media/book/${id}`)).status()).toBe(404);
});
