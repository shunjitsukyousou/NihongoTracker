import { expect, test } from './test';

const MATH = '57e000000000010000000000';
/** The quiz "minus-square" of the app. */
const QUIZ = '88224ff79199c175fa38f4a4';

test('lists a quiz that is right but slow, until the answers are faster', async ({ page, request }) => {
  const add = async (seconds: number) => {
    const moment = new Date().toISOString();
    const answer = { deckId: QUIZ, question: '$-2^2$', answer: '$-4$', note: '', typed: '-4', right: true, tries: 1, seconds, generated: true };
    const report = { channel: MATH, title: 'Squares', startedAt: moment, endedAt: moment, answers: [answer, answer, answer] };
    expect((await request.post('/api/quiz/reports', { data: report })).status()).toBe(201);
  };
  await add(300);
  await page.goto(`/quiz?channel=${MATH}&tab=stats`);
  const slow = page.getByRole('region', { name: 'Right but slow' });
  await expect(slow.getByText('负号与平方')).toBeVisible();
  await expect(slow.getByText(/^300 s of \d+ s$/)).toBeVisible();
  await slow.getByRole('button', { name: 'Start 负号与平方' }).click();
  await expect(page.getByRole('list', { name: 'Messages' }).getByText('1 of 10')).toBeVisible();

  await add(1);
  await page.goto(`/quiz?channel=${MATH}&tab=stats`);
  await expect(page.getByRole('region', { name: 'Conquests' })).toBeVisible();
  await expect(slow).toHaveCount(0);
});
