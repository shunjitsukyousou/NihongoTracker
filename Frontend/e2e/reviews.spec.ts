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

test('shows the due reviews on Home, except with Languages', async ({ page, request }) => {
  await addWrong(request);
  await page.goto('/');
  const due = page.getByRole('region', { name: 'Reviews due' });
  await expect(due).toContainText('4 reviews due');
  await page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name: 'Languages' }).click();
  await expect(due).toBeHidden();
  await page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name: 'Both' }).click();
  await due.getByRole('link', { name: 'Review' }).click();
  await expect(page).toHaveURL(/\/stem\/reviews$/);
});

test('reviews exercises, takes answers back, and shows the end', async ({ page, request }) => {
  await addWrong(request);
  await page.goto('/stem');
  await expect(page.getByRole('region', { name: 'Reviews due' })).toContainText('4');
  await page.getByRole('region', { name: 'Reviews due' }).getByRole('link', { name: 'Start' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Calculus' })).toContainText('3 due · oldest: 4 days late');
  await page.getByRole('button', { name: 'Start all' }).click();

  const review = page.getByRole('article', { name: 'Review' });
  const title = review.getByRole('heading', { level: 1 });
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
  await expect(page.getByRole('region', { name: 'The last answer' })).toHaveCount(0);
  await page.keyboard.press('w');
  await expect(title).toHaveText('Exercise 2');

  // The reason of the wrong answer comes after it, with a button or a key.
  const why = page.getByRole('region', { name: 'The last answer' });
  await expect(why).toContainText('Why did you get Exercise 7 wrong?');
  await why.getByRole('button', { name: 'Concept' }).click();
  await expect(why.getByRole('button', { name: 'Concept', pressed: true })).toBeVisible();
  await page.keyboard.press('3');
  await expect(why.getByRole('button', { name: 'Misread', pressed: true })).toBeVisible();
  const { causes } = await (await request.get('/api/stem/stats')).json();
  expect(causes[0]).toMatchObject({ cause: 'misread', wrong: 1 });
  await page.keyboard.press('r');

  await expect(page.getByRole('heading', { name: 'Reviews done' })).toBeVisible();
  await expect(page.getByText('2 right, 1 wrong')).toBeVisible();
  await expect(page.getByText(/^\+\d+(\.\d+)? XP$/)).toBeVisible();
  await expect(page.getByText('Next: 3 tomorrow')).toBeVisible();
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

test('shows why the exercises went wrong', async ({ page, request }) => {
  const { calculus } = await addWrong(request);
  const { logs } = await (await request.get(`/api/stem/logs?resource=${calculus}`)).json();
  await page.goto(`/stem/logs/${logs[0]._id}`);
  for (const [number, cause] of [[1, 'Calculation'], [2, 'Calculation'], [3, 'Concept']]) {
    await page.getByRole('group', { name: `Why exercise ${number} went wrong` }).getByRole('button', { name: String(cause) }).click();
  }
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('group', { name: 'Why exercise 1 went wrong' })).toHaveCount(0);

  await page.goto('/stem/stats?tab=exercises&period=total');
  const causes = page.getByRole('region', { name: 'Why it went wrong' });
  await expect(causes.getByRole('listitem')).toHaveText([/Calculation2 tries · 67%/, /Concept1 try · 33%/]);
  await expect(causes).toContainText('1 wrong try has no reason yet.');

  // The page of the exercise changes one try.
  await page.goto(`/stem/exercises/${logs[0].exercises[2].exerciseId}`);
  await page.getByRole('button', { name: /^Options for the try/ }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Misread' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Misread · First try')).toBeVisible();
});

test('keeps a note on a topic, and opens it in a review', async ({ page, request }) => {
  await addWrong(request);
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('algebra');
  await page.getByRole('link', { name: 'Algebra', exact: true }).click();
  await page.getByRole('button', { name: 'Add note' }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Algebra' }) });
  await dialog.getByLabel('Note').fill('Factor first\n$a^2-b^2$');
  // A press on Escape does not lose the text.
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').filter({ hasText: 'Discard your changes?' }).getByRole('button', { name: 'Cancel' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  const note = page.getByRole('region', { name: 'Note', exact: true });
  await expect(note).toContainText('Factor first');
  await expect(note.locator('.katex').first()).toBeVisible();

  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: 'Start all' }).click();
  const review = page.getByRole('article', { name: 'Review' });
  await expect(review.getByRole('button', { name: 'Show topic notes' })).toBeVisible();
  await expect(review.getByText('Factor first')).toHaveCount(0);
  await page.keyboard.press('n');
  await expect(review.getByText('Factor first')).toBeVisible();
  // The next exercise has the same topic, and its note is closed again.
  await page.keyboard.press('r');
  await expect(review.getByRole('heading', { level: 1 })).toHaveText('Exercise 2');
  await expect(review.getByText('Factor first')).toHaveCount(0);
});

test('adds formula cards, and reviews them from the first day', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('searchbox', { name: 'Filter topics' }).fill('algebra');
  await page.getByRole('link', { name: 'Algebra', exact: true }).click();
  const cards = page.getByRole('region', { name: 'Formula cards' });
  await cards.getByRole('button', { name: 'Add card' }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'New card' }) });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toContainText('Write a question.');
  await dialog.getByLabel('Question').fill('Difference of squares');
  await dialog.getByLabel('Answer').fill('$a^2-b^2=(a-b)(a+b)$');
  await dialog.getByRole('button', { name: 'Save and add another' }).click();
  await expect(dialog.getByLabel('Question')).toHaveValue('');
  await dialog.getByLabel('Question').fill('Roots of $ax^2+bx+c$');
  await dialog.getByLabel('Answer').fill('Quadratic formula');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cards.getByRole('listitem').filter({ hasText: 'New' })).toHaveCount(2);

  await page.goto('/stem/reviews');
  await expect(page.getByRole('listitem').filter({ hasText: 'Formula cards' })).toContainText('2 due');
  await page.getByRole('button', { name: 'Start Formula cards' }).click();
  const review = page.getByRole('article', { name: 'Review' });
  await expect(review).toContainText('New card');
  // No answer counts before the card shows its own.
  await page.keyboard.press('r');
  await expect(review.getByRole('button', { name: 'Right' })).toHaveCount(0);
  await page.keyboard.press(' ');
  await expect(review.getByRole('region', { name: 'Answer' })).toBeVisible();
  await page.keyboard.press('w');
  await expect(page.getByText('2 of 2')).toBeVisible();
  await expect(page.getByRole('region', { name: 'The last answer' })).toHaveCount(0);
  await expect(review.getByRole('region', { name: 'Answer' })).toHaveCount(0);
  await review.getByRole('button', { name: 'Show answer' }).click();
  await review.getByRole('button', { name: 'Right' }).click();
  await expect(page.getByText('1 right, 1 wrong')).toBeVisible();

  await page.goto('/stem/cards');
  await expect(page.getByText(/^Next review/)).toHaveCount(2);
  await page.getByRole('searchbox', { name: 'Search cards' }).fill('squares');
  await page.getByRole('button', { name: 'Options for the card' }).click();
  await page.getByRole('menuitem', { name: 'Show tries' }).click();
  await expect(page.getByRole('heading', { name: '1 try' })).toBeVisible();
  await page.getByRole('button', { name: 'Options for the card' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Delete|Confirm/ }).click();
  await expect(page).toHaveURL(/\/stem\/cards$/);
  await expect(page.getByRole('listitem').filter({ hasText: 'Next review' })).toHaveCount(1);
});
