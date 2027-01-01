import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './test';

/** A wrong exercise of some days ago, so it is due. */
async function addExercise(request: APIRequestContext) {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Algebra')._id as string;
  const book = await (
    await request.post('/api/stem/resources', { data: { title: 'Book', kind: 'textbook', level: 3, topics: [topic] } })
  ).json();
  const exercises = [{ where: { number: 1 }, topics: [topic], difficulty: 3, result: 'wrong' }];
  const date = new Date(Date.now() - 5 * 86_400_000).toISOString();
  const log = await (await request.post('/api/stem/logs', { data: { resourceId: book._id, date, exercises } })).json();
  return { book: book._id as string, id: log.exercises[0].exerciseId as string };
}

/** Draws a photo that is larger than the app keeps, because the size must change before the upload. */
async function photo(page: Page, name: string) {
  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 3000, height: 4000 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#336699';
    context.fillRect(0, 0, 3000, 2000);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

test('keeps the text and the photos of a problem', async ({ page, request }) => {
  const { id } = await addExercise(request);
  await page.goto(`/stem/exercises/${id}`);
  const problem = page.getByRole('region', { name: 'Problem' });
  await problem.getByRole('button', { name: 'Add text' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Problem' }).fill('Solve x² = 2.\nGive both roots.');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(problem).toContainText('Give both roots.');
  await problem.getByLabel('Add photo: Problem: file').setInputFiles(await photo(page, 'page.png'));
  await expect(problem.getByRole('img', { name: 'Photo of the problem' })).toBeVisible();
  const work = page.getByRole('region', { name: 'Your work' });
  await work.getByLabel('Add photo: Your work: file').setInputFiles(await photo(page, 'work.png'));
  const shown = work.getByRole('img', { name: 'Photo of your work' });
  await expect(shown).toBeVisible();
  await expect.poll(() => shown.evaluate((image: HTMLImageElement) => image.naturalWidth * 1000 + image.naturalHeight)).toBe(1_502_000);

  // A file that is no photo changes nothing.
  await work.getByLabel('Add photo: Your work: file').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('text') });
  await expect(page.getByText('The app cannot read this photo. Save it as JPEG or PNG first.')).toBeVisible();

  // The review shows the problem, and not the work, because the work has the answer.
  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: 'Start Book' }).click();
  const review = page.getByRole('article', { name: 'Review' });
  await expect(review).toContainText('Solve x² = 2.');
  await expect(review.getByRole('img')).toHaveCount(1);
  await review.getByLabel('Add photo: Problem: file').setInputFiles(await photo(page, 'next.png'));
  await expect(review.getByRole('img')).toHaveCount(2);
  await review.getByRole('button', { name: 'Open: Photo of the problem, 1 of 2' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete photo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(review.getByRole('img')).toHaveCount(1);
  const saved = await (await request.get(`/api/stem/exercises/${id}`)).json();
  expect(saved.photos.map((other: { kind: string }) => other.kind)).toEqual(['work', 'problem']);
});

test('adds a problem and photos in the log form', async ({ page, request }) => {
  const { book } = await addExercise(request);
  await page.goto(`/stem/log?resource=${book}`);
  await page.getByRole('button', { name: 'One more exercise of Algebra' }).click();
  await page.getByRole('group', { name: 'Difficulty of exercise 2' }).getByRole('button', { name: 'Difficulty 3' }).click();
  await page.getByRole('button', { name: 'Details of exercise 2' }).click();
  await page.getByRole('textbox', { name: 'Problem' }).fill('A box has 5 red balls.');
  await page.getByLabel('Add photo to exercise 2: problem: file').setInputFiles(await photo(page, 'page.png'));
  await page.getByLabel('Add photo to exercise 2: your work: file').setInputFiles(await photo(page, 'work.png'));
  await expect(page.getByRole('img', { name: /^Photo of/ })).toHaveCount(2);

  // The log is there without the photo that fails, and the form says so.
  await page.route('**/photos?kind=work', (route) => route.abort());
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('The log is saved, but 1 photo is not. Add it again on the page of the exercise.')).toBeVisible();
  const { logs } = await (await request.get('/api/stem/logs')).json();
  expect(logs).toHaveLength(2);
  expect(logs[0].exercises).toMatchObject([{ problem: 'A box has 5 red balls.', photos: [{ kind: 'problem' }] }]);
});

test('frees the photos when the log form closes', async ({ page, request }) => {
  await page.addInitScript(() => {
    const [create, revoke] = [URL.createObjectURL, URL.revokeObjectURL];
    const kept = new Set<string>();
    Object.assign(window, { keptPhotos: () => kept.size });
    URL.createObjectURL = (file) => {
      const address = create.call(URL, file);
      // The confetti of a new level keeps the address of a script.
      if (file instanceof Blob && file.type.startsWith('image/')) kept.add(address);
      return address;
    };
    URL.revokeObjectURL = (address) => {
      kept.delete(address);
      revoke.call(URL, address);
    };
  });
  const kept = () => page.evaluate(() => (window as unknown as { keptPhotos: () => number }).keptPhotos());
  const { book } = await addExercise(request);
  await page.goto(`/stem/log?resource=${book}`);
  await page.getByRole('button', { name: 'One more exercise of Algebra' }).click();
  await page.getByRole('button', { name: 'Details of exercise 2' }).click();
  const photos = page.getByRole('img', { name: /^Photo of/ });
  await page.getByLabel('Add photo to exercise 2: problem: file').setInputFiles(await photo(page, 'page.png'));
  await page.getByLabel('Add photo to exercise 2: your work: file').setInputFiles(await photo(page, 'work.png'));
  await expect(photos).toHaveCount(2);
  expect(await kept()).toBe(2);
  // The photos that stay must still show.
  await expect.poll(() => photos.evaluateAll((all) => all.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);

  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect.poll(kept).toBe(0);

  await page.getByRole('button', { name: 'One more exercise of Algebra' }).click();
  await page.getByRole('button', { name: 'Details of exercise 2' }).click();
  await page.getByLabel('Add photo to exercise 2: problem: file').setInputFiles(await photo(page, 'page.png'));
  await expect(photos).toHaveCount(1);
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page.getByText('STEM log added')).toBeVisible();
  await expect.poll(kept).toBe(0);
  const { logs } = await (await request.get('/api/stem/logs')).json();
  expect(logs[0].exercises[0].photos).toHaveLength(1);
});

test('shows the formulas of a problem and a note, also on a phone', async ({ page, request }) => {
  const { id } = await addExercise(request);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/stem/exercises/${id}`);
  const problem = page.getByRole('region', { name: 'Problem' });
  await problem.getByRole('button', { name: 'Add text' }).click();
  const dialog = page.getByRole('dialog');
  const long = Array.from({ length: 12 }, (_, index) => `x_{${index}}^2`).join('+');
  await dialog.getByRole('textbox', { name: 'Problem' }).fill(`Costs $5. Solve\n$\\frac{${long}}{2} = 1$ and\n$$${long} = 3$$`);
  await expect(dialog.getByRole('group', { name: 'Preview' }).locator('.katex')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(problem.locator('.katex')).toHaveCount(2);
  await expect(problem).toContainText('Costs $5. Solve');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await request.patch(`/api/stem/exercises/${id}`, { data: { note: 'Use $a^2$' } });
  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: 'Start Book' }).click();
  await expect(page.getByRole('article', { name: 'Review' }).locator('.katex')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
