import { addLog, expect, test } from './test';

test('watches a finished title again', async ({ page, request }) => {
  const watch = (episodes: number) => addLog(request, {
    type: 'anime', episodes, mediaId: '7', mediaData: { contentTitleNative: '猫の話', episodes: 12 },
  });
  await watch(12);
  await page.goto('/anime/7/learner');
  const repeats = page.getByRole('region', { name: 'Repeats' });
  await expect(repeats).toContainText('Rewatched 0 times');
  await repeats.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('button', { name: 'Rewatching', pressed: true })).toBeVisible();
  await expect(page.getByText('0 / 12 episodes')).toBeVisible();

  await repeats.getByRole('button', { name: 'Cancel rewatch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel rewatch' }).click();
  await repeats.getByRole('button', { name: 'Start again' }).click();
  await expect(repeats.getByRole('button', { name: 'Cancel rewatch' })).toBeVisible();

  await watch(5);
  await page.reload();
  await expect(page.getByText('5 / 12 episodes')).toBeVisible();
  await watch(7);
  await page.reload();
  await expect(repeats).toContainText('Rewatched 1 time');
  await expect(repeats.getByRole('list', { name: 'Finished on' }).getByRole('listitem')).toHaveCount(2);

  await repeats.getByRole('button', { name: 'Change the count' }).click();
  const form = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Change the count' }) });
  await form.getByRole('textbox').fill('0');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toContainText('Enter a whole number from 1 to 999.');
  await form.getByRole('textbox').fill('3');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(repeats).toContainText('Rewatched 3 times');
  await page.reload();
  const both = page.getByRole('region', { name: 'First watch and rewatch' });
  await expect(both.getByRole('row', { name: 'Time' })).toContainText('4.8 h');
  await expect(both.getByRole('columnheader')).toHaveText(['First watch', 'Rewatch 1']);
  await expect(both).toContainText('2 rewatches from before the app have no logs.');
});
