import { expect, test } from './test';

const MATH = '57e000000000010000000000';
/** A day from now as YYYY-MM-DD, in the time zone of the tests. */
const dayIn = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv');

test('a plan shows the days until the exam, and starts new quizzes', async ({ page }) => {
  await page.goto(`/quiz?channel=${MATH}&tab=mock`);
  await page.getByRole('button', { name: 'Make an exam plan' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Exam plan' });
  const fill = async (label: string, value: string) => {
    await form.getByLabel(label).fill(value);
    await form.getByLabel(label).press('Tab');
  };
  await fill('New quizzes until', dayIn(60));
  await fill('Reviews until', dayIn(50));
  await fill('Exam on', dayIn(100));
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Enter a day after the new quizzes.')).toBeVisible();
  await fill('Reviews until', dayIn(80));
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  await page.goto('/');
  const plan = page.getByRole('region', { name: 'Exam plan' });
  await expect(plan.getByText('100 days until CSCA')).toBeVisible();
  await expect(plan.getByText('New quizzes', { exact: true })).toBeVisible();
  const bar = plan.getByRole('progressbar', { name: 'Practiced quizzes of math' });
  await expect(bar).toHaveAttribute('value', '0');
  await plan.getByRole('listitem').filter({ hasText: '#math' }).getByRole('link', { name: 'Learn new' }).click();

  await page.getByRole('button', { name: 'Start the quiz' }).click();
  const chat = page.getByRole('list', { name: 'Messages' });
  await expect(chat.getByText('1 of 9')).toBeVisible();
  // The first quiz asks for the quadrant of a point.
  const field = page.getByRole('textbox', { name: 'Message #math' });
  for (const next of ['2 of 9', '3 of 9', '4 of 9']) {
    const text = await chat.getByRole('listitem').last().locator('annotation').textContent();
    const [, x, y] = /\((-?)[^,]*,\s*(-?)/.exec(text ?? '')!;
    await field.fill(x ? (y ? '3' : '2') : y ? '4' : '1');
    await field.press('Enter');
    await expect(chat.getByText(next)).toBeVisible();
  }
  await field.fill('stop');
  await field.press('Enter');
  await field.fill('s');
  await field.press('Enter');
  await expect(chat.getByRole('button', { name: 'Open reports' })).toBeVisible();
  await page.goto('/');
  await expect(bar).toHaveAttribute('value', '1');
  await expect(plan.getByText(/Lately 1 a day/)).toBeVisible();

  await plan.getByRole('button', { name: 'Edit the plan' }).click();
  await form.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).last().click();
  await expect(plan).toBeHidden();
});

test('before the exam, the plan asks for mock exams', async ({ page, request }) => {
  const plan = { newUntil: dayIn(-40), reviewUntil: dayIn(-10), examOn: dayIn(20), reviewMocks: 1, examMocks: 2 };
  expect((await request.put('/api/quiz/plan', { data: { plan } })).ok()).toBe(true);
  await page.goto('/');
  const card = page.getByRole('region', { name: 'Exam plan' });
  await expect(card.getByText('0 of 2 mock exams this week')).toBeVisible();
  await expect(card.getByRole('link', { name: 'Learn new' })).toHaveCount(0);
  await card.getByRole('link', { name: /^Take one in #/ }).click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});
