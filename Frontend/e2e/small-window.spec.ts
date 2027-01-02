import type { BrowserContext, Locator, Page } from '@playwright/test';
import { expect, test } from './test';

/** Opens the small window from a page. */
async function openSmall(page: Page) {
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Small window' }).click();
  return opened;
}

test('runs the problem timer from the small window', async ({ page }) => {
  await page.goto('/stem');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  const small = await openSmall(page);
  const timer = small.getByRole('region', { name: 'Timer' });
  await expect(timer.getByRole('heading')).toHaveText('Problem 1');
  await timer.getByRole('button', { name: 'Wrong' }).click();
  await expect(timer.getByRole('heading')).toHaveText('Problem 2');
  await expect(timer).toContainText('0 of 1 right');
  await expect(page.getByRole('heading', { name: 'Problem 2' })).toBeVisible();

  // Nothing is outside the window, because it does not scroll.
  await small.setViewportSize({ width: 260, height: 170 });
  await expect(timer.getByRole('button', { name: 'Stop and log' })).toBeInViewport({ ratio: 1 });
  await expect(timer.getByRole('heading')).toBeInViewport({ ratio: 1 });

  await timer.getByRole('button', { name: 'Stop and log' }).click();
  await expect(page).toHaveURL(/\/stem\/session\?log=1$/);
  await expect(timer).toContainText('Paused');
  await page.getByRole('button', { name: 'Discard session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();

  await small.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(timer.getByRole('heading')).toHaveText('Problem 1');
});

test('fills the bar of a target', async ({ page }) => {
  await page.goto('/small-window');
  // A target from before the session waits for it.
  await page.getByRole('button', { name: 'Set a target' }).click();
  await page.getByRole('button', { name: 'Exercises' }).click();
  await page.getByRole('textbox', { name: 'Exercises' }).fill('0');
  await page.getByRole('button', { name: 'Set target' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter a number from 1 to 999.');
  await page.getByRole('textbox', { name: 'Exercises' }).fill('2');
  await page.getByRole('button', { name: 'Set target' }).click();
  await expect(page.getByRole('button', { name: '2 exercises' })).toBeVisible();

  await page.goto('/stem');
  await page.getByRole('button', { name: 'Start timer' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Target in exercises' })).toHaveValue('2');
  await dialog.getByRole('button', { name: 'Start', exact: true }).click();
  const small = await openSmall(page);
  await small.setViewportSize({ width: 260, height: 200 });
  const bar = small.getByRole('progressbar', { name: 'Target' });
  await expect(bar).toHaveAttribute('aria-valuetext', '0 of 2 exercises');
  await small.getByRole('button', { name: 'Right' }).click();
  await expect(bar).toHaveAttribute('aria-valuetext', '1 of 2 exercises');
  await expect(small.getByRole('button', { name: 'Stop and log' })).toBeInViewport({ ratio: 1 });
  await expect(small.getByRole('heading')).toBeInViewport({ ratio: 1 });

  // The page of the timer changes the same target.
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.getByRole('textbox', { name: 'Exercises' }).fill('1');
  await page.getByRole('button', { name: 'Set target' }).click();
  await expect(small.getByText('Target reached · 1 of 1 exercise')).toBeVisible();
});

test('pauses the timer during a break', async ({ page, request }) => {
  await page.goto('/stem');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  // Each window tells the server that the timer runs, which ends a break. The break must start after that.
  const reported = page.context().waitForEvent('response', (answer) =>
    answer.url().endsWith('/api/breaks/timer') && answer.frame().page() !== page);
  const small = await openSmall(page);
  await reported;
  const timer = small.getByRole('region', { name: 'Timer' });
  await expect(timer).toBeVisible();
  // The button of the notification does the same.
  await request.post('/api/breaks/start');
  const rest = small.getByRole('region', { name: 'Break' });
  await expect(rest).toBeVisible();
  await expect(page.getByText('Paused')).toBeVisible();
  await rest.getByRole('button', { name: 'Continue' }).click();
  await expect(timer).not.toContainText('Paused');
  await expect(page.getByText('Paused')).toHaveCount(0);
  await expect.poll(async () => (await (await request.get('/api/breaks')).json()).restingSince).toBeNull();
});

test('sets the time until a break', async ({ page, request }) => {
  const minutes = async () => (await (await request.get('/api/breaks')).json()).minutes;
  await page.goto('/settings?tab=preferences');
  const field = page.getByRole('textbox', { name: 'Minutes until a break' });
  await expect(field).toHaveValue('50');
  await field.fill('30');
  await field.press('Enter');
  await expect.poll(minutes).toBe(30);
  // The switch moves when the server answers, so `uncheck` is too early.
  await page.getByRole('checkbox', { name: 'Remind me to take a break' }).click();
  await expect(field).toHaveCount(0);
  expect(await minutes()).toBeNull();
});

test('sets the size of the window by its content', async ({ page }) => {
  const sizes: unknown[] = [];
  await page.route('**/api/programs/small-window/size', async (route) => {
    sizes.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  let isClosed = false;
  await page.route('**/api/programs/small-window/close', async (route) => {
    isClosed = true;
    await route.fulfill({ status: 204 });
  });
  await page.goto('/small-window?bare');
  await expect(page.getByRole('heading', { name: 'No session' })).toBeVisible();
  await expect.poll(() => sizes[sizes.length - 1]).toEqual({ width: 320, height: 248 });
  await page.getByRole('button', { name: 'Close' }).click();
  await expect.poll(() => isClosed).toBe(true);
});

/** The tests have no programs, so the pages get a session from here. */
async function playGame(context: BrowserContext) {
  const session = {
    _id: 'one' as string | null,
    program: 'custom:one',
    mediaId: 'one',
    type: 'custom',
    logType: 'vn',
    media: { contentId: 'one', type: 'custom', title: { contentTitleNative: '長い名前のゲーム、その第一章' }, isAdult: false },
    startedAt: '2026-12-20T10:00:00.000Z',
    lastSeenAt: '2026-12-20T12:00:00.000Z',
    seconds: 3725,
    characters: 12_000,
    open: true,
  };
  const live = { counts: true, speed: null as number | null, usualSpeed: { speed: 8750, ofTitle: true } };
  await context.route('**/api/programs/status', (route) => route.fulfill({ json: { tracking: true, canPick: false } }));
  await context.route('**/api/programs/detected', (route) => route.fulfill({ json: [] }));
  await context.route('**/api/play-sessions', (route) => route.fulfill({ json: session._id ? [session] : [] }));
  await context.route('**/api/play-sessions/current', (route) => route.fulfill({ json: { ...session, ...live } }));
  return { session, live };
}

test('shows a tracked program in the small window and logs it in the main one', async ({ page, context }) => {
  const { session, live } = await playGame(context);
  await page.goto('/');
  const small = await openSmall(page);
  await small.setViewportSize({ width: 302, height: 44 });
  const timer = small.getByRole('region', { name: 'Timer' });
  await expect(timer.getByRole('heading')).toHaveText('長い名前のゲーム、その第一章');
  await expect(timer).toContainText('1:02:05');
  await expect(timer).not.toContainText('Paused');
  await expect(timer).not.toContainText('/h');
  live.speed = 9800;
  await expect(timer.getByText('9,800/h')).toHaveAttribute('title', '9,800 characters per hour, 12% faster');
  // The owner wants only these two buttons beside the time, also with the mouse over them.
  const log = small.getByRole('button', { name: 'Log' });
  await log.hover();
  await expect(small.getByRole('button')).toHaveText(['1:02:05', '', '']);
  await expect(log).toBeInViewport({ ratio: 1 });
  live.counts = false;
  await expect(timer).toContainText('Paused');

  await page.goto('/browse');
  // The page takes the call of the small window only after it loads.
  await expect(page.getByRole('heading', { name: 'Browse' }).first()).toBeVisible();
  await log.click();
  await expect(page).toHaveURL(/\/log$/);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/browse$/);

  // After the log, the server gives the game that still runs without a session.
  Object.assign(session, { _id: null, seconds: 0, characters: undefined });
  live.speed = null;
  await expect(timer).toContainText('0:00');
  await expect(timer).not.toContainText('/h');
  await expect(small.getByTitle('Reset the time')).toHaveCount(0);
  await log.click();
  await expect(page).toHaveURL(/\/$/);
});

test('takes a screenshot from the bar, and shows its key', async ({ page, context }) => {
  await playGame(context);
  const settings = { key: 'Ctrl+F10', isSupported: true, isTaken: false };
  await context.route('**/api/programs/screenshot-key', (route) => route.fulfill({ json: settings }));
  const taken: unknown[] = [];
  await context.route('**/api/programs/screenshot', async (route) => {
    taken.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 302, height: 44 });
  await page.goto('/small-window?bare');
  const button = page.getByRole('button', { name: 'Screenshot' });
  await expect(button).toHaveAttribute('title', 'Screenshot (Ctrl + F10)');
  await expect(button).toBeInViewport({ ratio: 1 });
  // The main window changed the key.
  settings.key = 'Shift+S';
  await button.hover();
  await expect(button).toHaveAttribute('title', 'Screenshot (Shift + S)');
  await button.click();
  await expect.poll(() => taken).toEqual([{ program: 'custom:one' }]);
});

test('draws the frame of the bar, which a key makes see-through', async ({ page, context }) => {
  const { live } = await playGame(context);
  live.speed = 12_480;
  const sizes: unknown[] = [];
  await context.route('**/api/programs/small-window/size', async (route) => {
    sizes.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  const breaks = { minutes: 50, studiedSeconds: 3000, isDue: false, restingSince: null, crash: null };
  await context.route('**/api/breaks', (route) => route.fulfill({ json: breaks }));
  await page.setViewportSize({ width: 302, height: 44 });
  await page.goto('/small-window?bare');
  await expect(page.getByRole('region', { name: 'Timer' })).toContainText('1:02:05');
  await expect.poll(() => sizes).toEqual([{ width: 302, height: 44 }]);
  const frame = page.getByRole('main');
  const color = () => frame.evaluate((element) => getComputedStyle(element).backgroundColor);
  const region = (part: Locator) => part.evaluate((element) => getComputedStyle(element).getPropertyValue('app-region'));
  expect([await region(frame), await region(page.getByRole('button', { name: 'Log' }))]).toEqual(['drag', 'no-drag']);
  const solid = await color();
  // The desktop app does this.
  await page.evaluate(() => document.documentElement.toggleAttribute('data-see-through', true));
  expect(await color()).not.toBe(solid);
  await page.evaluate(() => document.documentElement.toggleAttribute('data-see-through', false));
  expect(await color()).toBe(solid);

  breaks.isDue = true;
  await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
  await expect.poll(() => sizes[sizes.length - 1]).toEqual({ width: 302, height: 80 });
});

test('resets the time of a game after a question', async ({ page, context }) => {
  const { session } = await playGame(context);
  let deleted = 0;
  await context.route('**/api/play-sessions/one', async (route) => {
    expect(route.request().method()).toBe('DELETE');
    deleted += 1;
    Object.assign(session, { _id: null, seconds: 0, characters: undefined });
    await route.fulfill({ status: 204 });
  });
  await page.addInitScript(() => {
    if (!localStorage.getItem('nihongo:session-target'))
      localStorage.setItem('nihongo:session-target', JSON.stringify({ kind: 'minutes', amount: 90, session: 'play:one' }));
  });
  await page.setViewportSize({ width: 302, height: 44 });
  await page.goto('/small-window?bare');
  const time = page.getByTitle('Reset the time');
  await expect(time).toHaveText('1:02:05');
  const question = page.getByRole('alertdialog', { name: 'Reset 1:02:05?' });

  // A try to drag the window at the time asks nothing.
  const box = (await time.boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 8, { steps: 4 });
  await page.mouse.up();
  await expect(question).toHaveCount(0);

  await time.click();
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(question.getByRole('button', { name: 'Reset' })).toBeInViewport({ ratio: 1 });
  await expect(question.getByText('Reset 1:02:05?')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  expect(deleted).toBe(0);

  await time.click();
  await question.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('region', { name: 'Timer' })).toContainText('0:00');
  await expect(question).toHaveCount(0);
  expect(deleted).toBe(1);
  // The target stays for the new time.
  const target = page.getByRole('progressbar', { name: 'Target' });
  await expect(target).toHaveAttribute('aria-valuetext', '0 of 90 min');
  Object.assign(session, { _id: 'two', seconds: 125 });
  await expect(target).toHaveAttribute('aria-valuetext', '2 of 90 min');
});

test('sets a target for a game on Home', async ({ page, context }) => {
  await playGame(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Target', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Characters' }).click();
  await dialog.getByRole('textbox', { name: 'Characters' }).fill('20000');
  await dialog.getByRole('button', { name: 'Set target' }).click();
  await expect(dialog).toHaveCount(0);
  const small = await openSmall(page);
  await expect(small.getByRole('progressbar', { name: 'Target' })).toHaveAttribute('aria-valuetext', '12,000 of 20,000 characters');
});

test('changes when the small window opens, its key, and its speed', async ({ page, context }) => {
  const { live } = await playGame(context);
  live.speed = 9800;
  const settings = { opens: true, key: 'Ctrl+F9' as string | null, isSupported: true, isTaken: false };
  await context.route('**/api/programs/small-window', async (route) => {
    if (route.request().method() !== 'PUT') return route.fulfill({ json: settings });
    Object.assign(settings, route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/settings?tab=computer');
  const card = page.getByRole('region', { name: 'Small timer window' });
  await card.getByRole('checkbox', { name: 'Open and close it with a linked game' }).click();
  await expect.poll(() => settings.opens).toBe(false);
  await card.getByRole('button', { name: 'Change the see-through key, now Ctrl+F9' }).click();
  await page.keyboard.press('Alt+t');
  await expect(card.getByRole('button', { name: 'Change the see-through key, now Alt+T' })).toBeVisible();
  await card.getByRole('button', { name: 'Turn off the see-through key' }).click();
  await expect.poll(() => settings.key).toBeNull();

  const small = await context.newPage();
  await small.goto('/small-window');
  await expect(small.getByText('9,800/h')).toBeVisible();
  await card.getByRole('checkbox', { name: 'Show the reading speed' }).click();
  await expect(small.getByText('9,800/h')).toHaveCount(0);
});
