import type { Page } from '@playwright/test';
import { addLog, expect, test } from './test';

const momentsOf = (page: Page, year: string) =>
  page.getByRole('region', { name: year }).getByRole('list', { name: 'Moments of' }).getByRole('listitem');

test('tells the story of the languages in order', async ({ page, request }) => {
  await page.goto('/user/learner/story');
  await expect(page.getByText('Your story starts with your first log.')).toBeVisible();

  const vn = { type: 'vn', time: 600, mediaId: 'v1', mediaData: { contentTitleNative: '猫の話' } };
  await addLog(request, { ...vn, date: '2024-03-01T12:00:00.000Z' });
  await addLog(request, { type: 'audio', time: 60, description: 'Podcast', date: '2023-02-01T12:00:00.000Z' });
  const finished = { type: 'vn', mediaId: 'v1', status: 'completed', completedAt: '2024-04-02T12:00:00.000Z' };
  await request.post('/api/users/media/status', { data: finished });
  await page.reload();

  const year = (name: string) => momentsOf(page, name);
  await expect(year('2023')).toHaveText([/First logPodcastFeb 1/]);
  await expect(year('2024')).toHaveText([/Mar 1First log of 2024猫の話/, /Apr 2First Visual Novel finished猫の話/]);
  await expect(page.getByRole('region', { name: '2024' }).getByText('Mar: 10 h')).toBeAttached();
  await expect(page).toHaveTitle(/learner's story/);
  await page.getByRole('link', { name: '猫の話' }).last().click();
  await expect(page).toHaveURL(/\/vn\/v1/);
});

test('adds, changes, and deletes an own moment', async ({ page, request }) => {
  await addLog(request, {
    type: 'vn', time: 6000, mediaId: 'v1', mediaData: { contentTitleNative: '猫の話' }, date: '2024-03-01T12:00:00.000Z',
  });
  await page.goto('/user/learner/story');
  const items = momentsOf(page, '2024');
  await expect(items).toHaveText([/First log/, /100 hours of immersionMar 1/, /100 hours in one title猫の話/]);
  await expect(page.getByTitle('Level 10: Mar 1, 2024')).toBeVisible();

  await page.getByRole('button', { name: 'Add a moment' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'What happened' });
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Write what happened')).toBeVisible();
  await form.getByLabel('What happened').fill('Passed the N1');
  await form.getByLabel('Day').fill('2024-07-07');
  await form.getByRole('button', { name: 'Choose a title' }).click();
  await page.getByRole('button', { name: /猫の話/ }).click();
  await expect(form.getByText('猫の話')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(items.last()).toHaveText(/Passed the N1猫の話Jul 7/);

  await items.last().getByRole('button', { name: 'Actions for this moment' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByLabel('What happened').fill('Passed the N2');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(items.last()).toHaveText(/Passed the N2/);

  await items.last().getByRole('button', { name: 'Actions for this moment' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Passed the N2')).toHaveCount(0);
});
