import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './test';

const chat = (page: Page) => page.getByRole('list', { name: 'Messages' });
const field = (page: Page) => page.getByRole('textbox', { name: 'Message #japanese' });

async function send(page: Page, text: string) {
  await field(page).fill(text);
  await field(page).press('Enter');
}

async function addDeck(request: APIRequestContext, cards: object[], name = 'station') {
  const answer = await request.post('/api/quiz/decks', { data: { channel: 'ja', name, title: 'Station words', instructions: 'Type the reading.', cards } });
  expect(answer.ok(), await answer.text()).toBe(true);
}

const card = (question: string, answer: string) => ({ question, answers: [answer], note: '' });

/** The number of the question on the screen, as in "2 of 3". */
const lastNumber = (page: Page, total: number) => chat(page).getByText(new RegExp(`\\d+ of ${total}$`)).filter({ hasText: 'Type the reading.' }).last();

test('adds a quiz, runs it, and keeps the report and the mistakes', async ({ page }) => {
  await page.goto('/quiz');
  await expect(page).toHaveTitle(/Quiz/);
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #japanese' });
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Enter a name.')).toBeVisible();
  await form.getByLabel('Name').fill('station');
  await form.getByLabel('Title').fill('Station words');
  await form.getByLabel('Instructions').fill('Type the reading.');
  await form.getByRole('textbox', { name: /^Cards/ }).fill('駅, えき, Station\n後');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Line 2 needs a question and an answer.')).toBeVisible();
  await form.getByRole('textbox', { name: /^Cards/ }).fill('駅, えき, Station\n電車, でんしゃ, Train');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  await send(page, '!quiz');
  await expect(chat(page).getByText('Quizzes in #japanese').last()).toBeVisible();
  await send(page, '!quiz nothing');
  await expect(chat(page).getByText('has no quiz with the name nothing')).toBeVisible();
  await send(page, '!quiz station');
  await expect(lastNumber(page, 2)).toContainText('1 of 2');

  // The order is random, so answer each card by its question.
  for (const number of [1, 2]) {
    await expect(lastNumber(page, 2)).toContainText(`${number} of 2`);
    const isStation = (await chat(page).getByRole('listitem').last().innerText()).includes('駅');
    if (isStation) await send(page, 'eki');
    else {
      await send(page, 'densha');
      await expect(chat(page).getByText('Right!').last()).toBeVisible();
    }
  }
  await expect(chat(page).getByText('Report: Station words')).toBeVisible();
  await expect(chat(page).getByText('2 of 2 (100%)')).toBeVisible();
  await chat(page).getByRole('button', { name: 'Open reports' }).click();
  await expect(page.getByText('2 of 2 (100%)')).toBeVisible();
  await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
  await expect(page.getByText('No mistakes.')).toBeVisible();
});

test('sends the next question at the moment of the answer', async ({ page, request }) => {
  await addDeck(request, Array.from({ length: 12 }, (_, index) => card(`word ${index}`, 'a')));
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(lastNumber(page, 12), 'a quiz asks all cards').toContainText('1 of 12');
  await send(page, 'stop');
  await send(page, '!quiz station 3');
  await expect(lastNumber(page, 3)).toContainText('1 of 3');
  // Count the frames that show a result without the next question.
  await page.evaluate(() => {
    const state = window as unknown as { gaps: number };
    state.gaps = 0;
    const list = document.querySelector('ul[aria-label="Messages"]')!;
    new MutationObserver(() => {
      const last = list.lastElementChild!.textContent ?? '';
      if (/Right!|Skipped/.test(last)) state.gaps += 1;
    }).observe(list, { childList: true, subtree: true });
  });
  await send(page, 'a');
  await expect(lastNumber(page, 3)).toContainText('2 of 3');
  await send(page, 's');
  await expect(lastNumber(page, 3)).toContainText('3 of 3');
  expect(await page.evaluate(() => (window as unknown as { gaps: number }).gaps)).toBe(0);
});

