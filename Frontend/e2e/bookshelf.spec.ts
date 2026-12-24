import { addLog, expect, test } from './test';

test('puts the finished titles on a shelf, thicker for a longer one', async ({ page, request }) => {
  const image = 'https://cover.test/dark.svg';
  await page.route('**/api/media/utils/avgcolor*', (route) => route.fulfill({ json: { value: [20, 40, 90, 255] } }));
  const add = async (mediaId: string, title: string, chars: number, status?: string, contentImage?: string) => {
    await addLog(request, { type: 'vn', time: 60, chars, mediaId, mediaData: { contentTitleNative: title, contentImage } });
    if (status) await request.post('/api/users/media/status', { data: { type: 'vn', mediaId, status } });
  };
  await add('short', '短い話', 20_000, 'completed', image);
  await add('long', '長い物語', 900_000, 'completed');
  await add('open', '途中の本', 50_000);

  await page.goto('/user/learner/list');
  await expect(page.getByText('途中の本').first()).toBeVisible();
  await page.getByRole('button', { name: 'Bookshelf' }).click();
  await expect(page).toHaveURL(/view=shelf/);
  const short = page.getByRole('link', { name: '短い話' });
  const long = page.getByRole('link', { name: '長い物語' });
  await expect(short).toHaveCSS('background-color', 'rgb(20, 40, 90)');
  await expect(short).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.getByText('途中の本')).toHaveCount(0);
  expect((await long.boundingBox())!.width).toBeGreaterThan((await short.boundingBox())!.width);

  await page.reload();
  await long.click();
  await expect(page).toHaveURL(/\/vn\/long\/learner/);
});
