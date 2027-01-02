import { addLog, expect, test } from './test';

test('shows the day under the pointer and all its logs after a press', async ({ page, request }) => {
  await addLog(request, { type: 'anime', mediaId: '1', episodes: 2, mediaData: { contentTitleNative: '海辺' } });
  await addLog(request, { type: 'anki', time: 22, description: 'Anki reviews' });
  await addLog(request, { type: 'book', time: 30, pages: 9, mediaTitle: '朝花夕拾', description: '朝花夕拾', language: 'zh' });
  const topics = await (await request.get('/api/stem/topics')).json();
  const biology = topics.find(({ name }: { name: string }) => name === 'Biology')._id;
  await request.post('/api/stem/logs', { data: { topics: [biology], minutes: 20, date: new Date().toISOString() } });

  await page.goto('/user/learner');
  const today = page.getByRole('button', { name: /\(today\)/ });
  await expect(today).toHaveAccessibleName(/2 h$/);
  await today.hover();
  const preview = page.getByTestId('day-preview');
  await expect(preview).toContainText('Japanese1 h 10 min');
  await expect(preview).toContainText('Chinese30 min');
  await expect(preview).toContainText('STEM20 min');
  await expect(preview).not.toContainText('海辺');

  await today.click();
  const card = page.getByRole('region', { name: /\(today\)$/ });
  await expect(preview).toHaveCount(0);
  await expect(card).toContainText('2 h2 episodes · 9 pages');
  await expect(card.getByRole('region', { name: 'Japanese' })).toContainText('海辺Anime · 2 episodes48 min');
  await expect(card.getByRole('region', { name: 'Japanese' })).toContainText('Anki reviewsAnki22 min');
  await expect(card.getByRole('region', { name: 'Chinese' })).toContainText('朝花夕拾Book · 9 pages30 min');
  await expect(card.getByRole('region', { name: 'STEM' })).toContainText('Biology');
  await page.keyboard.press('Escape');
  const activity = page.getByRole('region', { name: 'Activity', exact: true });
  await expect(activity.getByRole('region', { name: 'Today' })).toContainText('Today2 episodes · 9 pages · 2 h');
  await expect(card).toHaveCount(0);
  await expect(today).toBeFocused();

  // The arrow keys move to another day, and a press outside closes its card.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Nothing logged on this day')).toBeVisible();
  await page.getByRole('heading', { name: 'Activity', exact: true }).click();
  await expect(page.getByText('Nothing logged on this day')).toHaveCount(0);

  await today.click();
  await card.getByRole('link', { name: 'Open the Day page' }).click();
  await expect(page).toHaveURL(/\/day\?day=/);
});

test('groups the activity by day and hides a part of the profile', async ({ page, request }) => {
  await addLog(request, { type: 'audio', time: 20, description: 'New podcast' });
  await addLog(request, { type: 'audio', time: 40, description: 'Old podcast', date: new Date(Date.now() - 86_400_000).toISOString() });
  await page.goto('/user/learner');
  const activity = page.getByRole('region', { name: 'Activity', exact: true });
  await expect(activity.getByRole('region', { name: 'Today' })).toContainText('Today20 min');
  await expect(activity.getByRole('region', { name: 'Yesterday' })).toContainText('Old podcast');
  await expect(page.getByRole('heading', { name: 'Goals' })).toBeVisible();

  await page.goto('/settings');
  const saved = page.waitForResponse((answer) => answer.url().endsWith('/profile-layout'));
  await page.getByRole('button', { name: 'Hide Goals' }).click();
  expect((await saved).ok()).toBe(true);
  await page.goto('/user/learner');
  await expect(page.getByRole('heading', { name: 'Achievements' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Goals' })).toHaveCount(0);
});

test('shows a log in the same form on Home and on the profile', async ({ page, request }) => {
  await addLog(request, {
    type: 'vn', mediaId: 'v1', time: 32, chars: 8341, description: '鏡(あなた)', mediaData: { contentTitleNative: '死月妖花' },
  });
  const activity = page.getByRole('region', { name: 'Activity', exact: true });
  const row = activity.getByRole('article', { name: '死月妖花' });
  const texts: string[] = [];
  for (const path of ['/user/learner', '/']) {
    await page.goto(path);
    await expect(row).toContainText('8,341 characters');
    await expect(row).toContainText('鏡(あなた)');
    texts.push(await row.innerText());
  }
  expect(texts[1]).toBe(texts[0]);

  // The menu of a log works on Home too.
  await row.getByRole('button', { name: 'Log options' }).click();
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(activity).toContainText('Nothing logged yet');
});
