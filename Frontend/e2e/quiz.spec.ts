import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { choose, expect, test } from './test';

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

test('repeats the last quiz with its number of questions, also after a reload', async ({ page, request }) => {
  await addDeck(request, Array.from({ length: 5 }, (_, index) => card(`word ${index}`, 'a')));
  await page.goto('/quiz');
  await send(page, '!again');
  await expect(chat(page).getByText('No quiz to repeat.')).toBeVisible();
  await send(page, '!quiz station 3');
  await expect(lastNumber(page, 3)).toContainText('1 of 3');
  await send(page, 'stop');
  await send(page, 's');
  await expect(page.getByText('Type !again for the same quiz again')).toBeVisible();
  await page.reload();
  await send(page, '!again');
  await expect(chat(page).getByText(/1 of 3$/).filter({ hasText: 'Type the reading.' })).toHaveCount(2);
});

test('sends the next question at the moment of the answer', async ({ page, request }) => {
  await addDeck(request, Array.from({ length: 12 }, (_, index) => card(`word ${index}`, 'a')));
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(lastNumber(page, 12), 'a quiz asks all cards').toContainText('1 of 12');
  await send(page, 'stop');
  await send(page, 's');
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
  await expect(chat(page).getByText('The quiz ends after this question.')).toBeVisible();
  await expect(chat(page).getByText('Report: Station words')).toBeHidden();
  await send(page, 's');
  await expect(chat(page).getByText('Skipped')).toBeVisible();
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
  await expect(page.getByText('2 cards', { exact: true })).toBeVisible();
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

/** One second of silence. */
function silence() {
  const wav = Buffer.alloc(44 + 8000, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + 8000, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(8000, 40);
  return wav;
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('shows the images of a file and plays its audio', async ({ page }) => {
  await page.goto('/quiz');
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #japanese' });
  await form.getByLabel('Name').fill('station');
  await form.getByLabel('Title').fill('Station words');
  await form.getByLabel('Instructions').fill('Type the reading.');
  await form.getByLabel('File with cards').setInputFiles({
    name: 'anki.txt', mimeType: 'text/plain',
    buffer: Buffer.from('#separator:tab\n#html:true\n駅\tえき\t[sound:駅 1.wav]\t"<img src=""eki.png"">"\n後\tあと\t[sound:ato.wav]\t\n'),
  });
  await expect(form.getByText('3 files are missing: eki.png, 駅 1.wav, ato.wav')).toBeVisible();
  await form.getByLabel('Images and audio').setInputFiles([
    { name: 'eki.png', mimeType: 'image/png', buffer: PNG },
    { name: '駅 1.wav', mimeType: 'audio/wav', buffer: silence() },
    { name: 'other.wav', mimeType: 'audio/wav', buffer: silence() },
  ]);
  await expect(form.getByText('1 file is missing: ato.wav')).toBeVisible();
  await expect(form.getByText('No card names other.wav.')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  await page.evaluate(() => {
    const state = window as unknown as { played: string[] };
    state.played = [];
    document.addEventListener('playing', (event) => state.played.push(decodeURIComponent((event.target as HTMLAudioElement).src)), true);
  });
  const played = () => page.evaluate(() => (window as unknown as { played: string[] }).played.length);
  await send(page, '!quiz station');
  for (const number of [1, 2]) {
    await expect(lastNumber(page, 2)).toContainText(`${number} of 2`);
    const question = chat(page).getByRole('listitem').last();
    if ((await question.innerText()).includes('駅')) {
      const picture = question.getByAltText('On the card');
      await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
      await expect.poll(played, 'the question plays by itself').toBe(1);
      await question.getByRole('button', { name: 'Play the audio' }).click();
      await expect(field(page), 'the button leaves the focus in the field').toBeFocused();
      await send(page, 'eki');
    } else {
      await expect(question.getByText('This computer does not have the audio.')).toBeVisible();
      await send(page, 'ato');
    }
  }
  await expect(chat(page).getByText('2 of 2 (100%)')).toBeVisible();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByAltText('On the card')).toBeVisible();

  // The other computer can add the audio later in the form.
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await page.getByRole('button', { name: 'Actions for Station words' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog').filter({ hasText: 'Edit quiz' });
  await expect(edit.getByText('1 file is missing: ato.wav')).toBeVisible();
  await edit.getByLabel('Images and audio').setInputFiles({ name: 'ato.wav', mimeType: 'audio/wav', buffer: silence() });
  await expect(edit.getByText('missing')).toBeHidden();
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  await page.getByRole('button', { name: 'Actions for Station words' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(edit.getByText('Audio stays on this computer.')).toBeVisible();
  await expect(edit.getByText('missing')).toBeHidden();
});

test('continues a save after an upload that failed', async ({ page, request }) => {
  await page.goto('/quiz');
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #japanese' });
  await form.getByLabel('Name').fill('station');
  await form.getByLabel('Title').fill('Station words');
  await form.getByRole('textbox', { name: /^Cards/ }).fill('eki.wav, えき');
  await form.getByLabel('Images and audio').setInputFiles({ name: 'eki.wav', mimeType: 'audio/wav', buffer: silence() });
  await page.route('**/files/**', (route) => route.abort());
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await page.unroute('**/files/**');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  const [deck, ...others] = await (await request.get('/api/quiz/decks')).json();
  expect(others).toEqual([]);
  expect((await (await request.get(`/api/quiz/decks/${deck._id}`)).json()).missingAudio).toEqual([]);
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

test('puts quizzes inside others and mixes them', async ({ page, request }) => {
  const add = async (title: string, parent: string | null, cards: object[]) => {
    const data = { channel: 'ja', name: title.toLowerCase(), title, instructions: parent ? '' : 'Type the reading.', parent, cards };
    return (await (await request.post('/api/quiz/decks', { data })).json())._id as string;
  };
  const words = await add('Words', null, []);
  const travel = await add('Travel', words, [card('旅', 'たび')]);
  await add('Trains', travel, [card('駅', 'えき'), card('電車', 'でんしゃ')]);
  await add('Weather', null, [card('雨', 'あめ')]);

  await page.goto('/quiz');
  const list = chat(page).getByRole('listitem').first();
  await expect(list.getByText('3 cards in 2 quizzes')).toBeVisible();
  await list.getByRole('checkbox', { name: 'Choose Weather' }).check();
  await list.getByRole('button', { name: 'Open Words' }).click();
  await list.getByRole('button', { name: 'Open Travel' }).click();
  await expect(list.getByRole('navigation', { name: 'Place' })).toContainText('AllWordsTravel');
  await list.getByRole('checkbox', { name: 'Choose Trains' }).check();
  await list.getByRole('button', { name: 'Start mix' }).click();
  await expect(chat(page).getByText('!quiz weather+trains')).toBeVisible();
  await expect(chat(page).getByText('Weather + Trains')).toBeVisible();
  await expect(chat(page).getByText('1 of 3')).toBeVisible();
  await send(page, 'stop');
  await send(page, 's');

  // The field completes the names.
  await field(page).fill('!quiz trains+trav');
  await expect(page.getByRole('option')).toHaveCount(1);
  await field(page).press('Tab');
  await expect(field(page)).toHaveValue('!quiz trains+travel');
  await expect(page.getByRole('option')).toHaveCount(0);
  await field(page).press('Enter');
  await expect(lastNumber(page, 3), 'a quiz has the cards of the ones in it, once').toContainText('1 of 3');
  await send(page, 'stop');
  await send(page, 's');

  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Choose Words' }).check();
  await page.getByRole('button', { name: 'Open Words' }).click();
  await expect(page.getByRole('checkbox', { name: 'Choose Travel' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Choose Travel' })).toBeDisabled();
  await page.getByRole('button', { name: 'Actions for Travel' }).click();
  await page.getByRole('menuitem', { name: 'Add a quiz inside' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #japanese' });
  await expect(form.getByText('Words › Travel')).toBeVisible();
  await form.getByRole('button', { name: 'Choose another place' }).click();
  await form.getByLabel('Inside').fill('trav');
  await form.getByLabel('Inside').press('Enter');
  await expect(form.getByText('Words › Travel')).toBeVisible();
  await form.getByLabel('Name').fill('hotel');
  await form.getByLabel('Title').fill('Hotel');
  await form.getByRole('textbox', { name: /^Cards/ }).fill('宿, やど');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('4 cards in 2 quizzes')).toBeVisible();
  await page.getByRole('button', { name: 'Actions for Travel' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Choose Hotel' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Choose Trains' })).toBeVisible();
});

test('shows thousands of quizzes in pages, and finds one', async ({ page }) => {
  const decks = Array.from({ length: 3000 }, (_, index) => ({
    _id: String(index).padStart(24, '0'), channel: 'ja', name: `word-${index}`, title: `Word ${index}`, instructions: '', cards: 3,
    parent: index < 20 ? null : String(index % 20).padStart(24, '0'), createdAt: '', updatedAt: '',
  }));
  await page.route('**/api/quiz/decks', (route) => route.fulfill({ json: decks }));
  await page.goto('/quiz?tab=quizzes');
  await expect(page.getByRole('checkbox')).toHaveCount(20);
  await page.getByRole('button', { name: 'Open Word 7', exact: true }).click();
  // The open quiz has one too.
  await expect(page.getByRole('checkbox')).toHaveCount(26);
  await expect(page.getByText('1 to 25 of 149')).toBeVisible();
  await page.getByRole('button', { name: 'Next quizzes' }).click();
  await expect(page.getByText('26 to 50 of 149')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search the quizzes' }).fill('word-2987');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByText('Word 7, 3 cards')).toBeVisible();
});

test('shows formulas, and takes them from a keyboard', async ({ page }) => {
  const subjects = await (await page.request.get('/api/stem/topics')).json();
  expect(JSON.stringify(subjects)).toContain('Math');
  await page.goto('/quiz');
  await page.getByRole('navigation', { name: 'Channels' }).getByRole('button', { name: 'math' }).click();
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #math' });
  await form.getByLabel('Name').fill('triangle');
  await form.getByLabel('Title').fill('Triangle');
  const cards = form.getByRole('textbox', { name: /^Cards/ });
  await cards.fill('Area for the side $a$, $\\frac{\\sqrt{3}}{4}a^2$, From $f(a, b)$');
  await cards.press('End');
  const preview = form.getByRole('group', { name: 'Preview' });
  await expect(preview.locator('.katex')).toHaveCount(3);
  await expect(preview.getByRole('term')).toHaveText(['Question', 'Answer', 'Note']);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await page.getByRole('button', { name: 'Chat', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Message #math' });
  await input.fill('!quiz triangle');
  await input.press('Enter');
  await expect(chat(page).locator('.katex')).toHaveCount(1);
  await input.fill('sqrt(3)/4 a^2');
  await input.press('Enter');
  await expect(chat(page).getByText('Right!')).toBeVisible();
  await expect(chat(page).locator('.katex')).toHaveCount(3);
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some(({ family, status }) => family.includes('KaTeX') && status === 'loaded')))).toBe(true);
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.locator('.katex')).toHaveCount(3);
});

test('counts a typo as right, also after the end of the quiz', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき'), card('後', 'えき')]);
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
  await send(page, 'えぎ');
  await send(page, 's');
  await expect(page.getByText('Only a typo? Type !right')).toBeVisible();
  await send(page, '!right');
  await expect(chat(page).getByText('Counted as right', { exact: true })).toBeVisible();
  await expect(chat(page).getByText('1 of 1', { exact: true })).toBeVisible();
  await send(page, 'えぎ');
  await send(page, 's');
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();
  await send(page, '!r');
  await expect(chat(page).getByText('2 of 2 (100%)')).toBeVisible();
  const answers = async () => (await (await request.get('/api/quiz/reports?channel=ja')).json()).reports[0].answers;
  await expect.poll(async () => (await answers()).map(({ right }: { right: boolean }) => right)).toEqual([true, true]);
  await send(page, '!right');
  await expect(chat(page).getByText('No missed question to count as right.')).toBeVisible();

  await send(page, '!quiz station');
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
  await send(page, 'stop');
  await send(page, 's');
  await expect(chat(page).getByText('0 of 1 (0%)')).toBeVisible();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await page.getByRole('button', { name: 'Count as right' }).click();
  await expect(page.getByText('1 of 1 (100%)')).toBeVisible();
});

const PLACES = { decks: ['Default', 'Mining'], noteTypes: [{ name: 'Basic', fields: ['Front', 'Back'] }, { name: 'Words', fields: ['Id', 'Word', 'Reading', 'Meaning'] }] };

test('adds missed cards to Anki after one choice of the deck', async ({ page, request }) => {
  await addDeck(request, [{ question: '駅', answers: ['えき', 'eki'], note: 'Station' }]);
  // The tests have no Anki.
  await page.route('**/api/quiz/anki', (route) => route.fulfill({ json: PLACES }));
  const sent: object[] = [];
  await page.route('**/api/quiz/channels/ja/anki/cards', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { added: sent.length === 1 ? 1 : 0, known: sent.length === 1 ? 0 : 1, failed: 0, missingFiles: 0, error: null } });
  });
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect(chat(page).getByText('1 of 1')).toBeVisible();
  await send(page, 'stop');
  await send(page, 's');
  await chat(page).getByRole('button', { name: 'Add missed to Anki' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Anki deck for #japanese' });
  await choose(page, 'Deck', 'Mining');
  await choose(page, 'Note type', 'Words');
  await expect(form.getByRole('button', { name: 'Question' })).toHaveText('Word');
  await expect(form.getByRole('button', { name: 'Answers' })).toHaveText('Reading');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Anki needs a text in the field Id.')).toBeVisible();
  await choose(page, 'Note type', 'Basic');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('1 card added to Anki.')).toBeVisible();
  const [deck] = await (await request.get('/api/quiz/decks')).json();
  expect(sent).toEqual([{ cards: [{ deckId: deck._id, question: '駅', answers: ['えき', 'eki'], note: 'Station' }] }]);

  await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Anki: Mining' })).toBeVisible();
  await page.getByRole('button', { name: 'Add to Anki' }).click();
  await expect(page.getByText('Anki has 1 card already.')).toBeVisible();
});

test('makes a quiz from an Anki deck, with its files', async ({ page, request }) => {
  await page.route('**/api/quiz/anki', (route) => route.fulfill({ json: PLACES }));
  await page.route('**/api/quiz/anki/notes*', (route) =>
    route.fulfill({
      json: [
        { noteType: 'Words', fields: ['Id', 'Word', 'Reading', 'Meaning'], rows: [['1', '<b>駅</b><img src="eki.png">', 'えき', 'Station'], ['2', '後[sound:gone.mp3]', 'あと<br>のち', 'After']] },
        { noteType: 'Basic', fields: ['Front', 'Back'], rows: [['a', 'b']] },
      ],
    }));
  await page.route('**/api/quiz/anki/files/*', (route) =>
    route.request().url().endsWith('eki.png') ? route.fulfill({ body: PNG, contentType: 'application/octet-stream' }) : route.fulfill({ status: 404, json: { code: 'quiz.fileNotFound' } }));
  await page.goto('/quiz');
  await page.getByRole('button', { name: 'Add a quiz' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'New quiz in #japanese' });
  await form.getByLabel('Name').fill('mining');
  await form.getByLabel('Title').fill('Mining');
  await form.getByRole('button', { name: 'Read an Anki deck' }).click();
  await choose(page, 'Anki deck', 'Mining');
  const cards = form.getByRole('textbox', { name: /^Cards/ });
  await expect(cards).toHaveValue('駅[image:eki.png], えき, Station\n後[sound:gone.mp3], あと; のち, After');
  await expect(form.getByText('Save also copies 2 files from Anki.')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Anki could not give 1 file: gone.mp3')).toBeVisible();
  const [deck] = await (await request.get('/api/quiz/decks')).json();
  const saved = await (await request.get(`/api/quiz/decks/${deck._id}`)).json();
  expect([Object.keys(saved.images), saved.missingAudio]).toEqual([['eki.png'], ['gone.mp3']]);
});

/** Adds the report of a quiz that ended this many minutes ago. */
async function addReport(request: APIRequestContext, channel: string, title: string, seconds: number, minutesAgo = 1, deckId = '57e000000000000000000001') {
  const ended = Date.now() - minutesAgo * 60_000;
  const answer = { deckId, question: '駅', answer: 'えき', note: '', typed: '', right: true, tries: 1, seconds: 15 };
  const data = {
    channel, title, startedAt: new Date(ended - seconds * 1000).toISOString(), endedAt: new Date(ended).toISOString(),
    answers: Array.from({ length: seconds / 15 }, () => answer),
  };
  const saved = await request.post('/api/quiz/reports', { data });
  expect(saved.ok(), await saved.text()).toBe(true);
}

test('logs the time of the quizzes from Home', async ({ page, request }) => {
  const topics: { _id: string; name: string }[] = await (await request.get('/api/stem/topics')).json();
  const topic = (wanted: string) => topics.find(({ name }) => name === wanted)!._id;
  const [math, powers, roots] = ['Math', 'Integer powers', 'Roots and rational exponents'].map(topic);
  const skills: Record<string, string> = await (await request.get('/api/quiz/skills')).json();
  const quizOf = (skill: string) => Object.keys(skills).find((quiz) => skills[quiz] === skill);
  await addReport(request, 'ja', 'Station words', 600);
  await addReport(request, math, 'Powers', 150, 2, quizOf(powers));
  await addReport(request, math, 'Roots', 150, 1, quizOf(roots));
  // The animation after a log covers the page, and a new level adds a second part to it.
  await page.addLocatorHandler(page.getByRole('button', { name: 'Mute sounds' }), async (mute) => {
    await expect(async () => {
      await page.mouse.click(5, 5);
      await expect(mute).toBeHidden({ timeout: 500 });
    }).toPass();
  });
  await page.goto('/');
  const words = page.getByRole('region', { name: 'Quiz time in Japanese' });
  await expect(words).toContainText('10 min in 1 quiz, not logged');
  await expect(page.getByRole('region', { name: 'Time to log' })).toContainText('2 not logged, 15 min');

  await words.getByRole('button', { name: 'Log' }).click();
  await expect(page).toHaveURL(/\/log$/);
  await expect(page.getByPlaceholder('Search for media...')).toHaveValue('Station words');
  await expect(page.getByPlaceholder('Minutes')).toHaveValue('10');
  await page.locator('form').getByRole('button', { name: 'Create Log' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(words).toHaveCount(0);
  const [log] = await (await request.get('/api/users/learner/logs')).json();
  expect(log).toMatchObject({ type: 'quiz', time: 10, xp: 22, description: 'Station words' });

  await page.getByRole('region', { name: 'Quiz time in Math' }).getByRole('button', { name: 'Log' }).click();
  await expect(page).toHaveURL(/\/stem\/log$/);
  await expect(page.getByRole('textbox', { name: 'Minutes' })).toHaveValue('5');
  await expect(page.getByRole('button', { name: 'Resource', exact: true })).toHaveText('Quizzes');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('region', { name: 'Quiz time in Math' })).toHaveCount(0);
  const { logs } = await (await request.get('/api/stem/logs')).json();
  expect(logs[0]).toMatchObject({ minutes: 5, topics: [powers, roots], note: 'Quiz: Powers, Roots', resource: { title: 'Quizzes', kind: 'quiz' } });

  // "Log all" saves both kinds. A skip only takes the time off the list.
  await addReport(request, 'ja', 'Numbers', 120);
  await addReport(request, math, 'Circles', 180);
  await page.reload();
  await page.getByRole('region', { name: 'Time to log' }).getByRole('button', { name: 'Log all' }).click();
  await expect(page.getByText('2 logs saved, 5 min')).toBeVisible();
  // A quiz that is gone leaves only the subject.
  const all: { note: string }[] = (await (await request.get('/api/stem/logs')).json()).logs;
  expect(all.find(({ note }) => note === 'Quiz: Circles')).toMatchObject({ minutes: 3, topics: [math], resource: { kind: 'quiz' } });
  await addReport(request, 'ja', 'Colors', 60);
  await page.goto('/quiz?tab=reports');
  await page.getByRole('region', { name: 'Quiz time in Japanese' }).getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('region', { name: 'Quiz time in Japanese' })).toHaveCount(0);
  await expect(page.getByText('Colors')).toBeVisible();
  expect(await (await request.get('/api/users/learner/logs')).json()).toHaveLength(2);
});

test('counts a quiz for the breaks, and a break pauses it', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき')]);
  let restingSince: string | null = null;
  const states: boolean[] = [];
  const breaks = () => ({ json: { minutes: 50, studiedSeconds: 0, isDue: false, restingSince } });
  await page.route('**/api/programs/status', (route) => route.fulfill({ json: { tracking: true, canPick: false } }));
  await page.route('**/api/breaks', (route) => route.fulfill(breaks()));
  await page.route('**/api/breaks/timer', (route) => {
    const { running } = route.request().postDataJSON();
    states.push(running);
    if (running) restingSince = null;
    return route.fulfill(breaks());
  });
  await page.goto('/quiz');
  await send(page, '!quiz station');
  await expect.poll(() => states[states.length - 1]).toBe(true);
  restingSince = new Date().toISOString();
  await expect(page.getByText('The quiz is paused.')).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => states[states.length - 1]).toBe(false);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('The quiz is paused.')).toHaveCount(0);
  await expect.poll(() => states[states.length - 1]).toBe(true);
  await send(page, 'eki');
  await expect(chat(page).getByText('Right!')).toBeVisible();
});

test('gives one try in a test, and keeps its scores', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき'), card('後', 'えき')]);
  await page.goto('/quiz');
  await send(page, '!quiz station test');
  await expect(chat(page).getByText('Test: Station words')).toBeVisible();
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
  await send(page, 'えぎ');
  await expect(chat(page).getByText('Wrong', { exact: true })).toBeVisible();
  await expect(lastNumber(page, 2)).toContainText('2 of 2');
  await send(page, 'eki');
  await expect(chat(page).getByText('Test not passed: Station words')).toBeVisible();
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();
  await send(page, '!right');
  await expect(chat(page).getByText('Test passed: Station words')).toBeVisible();
  await expect(chat(page).getByText('2 of 2 (100%)')).toBeVisible();

  await send(page, '!quiz station test');
  await expect(chat(page).getByText('The next test of Station words can start on')).toBeVisible();
  await send(page, '!quiz mistakes test');
  await expect(chat(page).getByText('The mistakes have no test.')).toBeVisible();
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Scores of Station words' })).toHaveText('100%');
  await expect(page.getByText('Next try from')).toBeVisible();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByText('Test passed')).toBeVisible();
});

test('ends a question after a wrong answer in hardcore', async ({ page, request }) => {
  await addDeck(request, ['駅', '後', '前'].map((question) => card(question, 'えき')));
  await page.goto('/quiz');
  await page.getByLabel('Hardcore').check();
  await send(page, '!quiz station');
  await expect(lastNumber(page, 3)).toContainText('1 of 3');
  await send(page, 'えぎ');
  await expect(chat(page).getByText('Wrong', { exact: true })).toBeVisible();
  await expect(lastNumber(page, 3)).toContainText('2 of 3');

  // The switch also changes the quiz that runs.
  await page.getByLabel('Hardcore').uncheck();
  await send(page, 'えぎ');
  await expect(page.getByText('Not that one.')).toBeVisible();
  await expect(lastNumber(page, 3)).toContainText('2 of 3');
  await page.getByLabel('Hardcore').check();
  await send(page, 'えぎ');
  await expect(lastNumber(page, 3)).toContainText('3 of 3');
  await send(page, 'eki');
  await expect(chat(page).getByText('1 of 3 (33%)')).toBeVisible();
});

test('leaves the first right answers out of a conquest, and shows the numbers', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき'), card('後', 'えき')]);
  await page.goto('/quiz');
  await send(page, '!quiz station conquest');
  await expect(chat(page).getByText('Conquest: Station words')).toBeVisible();
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
  await send(page, 'えぎ');
  await send(page, 'eki');
  await expect(lastNumber(page, 2)).toContainText('2 of 2');
  await send(page, 'eki');
  await expect(chat(page).getByText('1 of 2 cards')).toBeVisible();
  await send(page, '!conquests');
  const active = chat(page).getByRole('listitem').filter({ hasText: 'Active conquests in #japanese' }).first();
  await expect(active.getByRole('progressbar', { name: 'Conquest of Station words' })).toHaveAttribute('value', '1');
  await expect(active.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
  await chat(page).getByRole('button', { name: 'Continue the conquest' }).click();
  await expect(lastNumber(page, 1)).toContainText('1 of 1');
  await send(page, 'eki');
  await expect(chat(page).getByText('Conquered: Station words')).toBeVisible();
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toHaveCount(2);
  await send(page, '!quiz station conquest');
  await expect(chat(page).getByText('You got every card of Station words right at the first try.')).toBeVisible();
  await expect(active.getByText('No active conquests.')).toBeVisible();

  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.getByRole('progressbar', { name: 'Conquest of Station words' })).toHaveAttribute('value', '2');
  await expect(page.getByRole('list', { name: 'By quiz' })).toContainText('3 questions');
  await page.getByRole('button', { name: /^Right/ }).click();
  await expect(page.getByRole('img', { name: 'Right by day' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(lastNumber(page, 2)).toContainText('1 of 2');
});

test('starts a conquest from the list, and shows the commands', async ({ page, request }) => {
  await addDeck(request, [card('駅', 'えき'), card('後', 'えき')]);
  await page.goto('/quiz');
  await send(page, '!help');
  await expect(chat(page).getByText('!quiz name conquest restart')).toBeVisible();
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Station words' });
  const box = (await row.locator('label').boundingBox())!;
  await page.mouse.click(box.x + box.width - 5, box.y + box.height / 2);
  await expect(page.getByRole('checkbox', { name: 'Choose Station words' })).toBeChecked();
  const chosen = page.getByRole('region', { name: 'Chosen quizzes' });
  await chosen.getByRole('checkbox', { name: 'Conquest' }).check();
  await chosen.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(chat(page).getByText('!quiz station conquest', { exact: true })).toBeVisible();
  await expect(chat(page).getByText('Conquest: Station words')).toBeVisible();
});

test('runs a quiz of the app that makes its problems', async ({ page }) => {
  await page.goto('/quiz');
  await page.getByRole('navigation', { name: 'Channels' }).getByRole('button', { name: 'math' }).click();
  const math = page.getByRole('textbox', { name: 'Message #math' });
  const say = async (text: string) => {
    await math.fill(text);
    await math.press('Enter');
  };
  /** The number of x in the question on the screen, as "x+3=10". */
  const solution = async (number: string, title = '') => {
    await expect(chat(page).getByText(`${title}输入 x。 ${number}`, { exact: true }).last()).toBeVisible();
    const latex = await chat(page).getByRole('listitem').filter({ hasText: `${title}输入 x。 ${number}` }).last().locator('annotation').textContent();
    const [, added, right] = /^x([+-]\d+)=(-?\d+)$/.exec(latex ?? '')!;
    return Number(right) - Number(added);
  };
  await say('!quiz linear equations');
  await expect(chat(page).getByText('I do not know equations')).toBeVisible();
  await say('!quiz linear-add 2');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await say(String((await solution('1 of 2')) + 1));
  await expect(page.getByText('Not that one.')).toBeVisible();
  await say(`x = ${await solution('1 of 2')}`);
  await solution('2 of 2');
  await say('s');
  await expect(chat(page).getByText('Report: 移项')).toBeVisible();
  await say('!again');
  // The first quiz had two questions with the same numbers.
  await expect(chat(page).getByText('输入 x。 1 of 2', { exact: true })).toHaveCount(2);
  await say('s');
  await expect(chat(page).getByText('输入 x。 2 of 2', { exact: true })).toHaveCount(2);
  await say('!again');
  await say('s');
  await solution('3 of 3');
  await say('stop');
  await say('s');
  await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
  await expect(page.getByText('Missed 4 times')).toBeVisible();
  await expect(page.getByText('移项')).toBeVisible();
  await page.getByRole('button', { name: 'Quiz these' }).click();
  await say(String(await solution('1 of 1', '移项：')));
  await expect(chat(page).getByText('1 of 1 (100%)')).toBeVisible();

  // A Chinese word finds a quiz, takes a Chinese answer, and a mix says what each problem asks for.
  await say('!quiz number-sets 1');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText('正确吗？')).toBeVisible();
  await say('是');
  await say('否');
  await expect(chat(page).getByText('Report: N、Z、Q、R')).toBeVisible();
  await math.fill('!quiz 移项');
  await expect(page.getByRole('option', { name: /^移项 CSCA › 代数/ })).toBeVisible();
  // An answer can have two parts, with their names in Chinese.
  await say('!quiz arithmetic-both 1');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText(/^输入 a_1 和 d/)).toBeVisible();
  const known = await chat(page).getByRole('listitem').last().locator('annotation').allTextContents();
  const [[m, first], [n, second]] = known.flatMap((latex) => [...latex.matchAll(/^a_\{(\d+)\}=(-?\d+)$/g)].map((match) => [Number(match[1]), Number(match[2])]));
  const step = (second - first) / (n - m);
  await say(`公差d=${step}，首项a1=${first - (m - 1) * step}`);
  await expect(chat(page).getByText('Report: 由两项求首项与公差')).toBeVisible();
  await say('!quiz linear-add+minus-square 2');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText(/^(?:移项|负号与平方)：输入.* 1 of 2$/)).toBeVisible();
  await say('stop');
  await say('s');

  // A general solution can start at each of its angles.
  await say('!quiz sin-equation-all 1');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText(/^输入所有解，用 k 表示整数/)).toBeVisible();
  const equation = await chat(page).getByRole('listitem').last().locator('annotation').first().textContent();
  const value = equation!.split('=')[1].replace(/\\frac\{(.*)\}\{2\}/, '($1)/2').replace(/\\sqrt\{(\d)\}/, 'sqrt($1)');
  await say(`arcsin(${value})+2kpi, 3pi-arcsin(${value})+2kpi`);
  await expect(chat(page).getByText('1 of 1 (100%)').last()).toBeVisible();

  // A physics answer takes another unit of the same kind.
  await page.getByRole('navigation', { name: 'Channels' }).getByRole('button', { name: 'physics' }).click();
  const physics = page.getByRole('textbox', { name: 'Message #physics' });
  await physics.fill('!quiz speed-units 1');
  await physics.press('Enter');
  await expect(chat(page).getByText(/^输入数值，单位为 m\/s。/)).toBeVisible();
  const speed = await chat(page).getByRole('listitem').last().locator('annotation').first().textContent();
  await physics.fill(`${/^[\d.]+/.exec(speed ?? '')![0]} km/h`);
  await physics.press('Enter');
  await expect(chat(page).getByText('1 of 1 (100%)')).toBeVisible();

  // A problem can have a picture, which the report and the mistakes show too.
  const picture = (place: Locator) => place.getByRole('img', { name: 'Picture of the problem' });
  await physics.fill('!quiz vt-distance 1');
  await physics.press('Enter');
  await expect(picture(chat(page))).toHaveCount(1);
  await physics.fill('s');
  await physics.press('Enter');
  await expect(chat(page).getByText('0 of 1 (0%)')).toBeVisible();
  await expect(chat(page).getByText('[figure')).toHaveCount(0);
  await chat(page).getByRole('button', { name: 'Open reports' }).last().click();
  await expect(picture(page.locator('body')).last()).toBeVisible();
  await expect(page.getByText('[figure')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Channels' }).getByRole('button', { name: 'math' }).click();

  // The quizzes of the app are a list to open, without a menu to change them.
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open 三角函数（进阶）' })).toBeVisible();
  await page.getByRole('button', { name: 'Open CSCA' }).click();
  await page.getByRole('button', { name: 'Open 代数' }).click();
  await page.getByRole('button', { name: 'Open 一次方程' }).click();
  await expect(page.getByText('New problems each time').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Actions for/ })).toHaveCount(0);
});

test('asks with choices, in the chat, the report, and the mistakes', async ({ page, request }) => {
  const options = ['家が**密集**する。', '会議で**密集**する。', '切手を**密集**する。', '歌手が**密集**する。'];
  const crowd = { question: '**密集**の使い方', answers: [options[0]], note: 'First line\nSecond line', options, seconds: 45 };
  await addDeck(request, [crowd]);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.install();
  await page.goto('/quiz');
  await send(page, '!quiz station');
  const choices = () => chat(page).getByRole('list', { name: 'Choices' }).last();
  await expect(choices().getByRole('button')).toHaveCount(4);
  await expect(chat(page).locator('strong').first()).toHaveText('密集');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.clock.runFor(30_000);
  await send(page, 'e');
  await expect(page.getByText('That is no choice.')).toBeVisible();
  await choices().getByRole('button', { name: /^B/ }).click();
  await expect(chat(page).getByText('Wrong', { exact: true })).toBeVisible();
  await expect(chat(page).getByText('0 of 1 (0%)')).toBeVisible();
  await expect(choices().getByRole('button'), 'an old question cannot be answered').toHaveCount(0);
  await expect(chat(page).getByText('(you typed B. 会議で密集する。)')).toBeVisible();
  await expect(page.getByText('**')).toHaveCount(0);

  await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
  await expect(page.getByText('Missed 1 time')).toBeVisible();
  await expect(page.getByText('**')).toHaveCount(0);
  await page.getByRole('button', { name: 'Quiz these' }).click();
  await expect(choices().getByRole('button')).toHaveCount(4);
  await send(page, 'a');
  await expect(chat(page).getByText('Right!')).toBeVisible();

  // The form keeps the choices of a card that the owner edits.
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await page.getByRole('button', { name: 'Actions for Station words' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Edit quiz' });
  await form.getByLabel('Title').fill('Usage');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  const [deck] = await (await request.get('/api/quiz/decks')).json();
  expect(deck.title).toBe('Usage');
  expect((await (await request.get(`/api/quiz/decks/${deck._id}`)).json()).cards).toEqual([crowd]);
});

test('counts a quiz of the app as one card of a conquest', async ({ page }) => {
  await page.goto('/quiz');
  await page.getByRole('navigation', { name: 'Channels' }).getByRole('button', { name: 'math' }).click();
  const math = page.getByRole('textbox', { name: 'Message #math' });
  const say = async (text: string) => {
    await math.fill(text);
    await math.press('Enter');
  };
  await say('!quiz number-sets conquest');
  await expect(chat(page).getByText('正确吗？')).toHaveCount(1);
  await say('s');
  await expect(chat(page).getByText('0 of 1 card', { exact: true })).toBeVisible();
  await expect(chat(page).getByRole('button', { name: 'Open reports' })).toBeVisible();
  await expect(chat(page).getByRole('button', { name: 'Add missed to Anki' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.getByRole('list', { name: 'By quiz' })).toContainText('N、Z、Q、R');
  await expect(page.getByRole('progressbar', { name: 'Conquest of N、Z、Q、R' })).toHaveAttribute('max', '1');
  await page.getByRole('region', { name: 'Conquests' }).getByRole('button', { name: 'Continue' }).click();
  // The report shows the missed question too, so count only the questions of a quiz.
  await expect(chat(page).getByText(/^N、Z、Q、R：.* 1 of 1$/)).toHaveCount(2);
  await say('!again');
  await expect(chat(page).getByText('A conquest asks each question once.')).toBeVisible();
});

test('asks the questions of the app for Chinese, and brings a missed one back', async ({ page, request }) => {
  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'zh'] } });
  await page.goto('/quiz?channel=zh');
  const chinese = page.getByRole('textbox', { name: 'Message #chinese' });
  const say = async (text: string) => {
    await chinese.fill(text);
    await chinese.press('Enter');
  };
  /** The choices of the question on the screen, without their letters. */
  const choices = async () => {
    const rows = await chat(page).getByRole('list', { name: 'Choices' }).last().getByRole('button').allInnerTexts();
    return rows.map((row) => row.replace(/^[A-I]\s*/, ''));
  };
  await say('!quiz');
  await expect(chat(page).getByText('CSCA 理科中文')).toBeVisible();
  await expect(chat(page).getByText('511 cards in 37 quizzes')).toBeVisible();

  await say('!quiz ba-sentences 1');
  await page.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(chat(page).getByText('选出语序正确的把字句。 1 of 1')).toBeVisible();
  const asked = await choices();
  expect(asked).toHaveLength(4);
  await say('s');
  await expect(chat(page).getByText('Skipped')).toBeVisible();
  await expect(chat(page).getByText('把字句的结构')).toBeVisible();
  const answer = (await chat(page).getByText(/^[A-D]\. /).first().innerText()).replace(/^[A-D]\. /, '');
  expect(asked).toContain(answer);

  await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
  await expect(page.getByText('Missed 1 time')).toBeVisible();
  await page.getByRole('button', { name: 'Quiz these' }).click();
  await expect(chat(page).getByText('把字句：选出语序正确的把字句。 1 of 1')).toBeVisible();
  const again = await choices();
  expect([...again].sort()).toEqual([...asked].sort());
  await chat(page).getByRole('list', { name: 'Choices' }).last().getByRole('button').nth(again.indexOf(answer)).click();
  await expect(chat(page).getByText('1 of 1 (100%)')).toBeVisible();

  // Each question is a card of a conquest, and the blanks of one text come one after another.
  await say('!quiz passage-words conquest');
  await expect(chat(page).getByText('从词库中选词填空。 1 of 15')).toBeVisible();
  const text = page.getByRole('region', { name: 'Text' });
  const first = await text.innerText();
  await say('s');
  await expect(chat(page).getByText('从词库中选词填空。 2 of 15')).toBeVisible();
  expect(await text.innerText()).toBe(first);
  await say('stop');
  await say('s');
  await expect(chat(page).getByText('0 of 15 cards')).toBeVisible();
});

test('shows the text that some questions share beside them', async ({ page, request }) => {
  const passage = `${'長い文章です。'.repeat(150)}\n**最後**の行`;
  const cards = ['一', '二'].map((question) => ({ question, answers: ['はい'], note: '', options: ['はい', 'いいえ'], passage: 't' }));
  const data = { channel: 'ja', name: 'reading', title: 'Reading', instructions: 'Choose.', cards, passages: { t: passage } };
  expect((await request.post('/api/quiz/decks', { data })).ok()).toBe(true);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/quiz');
  await send(page, '!quiz reading');
  const text = page.getByRole('region', { name: 'Text' });
  await expect(text.locator('strong')).toHaveText('最後');
  await expect(chat(page).getByText('1 of 2')).toBeVisible();
  await expect(chat(page).getByRole('button', { name: /^B/ })).toBeInViewport();
  await expect(text).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await text.evaluate((element) => {
    element.scrollTop = 60;
  });
  // The order in one text is the one of the cards, and the text keeps its place.
  await expect(chat(page).getByText('一', { exact: true })).toBeVisible();
  await send(page, 'a');
  await expect(chat(page).getByText('二', { exact: true })).toBeVisible();
  expect(await text.evaluate((element) => element.scrollTop)).toBe(60);
  await send(page, 'b');
  await expect(chat(page).getByText('Report: Reading')).toBeVisible();
  await expect(text).toHaveCount(0);
  await chat(page).getByText('Text', { exact: true }).first().click();
  await expect(chat(page).getByText('長い文章です。').first()).toBeVisible();

  // The form keeps the text, and a card cannot name another one.
  await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
  await page.getByRole('button', { name: 'Actions for Reading' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Edit quiz' });
  await expect(form.getByText('The cards share 1 text.')).toBeVisible();
  const field = form.getByRole('textbox', { name: /^Cards/ });
  const value = await field.inputValue();
  await field.fill(value.replace(/t$/, 'other'));
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('This quiz has no text with the name other.')).toBeVisible();
  await field.fill(value);
  await form.getByLabel('Title').fill('Texts');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  const [deck] = await (await request.get('/api/quiz/decks')).json();
  expect(await (await request.get(`/api/quiz/decks/${deck._id}`)).json()).toMatchObject({ title: 'Texts', cards, passages: { t: passage } });
});