test('ends a question after its time, and lists the missed card', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき')]);
  await page.clock.install();
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await send(page, 'えぎ');
  await expect(page.getByText('Not that one.')).toBeVisible();
  await page.clock.runFor(14_000);
  await expect(chat(page).getByText("Time's up!")).toBeHidden();
  await page.clock.runFor(3000);
  await expect(chat(page).getByText("Time's up!")).toBeVisible();
  await expect(chat(page).getByText('(you typed えぎ)')).toBeVisible();
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();

  await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
  await expect(page.getByText('Missed 1 time')).toBeVisible();
  await page.getByRole('button', { name: 'Quiz these' }).click();
  await expect(chat(page).getByText('Mistakes in #japanese').last()).toBeVisible();
});

test('takes a right answer that is also an order', async ({ page, request }) => {
  await addDeck(request, [card('秒', 's')]);
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await send(page, 's');
  await expect(chat(page).getByText('Right!')).toBeVisible();
});

test('keeps a running quiz on another page and after a reload', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき'), card('後', 'えき')]);
  await page.clock.install();
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByText('No reports yet.')).toBeVisible();
  await page.clock.runFor(60_000);
  await page.getByRole('button', { name: 'Chat', exact: true }).click();
  await expect(chat(page).getByText("Time's up!")).toBeHidden();
  await page.reload();
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
  await send(page, 'eki');
  await expect(lastNumber(page, 2)).toContainText('2 of 2');
  await send(page, 'stop');
  await expect(chat(page).getByText('Stopped')).toBeVisible();
  await expect(chat(page).getByText('1 of 2 (50%)')).toBeVisible();
});

test('tries the save of a report again', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき')]);
  await page.goto('/quiz');
  await page.route('**/api/quiz/reports', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
  await send(page, '!quiz station');
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await send(page, 'eki');
  await expect(chat(page).getByText('This report is not saved.')).toBeVisible();
  await page.unroute('**/api/quiz/reports');
  await chat(page).getByRole('button', { name: 'Try again' }).click();
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();
  const saved = await (await request.get('/api/quiz/reports?channel=ja')).json();
  expect(saved.total).toBe(1);
});

test('edits a quiz, reads a file of Kotoba, and deletes the quiz', async ({ page, request }) => {
  await addDeck(request, [{ question: '駅', answers: ['えき', 'eki'], note: 'Station' }]);
  await page.goto('/quiz?tab=quizzes');
  await page.getByRole('button', { name: 'Actions for Station words' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Edit quiz' });
  await expect(form.getByRole('textbox', { name: /^Cards/ })).toHaveValue('駅, えき; eki, Station');
  await form.getByLabel('File with cards').setInputFiles({
    name: 'deck.csv', mimeType: 'text/csv', buffer: Buffer.from('Question,Answers,Comment\n後,"あと,のち",After\n前,まえ,\n'),
  });
  await expect(form.getByRole('textbox', { name: /^Cards/ })).toHaveValue('後, あと; のち, After\n前, まえ');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('station, 2 cards')).toBeVisible();
  await page.getByRole('button', { name: 'Actions for Station words' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('No quizzes yet.')).toBeVisible();
});

test('chooses the columns of a file', async ({ page }) => {
  await page.goto('/quiz');
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #japanese' });
  const cards = form.getByRole('textbox', { name: /^Cards/ });
  await form.getByLabel('File with cards').setInputFiles({
    name: 'words.csv', mimeType: 'text/csv', buffer: Buffer.from('Level,Hint,Reading,Word\nN5,Station,えき,駅\nN5,After,あと,後\nN5,Empty,,前\n'),
  });
  await expect(form.getByText('1 row has no question or no answer, so it is left out.')).toBeVisible();
  await expect(cards).toHaveValue('駅, えき, N5\n後, あと, N5');
  await form.getByRole('button', { name: 'Note' }).click();
  await page.getByRole('option', { name: 'Hint' }).click();
  await expect(cards).toHaveValue('駅, えき, Station\n後, あと, After');
  await form.getByRole('button', { name: 'Note' }).click();
  await page.getByRole('option', { name: 'None' }).click();
  await expect(cards).toHaveValue('駅, えき\n後, あと');
  // An edit by hand must not be lost with another choice.
  await cards.fill('駅, えき');
  await expect(form.getByRole('button', { name: 'Note' })).toBeHidden();
});

test('fits a phone, with the field above the bar', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき')]);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  const input = (await field(page).boundingBox())!;
  expect(input.y + input.height).toBeLessThan(640 - 64);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  for (const tab of await page.getByRole('group', { name: 'Part of the channel' }).getByRole('button').all()) {
    const box = (await tab.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
});
