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
  await expect(page.getByText('No log, saved line, or page mentions this one yet.')).toBeVisible();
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
  await page.getByRole('option', { name: 'Characters', exact: true }).click();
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
  await expect(preview).toContainText('Characters · 潮待ちの灯台');
  await expect(preview).toContainText('Mentioned in 2 places');
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();

  await mention.click();
  await expect(page).toHaveURL(new RegExp(`/notes/${nagi}$`));
  const places = page.getByRole('region', { name: 'Mentioned in' });
  await expect(places.getByText('at the tower')).toBeVisible();
  await expect(places.getByRole('link', { name: '凪', exact: true })).toBeVisible();
  await expect(places.getByRole('link', { name: /灯台.*Places/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Other pages' }).getByRole('link', { name: '真帆' })).toBeVisible();

  await page.getByRole('button', { name: 'Options for the page' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(new RegExp(`/vn/${title}/notes$`));
  await page.goto(`/notes/${tower}`);
  await expect(page.getByRole('article')).toContainText('Seen by 汐見 凪');
  await expect(page.getByRole('article').getByRole('link', { name: '汐見 凪' })).toHaveCount(0);
});

test('keeps fast letters after a mention in their place', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  const nagi = await addPage(request, { type: 'vn', mediaId: title, category: 'character', name: '汐見 凪' });
  const tower = await addPage(request, { type: 'vn', mediaId: title, category: 'place', name: '灯台' });
  // A slow frame and a slow answer leave time for the next letters.
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => window.setTimeout(() => frame(callback), 300);
  });
  await page.route('**/api/notes/pages', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto(`/notes/${tower}`);
  await page.getByRole('button', { name: 'Edit' }).click();
  const text = page.getByLabel('What you know');

  await text.pressSequentially('By @汐見');
  await expect(page.getByRole('option', { name: /汐見 凪/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await page.keyboard.type('and ');
  await page.waitForTimeout(600);
  await page.keyboard.type('@真帆');
  await expect(text).toHaveValue(`By [[note:${nagi}|汐見 凪]] and @真帆`);

  await page.getByRole('option', { name: 'Characters', exact: true }).click();
  await page.keyboard.type(' too');
  await expect(text).toHaveValue(/ and \[\[note:[0-9a-f]{24}\|真帆\]\] too$/);
  await page.keyboard.type('!');
  await expect(text).toHaveValue(/ too!$/);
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

test('turns the notes of a title on, and keeps its own categories', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  await page.goto(`/vn/${title}`);
  const tab = page.getByRole('link', { name: 'Notes', exact: true });
  await expect(page.getByRole('button', { name: 'More actions' })).toBeVisible();
  await expect(tab).toHaveCount(0);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Turn on story notes' }).click();
  await expect(page).toHaveURL(new RegExp(`/vn/${title}/notes$`));
  await expect(tab).toBeVisible();

  const categories = page.getByRole('list', { name: 'Categories' });
  await page.getByRole('button', { name: 'Edit categories' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Add category' });
  await form.getByRole('button', { name: 'Delete Events' }).click();
  await form.getByRole('button', { name: 'Add category' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText('Give each category a name');
  await form.getByLabel('Name of category 6').fill('Factions');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(categories.getByRole('button', { name: /^Factions/ })).toBeVisible();
  await expect(categories.getByRole('button', { name: /^Events/ })).toHaveCount(0);

  await categories.getByRole('button', { name: /^Factions/ }).click();
  await page.getByRole('button', { name: 'New page' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('灯台守');
  await page.getByRole('dialog').getByRole('button', { name: 'Make page' }).click();
  // The new page opens for writing.
  await page.getByLabel('Other names').fill('とうだいもり');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('article')).toContainText('Factions');
  await page.getByRole('link', { name: '潮待ちの灯台' }).first().click();
  await page.getByRole('searchbox', { name: 'Search pages' }).fill('トウダイ');
  await expect(page.getByRole('region', { name: 'Pages' }).getByRole('link', { name: /灯台守/ })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search pages' }).fill('nobody');
  await expect(page.getByText('No page matches.')).toBeVisible();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Turn off story notes' }).click();
  await expect(tab).toHaveCount(0);
  await page.getByRole('button', { name: 'Turn on story notes' }).click();
  await expect(page.getByRole('link', { name: /灯台守/ })).toBeVisible();
});

test('starts the next log with the note of the session', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  await request.patch('/api/notes/notebook', { data: { type: 'vn', mediaId: title, isOn: true } });
  await page.goto(`/vn/${title}/notes`);
  const note = page.getByRole('textbox', { name: 'Note for the next log' });
  await note.pressSequentially('Met a girl');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(note).toHaveValue('Met a girl');
  await note.press('End');
  await note.pressSequentially(' at night');
  // The button saves the last letters first.
  await page.getByRole('button', { name: 'Log this session' }).click();
  await expect(page).toHaveURL(/\/log$/);
  await expect(page.getByLabel('Story note')).toHaveValue('Met a girl at night');

  // Nobody changed the form, so nothing asks before it goes.
  await page.goBack();
  await expect(note).toHaveValue('Met a girl at night');
  await page.getByRole('button', { name: 'Log this session' }).click();
  await page.getByPlaceholder('Minutes').fill('30');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  await expect(page).toHaveURL(new RegExp(`/vn/${title}/notes$`));
  await expect(note).toHaveValue('');
  // The celebration of the log covers the page for a moment.
  await page.goto(`/vn/${title}`);
  await expect(page.getByRole('article', { name: /^Log entry/ }).getByText('Met a girl at night').first()).toBeVisible();
});

test('mentions the pages of other titles', async ({ page, request }) => {
  const [own, near, far] = [await addTitle(request, '潮待ちの灯台'), await addTitle(request, '空の詩'), await addTitle(request, 'Re:Night/day')];
  await addPage(request, { type: 'vn', mediaId: own, category: 'note', name: 'Start' });
  const near1 = await addPage(request, { type: 'vn', mediaId: near, category: 'character', name: '先生' });
  const far1 = await addPage(request, { type: 'vn', mediaId: far, category: 'character', name: '先生' });
  for (const mediaId of [own, near, far]) await request.post('/api/logs', { data: { type: 'vn', mediaId, time: 30, date: '2026-12-20T12:00:00Z' } });
  await page.goto(`/vn/${own}/notes`);
  const note = page.getByRole('textbox', { name: 'Note for the next log' });
  await note.pressSequentially('@先生');
  await expect(page.getByText('New page "先生"')).toBeVisible();
  await expect(page.getByRole('option', { name: /^先生/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Connect a story' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /空の詩/ }).click();
  await expect(page.getByRole('region', { name: 'Connected stories' }).getByRole('link', { name: '空の詩' })).toBeVisible();
  await note.fill('');
  await note.pressSequentially('@先生');
  await page.getByRole('option', { name: /^先生 Characters · 空の詩/ }).click();
  await expect(note).toHaveValue(`[[note:${near1}|先生]] `);

  // Any other title needs its name first.
  await note.pressSequentially('@Re:N');
  await page.getByRole('option', { name: 'Re:Night/day' }).first().click();
  await expect(note).toHaveValue(/\[\[Re:Night\/day\/$/);
  await page.getByRole('option', { name: /^先生 Characters · Re:Night\/day/ }).click();
  await expect(note).toHaveValue(`[[note:${near1}|先生]] [[note:${far1}|先生]] `);
  await page.goto(`/vn/${near}/notes`);
  await expect(page.getByRole('region', { name: 'Connected stories' }).getByRole('link', { name: '潮待ちの灯台' })).toBeVisible();
});

test('has one notebook for STEM, with the topics and the note of the study', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const chain = topics.find((other: { name: string }) => other.name === 'Chain rule')._id;
  await request.put(`/api/stem/topics/${chain}/note`, { data: { text: 'Outside first: $x^2$' } });
  await addPage(request, { type: 'stem', category: 'mistake', name: 'Forgot the limits' });
  await page.goto('/stem');
  await page.getByRole('navigation', { name: 'STEM' }).getByRole('link', { name: 'Notes' }).click();
  await expect(page).toHaveURL(/\/stem\/notes$/);
  const pages = page.getByRole('region', { name: 'Pages' });
  const categories = page.getByRole('list', { name: 'Categories' });
  await expect(pages.getByRole('link')).toHaveCount(2);
  await categories.getByRole('button', { name: /^Topics/ }).click();
  await expect(pages.getByRole('link')).toHaveText([/Chain rule.*Math/]);

  // The topics come from the tree, so nobody edits their category.
  await page.getByRole('button', { name: 'Edit categories' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Add category' });
  await expect(form.getByLabel('Name of category 1')).toHaveValue('Theorems');
  await form.getByLabel('Name of category 1').fill('Results');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(categories.getByRole('button', { name: /^Results/ })).toBeVisible();

  await page.getByRole('textbox', { name: 'Note for the next log' }).fill('It clicked');
  await page.getByRole('button', { name: 'Log this session' }).click();
  await expect(page).toHaveURL(/\/stem\/log$/);
  await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue('It clicked');
  await page.goBack();
  await page.getByRole('button', { name: 'Log this session' }).click();
  await page.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Algebra', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Select' }).click();
  await page.getByRole('textbox', { name: 'Minutes', exact: true }).first().fill('20');
  await page.getByRole('button', { name: 'Save log' }).click();
  await expect(page).toHaveURL(/\/stem\/notes$/);
  await expect(page.getByRole('textbox', { name: 'Note for the next log' })).toHaveValue('');
  const { logs } = await (await request.get('/api/stem/logs')).json();
  expect(logs.map((log: { note: string }) => log.note)).toEqual(['It clicked']);
});

test('keeps the state of a theory', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  const theory = (name: string) => addPage(request, { type: 'vn', mediaId: title, category: 'theory', name });
  const same = await theory('Same person');
  await theory('The lamp was off');
  await addPage(request, { type: 'vn', mediaId: title, category: 'place', name: '灯台' });
  await page.goto(`/notes/${same}`);
  const choice = page.getByRole('group', { name: 'State of the theory' });
  await expect(choice.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'true');
  await choice.getByRole('button', { name: 'Wrong' }).click();
  await expect(choice.getByRole('button', { name: 'Wrong' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/^Since /)).toBeVisible();

  await page.goto(`/vn/${title}/notes`);
  const states = page.getByRole('group', { name: 'State of the theories' });
  const pages = page.getByRole('region', { name: 'Pages' });
  await expect(pages.getByRole('link')).toHaveCount(3);
  await expect(states).toHaveCount(0);
  await page.getByRole('list', { name: 'Categories' }).getByRole('button', { name: /^Theories/ }).click();
  await states.getByRole('button', { name: 'Wrong 1' }).click();
  await expect(pages.getByRole('link')).toHaveText([/Same person.*Theories · Wrong/]);
  await states.getByRole('button', { name: 'Confirmed 0' }).click();
  await expect(pages.getByText('No page matches.')).toBeVisible();
});

test('mentions a page in the note of a saved line', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  const nagi = await addPage(request, { type: 'vn', mediaId: title, category: 'character', name: '凪', text: 'The narrator.' });
  await page.goto(`/vn/${title}`);
  const lines = page.getByRole('region', { name: 'Saved lines' });
  await lines.getByRole('button', { name: 'Save a line' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Save a line' });
  await form.getByLabel('Line').fill('空が青い。');
  await form.getByLabel('Note').pressSequentially('Said by @凪');
  await page.getByRole('option', { name: /^凪 Characters/ }).click();
  await form.getByLabel('Note').pressSequentially('again');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await lines.getByRole('link', { name: '凪' }).hover();
  await expect(page.getByRole('tooltip')).toContainText('The narrator.');
  await lines.getByRole('link', { name: '凪' }).click();
  await expect(page).toHaveURL(new RegExp(`/notes/${nagi}$`));
  const places = page.getByRole('region', { name: 'Mentioned in' });
  await expect(places.getByText('空が青い。')).toBeVisible();
  await expect(places.getByText('Saved line')).toBeVisible();
});

test('brings back a text that a newer one replaced', async ({ page, request }) => {
  const title = await addTitle(request, '潮待ちの灯台');
  const nagi = await addPage(request, { type: 'vn', mediaId: title, category: 'character', name: '凪', text: 'The narrator.' });
  await page.goto(`/notes/${nagi}`);
  await page.getByRole('button', { name: 'Edit' }).click();
  // The phone changes the page while the form is open.
  await request.patch(`/api/notes/pages/${nagi}`, { data: { text: 'From the phone.' } });
  await page.getByLabel('What you know').fill('From the desk.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const replaced = page.getByRole('region', { name: 'Replaced texts' });
  await expect(replaced.getByText('From the phone.')).toBeVisible();
  await replaced.getByRole('button', { name: 'Bring back' }).click();
  await expect(page.getByRole('article').getByText('From the phone.')).toBeVisible();
  await expect(replaced.getByText('From the desk.')).toBeVisible();
  await replaced.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(replaced).toHaveCount(0);

  await request.patch('/api/notes/notebook', { data: { type: 'vn', mediaId: title, isOn: true } });
  await page.goto(`/vn/${title}/notes`);
  const note = page.getByRole('textbox', { name: 'Note for the next log' });
  await expect(note).toBeVisible();
  await request.put('/api/notes/draft', { data: { type: 'vn', mediaId: title, text: 'Met a girl' } });
  await note.fill('Chapter 2');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(replaced.getByText('Met a girl')).toBeVisible();
  await replaced.getByRole('button', { name: 'Bring back' }).click();
  await expect(note).toHaveValue('Met a girl');
  await expect(replaced.getByText('Chapter 2')).toBeVisible();
});
