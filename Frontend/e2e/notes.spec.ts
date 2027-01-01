import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './test';

const addTitle = async (request: APIRequestContext, name: string) =>
  (await (await request.post('/api/own-titles', { data: { type: 'vn', name } })).json()).contentId as string;

const addPage = async (request: APIRequestContext, page: object) => {
  const answer = await request.post('/api/notes/pages', { data: page });
  expect(answer.ok()).toBe(true);
  return (await answer.json())._id as string;
};

test('suggests, previews, and edits pages', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  const nagi = await addPage(request, { type: 'vn', mediaId: title, category: 'character', name: '汐見 凪', names: ['なぎ'], text: 'The narrator.' });
  const tower = await addPage(request, { type: 'vn', mediaId: title, category: 'place', name: '灯台' });
  const log = { type: 'vn', mediaId: title, time: 30, date: '2026-12-20T12:00:00Z', description: `Met [[note:${nagi}|凪]] at the tower` };
  expect((await request.post('/api/logs', { data: log })).ok()).toBe(true);

  await page.goto(`/notes/${tower}`);
  await expect(page.getByRole('heading', { level: 1, name: '灯台' })).toBeVisible();
  await expect(page.getByText('No log and no page mentions this one yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  const text = page.getByLabel('What you know');

  // A reading finds the page, and Enter puts its mention in the text.
  await text.pressSequentially('Seen by @なぎ');
  await expect(page.getByRole('option', { name: /汐見 凪/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(text).toHaveValue(`Seen by [[note:${nagi}|汐見 凪]] `);

  // A name without a page makes one, and the text stays open.
  await text.pressSequentially('and @真帆');
  await expect(page.getByText('New page "真帆"')).toBeVisible();
  await page.getByRole('option', { name: 'Character', exact: true }).click();
  await expect(text).toHaveValue(/and \[\[note:[0-9a-f]{24}\|真帆\]\] $/);

  // STEM shows only after its name.
  await text.pressSequentially('like @Chain');
  await expect(page.getByText('New page "Chain"')).toBeVisible();
  await expect(page.getByRole('option', { name: /Topic/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await text.press('End');
  for (let letter = 0; letter < 6; letter += 1) await text.press('Backspace');
  await text.pressSequentially('@STEM/Chain');
  await page.getByRole('option', { name: /^Chain rule Topic/ }).click();
  await expect(text).toHaveValue(/like \[\[topic:[0-9a-f]+\|Chain rule\]\] $/);
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  const mention = page.getByRole('article').getByRole('link', { name: '汐見 凪' });
  await mention.hover();
  const preview = page.getByRole('tooltip');
  await expect(preview).toContainText('The narrator.');
  await expect(preview).toContainText('Character · 潮待ちの灯台');
  await expect(preview).toContainText('Mentioned in 2 places');
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();

  await mention.click();
  await expect(page).toHaveURL(new RegExp(`/notes/${nagi}$`));
  const places = page.getByRole('region', { name: 'Mentioned in' });
  await expect(places.getByText('at the tower')).toBeVisible();
  await expect(places.getByRole('link', { name: '凪', exact: true })).toBeVisible();
  await expect(places.getByRole('link', { name: /灯台.*Place/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Other pages' }).getByRole('link', { name: '真帆' })).toBeVisible();

  await page.getByRole('button', { name: 'Options for the page' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(new RegExp(`/vn/${title}$`));
  await page.goto(`/notes/${tower}`);
  await expect(page.getByRole('article')).toContainText('Seen by 汐見 凪');
  await expect(page.getByRole('article').getByRole('link', { name: '汐見 凪' })).toHaveCount(0);
});

test('joins the notes of STEM, and keeps a review open', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const [algebra, chain] = [topic('Algebra'), topic('Chain rule')];
  await request.put(`/api/stem/topics/${chain}/note`, { data: { text: 'Outside first: $f(g(x))$' } });

  await page.goto(`/stem/topics/${algebra}`);
  await page.getByRole('button', { name: 'Add note' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Algebra' });
  await form.getByLabel('Note').pressSequentially('See [[Chain rul');
  await expect(page.getByRole('option', { name: /^Chain rule Topic/ })).toBeVisible();
  await page.getByRole('option', { name: /^Chain rule Topic/ }).click();
  await expect(form.getByRole('group', { name: 'Preview' }).getByText('Chain rule')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Chain rule', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/stem/topics/${chain}$`));
  await expect(page.getByRole('region', { name: 'Mentioned in' }).getByRole('link', { name: /^Algebra/ })).toBeVisible();

  const book = await (await request.post('/api/stem/resources', { data: { title: 'Book', kind: 'textbook', level: 3 } })).json();
  const date = new Date(Date.now() - 5 * 86_400_000).toISOString();
  const exercise = { where: { number: 1 }, topics: [algebra], difficulty: 3, result: 'wrong', note: `Use [[topic:${chain}|the rule]]` };
  expect((await request.post('/api/stem/logs', { data: { resourceId: book._id, date, exercises: [exercise] } })).ok()).toBe(true);
  await page.goto('/stem/reviews');
  await page.getByRole('button', { name: /^Start/ }).first().click();
  await page.getByRole('article', { name: 'Review' }).getByRole('button', { name: 'the rule' }).click();
  await expect(page.getByRole('tooltip')).toContainText('Outside first');
  await expect(page.getByRole('tooltip').getByRole('link')).toHaveCount(0);
  await expect(page).toHaveURL(/\/stem\/reviews$/);
});
