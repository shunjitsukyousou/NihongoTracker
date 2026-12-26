import { expect, test } from './test';

test('saves a key and never shows it again', async ({ page }) => {
  await page.goto('/settings?tab=computer');
  const books = page.getByRole('region', { name: 'Google Books' });
  const key = books.getByLabel('API key', { exact: true });
  await books.getByRole('button', { name: 'Test Google Books' }).click();
  await expect(books.getByRole('status')).toHaveText('Enter a key first.');
  await key.fill('a b');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(books.getByRole('alert')).toContainText('has a space');
  await key.fill('my-key');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Restart the app to use the changes.')).toBeVisible();
  await expect(key).toHaveValue('');
  await expect(key).toHaveAttribute('placeholder', 'Saved');

  await page.reload();
  await expect(key).toHaveAttribute('placeholder', 'Saved');
  await books.getByRole('button', { name: 'Remove API key' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(key).toHaveAttribute('placeholder', '');
  await expect(page.getByText('Restart the app to use the changes.')).toHaveCount(0);

  // The tests set this address in the environment.
  await expect(page.getByRole('region', { name: 'AnkiConnect' }).getByLabel('Address')).toBeDisabled();
});

test('plans the move of the data folder', async ({ page }) => {
  const folder = '/new';
  let next: string | null = null;
  const dataFolder = () => ({ current: '/old', default: '/old', isFixed: false, next, copies: false, problem: null, canPick: false });
  await page.route('**/api/settings-file', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ json: { ...(await answer.json()), dataFolder: dataFolder() } });
  });
  await page.route('**/api/settings-file/data-folder', async (route) => {
    const choice = route.request().postDataJSON();
    if (choice.use || choice.folder === null) next = choice.folder;
    const settings = await (await page.request.get('/api/settings-file')).json();
    await route.fulfill({ json: { ...settings, dataFolder: dataFolder(), hasData: choice.use || !choice.folder ? null : choice.folder } });
  });
  await page.goto('/settings?tab=computer');
  await page.getByLabel('Move the data to another folder').fill(folder);
  await page.getByRole('button', { name: 'Move data' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Use that data' }).click();
  await expect(page.getByText(`The next start uses the data in ${folder}.`)).toBeVisible();
  await page.getByRole('button', { name: 'Stay in this folder' }).click();
  await expect(page.getByLabel('Move the data to another folder')).toBeVisible();
});
