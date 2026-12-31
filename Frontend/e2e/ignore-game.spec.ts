import { expect, test } from './test';

test('ignores a detected game and shows it again', async ({ page }) => {
  // The tests have no focused window, so the page gets the game from here.
  const game = {
    _id: 'c:\\games\\sakura.exe',
    process: 'sakura.exe',
    path: 'C:\\Games\\sakura.exe',
    title: '桜の詩',
    query: '桜の詩',
    engine: null,
    seconds: 600,
    firstSeenAt: '2026-12-20T10:00:00.000Z',
    lastSeenAt: '2026-12-20T10:10:00.000Z',
  };
  let ignored = false;
  await page.route('**/api/programs/status', (route) =>
    route.fulfill({ json: { tracking: true, canPick: false, chibipop: null } }));
  await page.route('**/api/programs/detected', (route) => route.fulfill({ json: ignored ? [] : [game] }));
  await page.route('**/api/programs/ignored', (route) => {
    if (route.request().method() !== 'PUT') return route.fulfill({ json: ignored ? [game] : [] });
    const body = route.request().postDataJSON();
    expect(body.id).toBe(game._id);
    ignored = body.ignored;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/');
  const heading = page.getByRole('heading', { name: 'New game detected' });
  const ignore = page.getByRole('button', { name: 'Ignore 桜の詩' });
  await ignore.click();
  await expect(heading).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(heading).toBeVisible();

  await ignore.click();
  await expect(heading).toHaveCount(0);
  await page.goto('/programs');
  await page.getByRole('button', { name: 'Stop ignoring 桜の詩' }).click();
  await expect(page.getByRole('heading', { name: 'Ignored games' })).toHaveCount(0);
  await page.goto('/');
  await expect(heading).toBeVisible();
});
