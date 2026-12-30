import type { Page } from '@playwright/test';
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

test('shows a tracked program in the small window and logs it in the main one', async ({ page, context }) => {
  // The tests have no programs, so the pages get the session from here.
  const session = {
    _id: 'one',
    program: 'custom:one',
    mediaId: 'one',
    type: 'custom',
    logType: 'vn',
    media: { contentId: 'one', type: 'custom', title: { contentTitleNative: 'Game one' }, isAdult: false },
    startedAt: '2026-12-20T10:00:00.000Z',
    lastSeenAt: '2026-12-20T12:00:00.000Z',
    seconds: 3725,
    characters: 12_000,
    open: true,
  };
  await context.route('**/api/programs/status', (route) => route.fulfill({ json: { tracking: true, canPick: false } }));
  await context.route('**/api/programs/detected', (route) => route.fulfill({ json: [] }));
  await context.route('**/api/play-sessions', (route) => route.fulfill({ json: [session] }));
  let counts = true;
  let speed: number | null = null;
  const usualSpeed = { speed: 8750, ofTitle: true };
  await context.route('**/api/play-sessions/current', (route) => route.fulfill({ json: { ...session, counts, speed, ...(speed && { usualSpeed }) } }));

  await page.goto('/');
  const small = await openSmall(page);
  const timer = small.getByRole('region', { name: 'Timer' });
  await expect(timer.getByRole('heading')).toHaveText('Game one');
  await expect(timer).toContainText('1:02:05');
  await expect(timer).toContainText('12,000 characters');
  await expect(timer).not.toContainText('Paused');
  await expect(timer).not.toContainText('chars/h');
  speed = 9800;
  await expect(timer).toContainText('9,800');
  await expect(timer).toContainText('12% faster');
  await timer.getByRole('button', { name: 'Hide the reading speed' }).click();
  await expect(timer).not.toContainText('9,800');
  await expect(timer).not.toContainText('characters');
  await small.reload();
  await timer.getByRole('button', { name: 'Show the reading speed' }).click();
  await expect(timer).toContainText('9,800');
  counts = false;
  await expect(timer).toContainText('Paused');

  await page.goto('/browse');
  // The page takes the call of the small window only after it loads.
  await expect(page.getByRole('heading', { name: 'Browse' }).first()).toBeVisible();
  await timer.getByRole('button', { name: 'Log' }).click();
  await expect(page).toHaveURL(/\/log$/);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/browse$/);
});
