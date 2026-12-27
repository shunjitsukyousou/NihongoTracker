import { expect, test } from './test';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('saves a line with a picture, changes it, and deletes it', async ({ page, request }) => {
  const answer = await request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } });
  const { contentId } = await answer.json();
  await page.goto(`/vn/${contentId}`);
  const lines = page.getByRole('region', { name: 'Saved lines' });
  await lines.getByRole('button', { name: 'Save a line' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Save a line' });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form.getByText('Write the line')).toBeVisible();
  await form.getByLabel('Line').fill('空が青い。');
  await form.getByLabel('Note').fill('First day');
  await form.getByLabel('Add a file').setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(form.getByRole('button', { name: /^Picture of/ })).toHaveAttribute('aria-pressed', 'true');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(lines.getByText('空が青い。')).toBeVisible();
  await expect(lines.getByText('First day')).toBeVisible();
  await expect(lines.locator('img')).toBeVisible();

  const pictures = page.getByRole('region', { name: 'My pictures' });
  await pictures.getByRole('button', { name: /^Open the picture/ }).click();
  await page.getByRole('button', { name: 'Save a line with it' }).click();
  await form.getByLabel('Line').fill('海が見える。');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(lines.getByRole('listitem')).toHaveCount(2);
  await expect(lines.locator('img')).toHaveCount(2);

  const first = lines.getByRole('listitem').filter({ hasText: '空が青い。' });
  await first.getByRole('button', { name: 'Actions for this line' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog').filter({ hasText: 'Edit line' });
  await edit.getByLabel('Note').fill('');
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(lines.getByText('First day')).toHaveCount(0);

  await first.getByRole('button', { name: 'Actions for this line' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').filter({ hasText: 'Delete this line?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(lines.getByRole('listitem')).toHaveCount(1);
});

test('takes a line from the texthooker', async ({ page, request }) => {
  const { contentId } = await (await request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } })).json();
  await page.route('**/api/saved-lines/title/vn/*/texthooker', (route) =>
    route.fulfill({ json: [{ id: 'b', text: '海が見える。' }, { id: 'a', text: '空が青い。' }] }));
  await page.goto(`/vn/${contentId}`);
  await page.getByRole('region', { name: 'Saved lines' }).getByRole('button', { name: 'Save a line' }).click();
  await page.getByRole('button', { name: 'From the texthooker' }).click();
  await page.getByLabel('Search the lines of the texthooker').fill('空');
  await expect(page.getByRole('button', { name: '海が見える。' })).toHaveCount(0);
  await page.getByRole('button', { name: '空が青い。' }).click();
  await expect(page.getByRole('textbox', { name: /^Line/ })).toHaveValue('空が青い。');
});
