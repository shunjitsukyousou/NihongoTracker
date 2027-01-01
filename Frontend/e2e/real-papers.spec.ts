import { expect, test } from './test';

const MATH = '57e000000000010000000000';

// The questions are invented. A question of a real paper must not be in this repository.
const question = (fields: object) => ({ points: 2, solution: 'Count them.', topic: '集合', type: 'Sets', lesson: 'set_relation', isOfficial: true, ...fields });
const paper = (key: string, title: string, isKept: boolean) => ({
  channel: MATH, key, title, date: key, minutes: 60, isKept, passages: { moon: 'The moon is round.' },
  questions: [
    question({ text: 'A sheet question', answer: 1 }),
    question({ text: 'What is round?', options: ['The moon', 'A box'], answer: 0, passage: 'moon', type: 'Words' }),
    question({ text: 'A question without a letter', isOfficial: false, note: 'The answer is 3.' }),
  ],
});
const file = (papers: object[]) => ({ name: 'papers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ papers })) });

test('imports papers, shows their solutions, and takes one as an exam', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}&tab=mock`);
  const papers = page.getByRole('region', { name: 'Real papers' });
  await papers.getByLabel('File with papers').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('no') });
  await expect(page.getByText('This file has no exam papers')).toBeVisible();
  await papers.getByLabel('File with papers').setInputFiles(file([paper('2026-06-01', 'June', false), paper('2026-11-01', 'November', false)]));
  const june = papers.getByRole('listitem').filter({ hasText: 'June' });

  await june.getByRole('button', { name: 'Read' }).click();
  const first = page.getByRole('listitem', { name: 'Question 1' });
  await expect(first.getByText('Count them.')).toHaveCount(0);
  await first.getByRole('button', { name: 'Show solution' }).click();
  await expect(first.getByText('Count them.')).toBeVisible();
  await first.getByRole('button', { name: 'Lesson' }).click();
  await page.keyboard.press('Escape');
  await first.getByRole('button', { name: 'Sets' }).click();
  await expect(page.getByText('November, 1')).toBeVisible();
  await page.getByRole('button', { name: 'Whole paper' }).click();
  await page.getByRole('button', { name: 'All papers' }).click();

  await june.getByRole('button', { name: 'Take it' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Question 1 in your copy of the paper')).toBeVisible();
  await page.getByRole('button', { name: 'B', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('The moon is round.')).toBeVisible();
  await page.getByRole('button', { name: 'B A box' }).click();
  await page.getByRole('button', { name: 'Hand in', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hand in' }).click();

  const result = page.getByRole('region', { name: 'Result' });
  await expect(result.getByText('2 / 4')).toBeVisible();
  await expect(result.getByText('You answered B. A box')).toBeVisible();
  await expect(result.getByRole('cell', { name: '集合' })).toBeVisible();
  await result.getByRole('button', { name: 'All exams' }).click();
  await expect(june.getByText('2 / 4')).toBeVisible();
});

test('keeps one paper sealed until the last part of the plan and until its exam', async ({ page, request }) => {
  const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const plan = async (review: number) => {
    const fields = { newUntil: day(review - 5), reviewUntil: day(review), examOn: day(30), reviewMocks: 1, examMocks: 2 };
    expect((await request.put('/api/quiz/plan', { data: { plan: fields } })).status()).toBe(200);
  };
  await request.post('/api/quiz/papers', { data: { papers: [paper('2026-12-01', 'December', true)] } });
  await plan(10);
  await page.goto(`/quiz?channel=${MATH}&tab=mock`);
  const december = page.getByRole('region', { name: 'Real papers' }).getByRole('listitem').filter({ hasText: 'December' });
  await expect(december.getByText('Not seen yet')).toBeVisible();
  await expect(december.getByText(/^Opens after/)).toBeVisible();
  await expect(december.getByRole('button')).toHaveCount(0);

  await plan(-5);
  await page.reload();
  await expect(december.getByRole('button', { name: 'Read' })).toHaveCount(0);
  await december.getByRole('button', { name: 'Take it' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'A', exact: true }).click();
  await page.getByRole('button', { name: 'Hand in', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hand in' }).click();
  await page.getByRole('button', { name: 'All exams' }).click();
  await expect(december.getByText('Not seen yet')).toHaveCount(0);
  await expect(december.getByRole('button', { name: 'Read' })).toBeVisible();
});
