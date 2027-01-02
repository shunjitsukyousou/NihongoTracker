import { expect, test } from './test';

test('changes the screenshot key in the keybindings', async ({ page }) => {
  const settings = { key: 'Ctrl+F10' as string | null, isSupported: true, isTaken: false };
  await page.route('**/api/programs/status', (route) => route.fulfill({ json: { tracking: true, canPick: false } }));
  // Only Windows has the key, so the server of the test only checks the new one.
  await page.route('**/api/programs/screenshot-key', async (route) => {
    if (route.request().method() !== 'PUT') return route.fulfill({ json: settings });
    const answer = await route.fetch();
    if (answer.ok()) settings.key = route.request().postDataJSON().key;
    return route.fulfill({ response: answer });
  });
  await page.goto('/settings?tab=keybindings');
  const button = (key: string) => page.getByRole('button', { name: `Change the screenshot key, now ${key}`, exact: true });
  await button('Ctrl+F10').click();
  await page.keyboard.press('x');
  await expect(page.getByText('Use this key with Ctrl, Alt, or Shift')).toBeVisible();
  let now = 'Ctrl+F10';
  for (const key of ['F9', 'Shift+S', 'PrintScreen', 'Alt+Semicolon', 'Ctrl+Shift+PageUp']) {
    await button(now).click();
    await page.keyboard.press(key.replace('Ctrl', 'Control'));
    await expect(button(key)).toBeVisible();
    now = key;
  }
  await page.getByRole('button', { name: 'Turn off the screenshot key' }).click();
  await expect(button('off')).toBeVisible();
});

test('shows, blurs, and deletes the pictures of a title', async ({ page }) => {
  const pictures = [{ name: '2026-12-26-200000-000.jpg', at: '2026-12-26T20:00:00.000Z' }];
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/api/game-pictures/**', async (route) => {
    if (route.request().method() === 'DELETE') {
      pictures.length = 0;
      return route.fulfill({ status: 204 });
    }
    return route.request().url().endsWith('.jpg')
      ? route.fulfill({ contentType: 'image/png', body: pixel })
      : route.fulfill({ json: pictures });
  });
  const answer = await page.request.post('/api/own-titles', { data: { type: 'vn', name: '空の詩' } });
  const { contentId } = await answer.json();
  // Only a source of titles marks a title as adult, and the test has no internet.
  await page.route(new RegExp(`/api/media/vn/${contentId}(\\?|$)`), async (route) => {
    const media = await (await route.fetch()).json();
    await route.fulfill({ json: { ...media, isAdult: true } });
  });
  await page.goto(`/vn/${contentId}`);
  const gallery = page.getByRole('region', { name: 'My pictures' });
  await expect(gallery.locator('img')).toHaveClass(/blur-md/);
  await gallery.getByRole('button', { name: /^Open the picture/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').filter({ hasText: 'It cannot come back' }).getByRole('button', { name: 'Delete' }).click();
  await expect(gallery).toHaveCount(0);
});
