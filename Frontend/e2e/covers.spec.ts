import { addLog, expect, test } from './test';

test('replaces a cover and goes back to the original one', async ({ page, request }) => {
  await addLog(request, {
    type: 'book', pages: 10, mediaId: 'b1',
    mediaData: { contentTitleNative: '猫の本', contentImage: '/favicon.png' },
  });
  await page.goto('/book/b1/learner');
  const cover = page.getByRole('img', { name: '猫の本' }).first();
  await expect(cover).toHaveAttribute('src', '/favicon.png');

  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2000, height: 3000 });
    canvas.getContext('2d')!.fillRect(0, 0, 2000, 3000);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Change cover' }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Cover' }) });
  const file = dialog.getByLabel('Picture for the cover');
  await file.setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('text') });
  await expect(dialog.getByRole('alert')).toContainText('The app cannot read this photo.');
  await file.setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  const shown = dialog.getByRole('img', { name: 'Current cover' });
  await expect(shown).toHaveAttribute('src', /^\/api\/uploads\/covers\//);
  await expect.poll(() => shown.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(816);

  const own = (await shown.getAttribute('src'))!;
  await dialog.getByRole('checkbox', { name: 'This picture is adult content' }).check();
  await expect.poll(async () => (await (await request.get('/api/media/book/b1')).json()).isAdult).toBe(true);
  await page.goto('/');
  await expect(page.locator(`img[src="${own}"]`).first()).toBeVisible();

  await page.goto('/book/b1/learner');
  await expect(cover).toHaveAttribute('src', own);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Change cover' }).click();
  await dialog.getByRole('button', { name: 'Use the original cover' }).click();
  await expect(cover).toHaveAttribute('src', '/favicon.png');
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
});
