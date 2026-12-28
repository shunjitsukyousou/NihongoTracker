import { addLog, expect, test } from './test';

test('shows the new info of a title before the save', async ({ page, request }) => {
  await addLog(request, {
    type: 'anime', episodes: 12, mediaId: '1',
    mediaData: { contentTitleNative: '猫物語', contentImage: '/favicon.png', episodes: 12 },
  });
  await page.goto('/anime/1/learner');
  const open = async () => {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Update info' }).click();
  };
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Update info' }) });

  // The tests have no internet, so the source does not answer.
  await open();
  await expect(dialog.getByText('A media source did not answer. Try again later.')).toBeVisible();

  let saved = 0;
  let answer: object = {
    found: true, status: 'in_progress', characters: null,
    changes: [
      { field: 'contentImage', old: '/favicon.png', new: '/favicon.png?new' },
      { field: 'episodes', old: 12, new: 24 },
      { field: 'genres', old: null, new: ['Drama'] },
    ],
  };
  await page.route('**/api/media/anime/1/update', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: answer });
    saved += 1;
    return route.fulfill({ status: 204 });
  });
  await dialog.getByRole('button', { name: /try again|retry/i }).click();
  await expect(dialog.getByRole('row', { name: 'Episodes 12 24' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'New cover' })).toBeVisible();
  await expect(dialog.getByText('The new length opens this title again.')).toBeVisible();
  expect(saved).toBe(0);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Title updated')).toBeVisible();
  expect(saved).toBe(1);

  answer = { found: true, status: null, characters: null, changes: [] };
  await open();
  await expect(dialog.getByText('The saved info is up to date.')).toBeVisible();
  await dialog.locator('.modal-action').getByRole('button', { name: 'Close' }).click();
  answer = { found: false, status: null, characters: null, changes: [] };
  await open();
  await expect(dialog.getByText('The app keeps the saved info.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save' })).toHaveCount(0);
});
