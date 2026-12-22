import { expect, test } from './test';

const media = (contentId: string, title: string, more = {}) => ({ contentId, type: 'video', title: { contentTitleNative: title }, ...more });

test('keeps the videos of a playlist that fail', async ({ page, request }) => {
  const channel = media('UCchannel', 'Channel');
  const names = ['First video', 'Second video', 'Third video'];
  const videos = names.map((name, index) => ({ video: media(`video${index}`, name, { episodeDuration: 10 }), channel }));
  await page.route('**/api/media/youtube/playlist**', (route) =>
    route.fulfill({ json: { playlistTitle: 'My playlist', truncated: false, videos } }));
  let isBroken = true;
  await page.route('**/api/logs', (route) =>
    isBroken && route.request().postDataJSON()?.description === 'Second video'
      ? route.fulfill({ status: 500, json: { code: 'common.internal', message: 'Broken' } })
      : route.continue());

  // The animation after a log covers the page.
  await page.addLocatorHandler(page.getByRole('button', { name: 'Mute sounds' }), async () => {
    await page.mouse.click(5, 5);
  });
  await page.goto('/log');
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  await page.getByPlaceholder('https://youtube.com').fill('https://www.youtube.com/playlist?list=PL123');
  await page.getByRole('button', { name: 'Log 3 videos' }).click();

  await expect(page.getByText('Logged 2 of 3 playlist videos. The others stay in the list.')).toBeVisible();
  const list = page.getByRole('dialog').filter({ hasText: 'My playlist' });
  await expect(list.getByText('Second video')).toBeVisible();
  await expect(list.getByText('First video')).toHaveCount(0);

  await list.getByRole('button', { name: 'Log 1 video' }).click();
  await expect(page.getByText('No videos were logged. Try again.')).toBeVisible();
  isBroken = false;
  await list.getByRole('button', { name: 'Log 1 video' }).click();
  await expect(list).toHaveCount(0);

  const logs = await (await request.get('/api/users/learner/logs?limit=0')).json();
  expect(logs.map((log: { description: string }) => log.description).sort()).toEqual([...names].sort());
  expect(new Set(logs.map((log: { playlistBatchId: string }) => log.playlistBatchId)).size).toBe(1);
});
