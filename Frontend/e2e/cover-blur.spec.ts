import { addLog, expect, test } from './test';

const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

test('follows the setting for the covers for adults on each page', async ({ page, request }) => {
  const mediaData = { contentTitleNative: '大人の話', contentImage: IMAGE, episodes: 12, isAdult: true };
  await addLog(request, { type: 'anime', mediaId: '7', episodes: 1, mediaData });
  const safe = { ...mediaData, contentTitleNative: '猫の話', isAdult: false };
  await addLog(request, { type: 'anime', mediaId: '8', episodes: 1, mediaData: safe });
  const entries = ['7', '8'].map((mediaId) => ({ mediaType: 'anime', mediaId }));
  const made = await request.post('/api/lists', { data: { title: 'Mine', entries } });
  expect(made.ok(), await made.text()).toBe(true);
  const list = await made.json();
  const inTenDays = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  for (const mediaId of ['7', '8']) {
    const plan = await request.post('/api/goals/forecasts', { data: { mediaId, mediaType: 'anime', targetDate: inTenDays } });
    expect(plan.ok(), await plan.text()).toBe(true);
  }

  const pages = [
    '/user/learner/lists',
    `/lists/${list._id ?? list.list?._id}`,
    '/user/learner/goals',
    '/user/learner/stats?tab=timeline',
  ];
  const covers = page.locator(`img[src="${IMAGE}"]`);
  for (const path of pages) {
    await page.goto(path);
    await expect(covers, path).toHaveCount(2);
    await expect(page.locator(`img[src="${IMAGE}"].blur-sm`), path).toHaveCount(1);
  }

  const form = { blurAdultContent: 'false' };
  const saved = await request.put('/api/users', { multipart: form });
  expect(saved.ok(), await saved.text()).toBe(true);
  for (const path of pages) {
    await page.goto(path);
    await expect(covers, path).toHaveCount(2);
    await expect(page.locator('img.blur-sm'), path).toHaveCount(0);
  }
});
