import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './test';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Two books with wrong exercises of some days ago. The first book is more overdue. */
async function addWrong(request: APIRequestContext) {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id;
  const add = async (title: string, days: number, numbers: number[]) => {
    const book = await (await request.post('/api/stem/resources', { data: { title, kind: 'textbook', level: 3 } })).json();
    const { sections } = await (
      await request.post(`/api/stem/resources/${book._id}/sections/bulk`, { data: { text: 'Limits' } })
    ).json();
    const exercises = numbers.map((number) => ({
      where: { sectionId: sections[0]._id, number }, topics: [topic], difficulty: 3, result: 'wrong', note: `Note ${number}`,
    }));
    const log = { resourceId: book._id, sections: [sections[0]._id], date: daysAgo(days), exercises };
    expect((await request.post('/api/stem/logs', { data: log })).ok()).toBe(true);
    return book._id as string;
  };
  return { calculus: await add('Calculus', 5, [1, 2, 3]), physics: await add('Physics', 2, [7]) };
}

test('reviews exercises, takes answers back, and shows the end', async ({ page, request }) => {
  await addWrong(request);
  await page.goto('/stem');
  await expect(page.getByRole('region', { name: 'Reviews due' })).toContainText('4');
  await page.getByRole('region', { name: 'Reviews due' }).getByRole('link', { name: 'Start' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Calculus' })).toContainText('3 due · oldest: 4 days late');
  await page.getByRole('button', { name: 'Start all' }).click();

  const review = page.getByRole('article', { name: 'Review' });
  const title = review.getByRole('heading');
  await expect(title).toHaveText('Exercise 1');
  await expect(review).toContainText('Note 1');
  // The time can change before the answer.
  await review.getByRole('button', { name: /^Time:/ }).click();
  await review.getByRole('textbox', { name: 'Minutes' }).fill('3');
  await review.getByRole('textbox', { name: 'Seconds' }).fill('20');
  await review.getByRole('button', { name: 'Set' }).click();
  await review.getByRole('button', { name: 'Pause' }).click();
  await review.getByRole('button', { name: 'Right' }).click();
  await expect(title).toHaveText('Exercise 2');
  await page.keyboard.press('w');
  await expect(title).toHaveText('Exercise 3');

  // Two answers go back one after another, and the first one keeps its time.
  await page.keyboard.press('z');
  await expect(title).toHaveText('Exercise 2');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(title).toHaveText('Exercise 1');
  await expect(review.getByRole('button', { name: /^Time: 3:2/ })).toBeVisible();
  await expect.poll(async () => (await (await request.get('/api/stem/reviews')).json()).exercises.length).toBe(4);

  await page.keyboard.press('r');
  await expect(title).toHaveText('Exercise 2');

  // A reload keeps the answers, the order, and the undo.
  await page.reload();
  await expect(title).toHaveText('Exercise 2');
  await expect(page.getByText('2 of 4')).toBeVisible();
  await page.keyboard.press('s');
  await expect(title).toHaveText('Exercise 3');
  await review.getByRole('button', { name: 'Edit note' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Note' }).fill('Square it');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(review).toContainText('Square it');
  await review.getByRole('button', { name: 'Retire' }).click();
  await expect(title).toHaveText('Exercise 7');
  await page.keyboard.press('w');
  await expect(title).toHaveText('Exercise 2');
  await page.keyboard.press('r');

  await expect(page.getByRole('heading', { name: 'Reviews done' })).toBeVisible();
  await expect(page.getByText('2 right, 1 wrong')).toBeVisible();
  await expect(page.getByText(/^\+\d+(\.\d+)? XP$/)).toBeVisible();
  await expect(page.getByText('Next: 1 tomorrow')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('No reviews due today')).toBeVisible();
});

test('reviews one resource, and changes the retention', async ({ page, request }) => {
  const { physics } = await addWrong(request);
  await page.goto(`/stem/resources/${physics}`);
  await page.getByRole('link', { name: 'Review 1' }).click();
  await expect(page.getByRole('button', { name: 'Start Physics' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Calculus' })).toBeHidden();
  await page.getByRole('button', { name: 'Show all 4 reviews' }).click();
  await expect(page.getByRole('button', { name: 'Start Calculus' })).toBeVisible();

  await page.getByRole('button', { name: 'Review settings' }).click();
  await page.getByRole('slider').fill('85');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(await (await request.get('/api/stem/settings')).json()).toEqual({ desiredRetention: 0.85 });
});
