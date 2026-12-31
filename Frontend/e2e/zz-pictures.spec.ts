import { test } from './test';

test.use({ deviceScaleFactor: 2 });

test('pictures', async ({ page, context }) => {
  const live = { seconds: 948, speed: 12480 as number | null, counts: true, _id: 'one' as string | null };
  const base = {
    program: 'vn:v1', mediaId: 'v1', type: 'vn', logType: null, open: true, characters: 3200,
    media: { contentId: 'v1', type: 'vn', title: { contentTitleNative: '死月妖花〜四月八日〜' }, originalLanguage: 'ja', isAdult: false },
  };
  const breaks = { minutes: 50, studiedSeconds: 3000, isDue: false, restingSince: null, crash: null };
  await context.route('**/api/programs/status', (route) => route.fulfill({ json: { tracking: true, canPick: false } }));
  await context.route('**/api/breaks', (route) => route.fulfill({ json: breaks }));
  await context.route('**/api/play-sessions/current', (route) => route.fulfill({ json: { ...base, ...live } }));
  await context.route('**/api/programs/small-window', (route) =>
    route.fulfill({ json: { opens: true, key: 'Ctrl+F9', isSupported: true, isTaken: false } }));
  const shoot = async (name: string, target = page.locator('body')) => {
    await page.waitForTimeout(1500);
    console.log(`PNG ${name} ${(await target.screenshot()).toString('base64')} END`);
  };
  await page.setViewportSize({ width: 270, height: 44 });
  await page.goto('/small-window?bare');
  await shoot('bar');
  Object.assign(live, { seconds: 0, speed: null, counts: false, _id: null });
  await shoot('after-log');
  Object.assign(live, { seconds: 5025, speed: 12480, counts: true, _id: 'one' });
  await shoot('hours');
  Object.assign(breaks, { isDue: true });
  await page.setViewportSize({ width: 270, height: 80 });
  await page.waitForTimeout(1500);
  await shoot('break');
  Object.assign(breaks, { isDue: false });
  await page.waitForTimeout(2500);
  Object.assign(live, { seconds: 948 });
  await page.setViewportSize({ width: 480, height: 150 });
  await page.addStyleTag({ content: `
    main { width: 270px !important; height: 44px !important; margin: 16px; }
    body { background: linear-gradient(#5b86b5, #e9c9a6 60%, #6b5a4a) !important; }
    body::after { content: '「この花、いつから咲いていたの？」'; position: fixed; left: 24px; top: 26px; font-size: 20px; color: white; text-shadow: 0 1px 2px black; z-index: -1; }` });
  await shoot('over-a-game');
  await page.evaluate(() => document.documentElement.toggleAttribute('data-see-through', true));
  await shoot('see-through');
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto('/settings?tab=computer');
  await shoot('settings', page.getByRole('region', { name: 'Small timer window' }));
});
