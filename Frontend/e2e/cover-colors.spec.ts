import type { Page } from '@playwright/test';
import { addLog, expect, test } from './test';

const color = (page: Page, name: string) =>
  page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), name);

test('takes the colors of the app from the cover of the current title', async ({ page, request }) => {
  await page.route('**/api/media/utils/avgcolor*', (route) => {
    const isGray = route.request().url().includes('gray');
    return route.fulfill({ json: { value: [90, 90, 90, 255], hue: isGray ? null : 150 } });
  });
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  const read = (mediaId: string, date: string, image: string) =>
    addLog(request, { type: 'vn', time: 60, date, mediaId, mediaData: { contentTitleNative: mediaId, contentImage: `https://cover.test/${image}` } });
  const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  await read('green', at(60), 'green.jpg');

  await page.goto('/');
  await expect.poll(() => color(page, '--color-primary')).toContain(' 150)');

  await page.goto('/settings?tab=preferences');
  const choice = page.getByRole('checkbox', { name: 'Colors from the cover of your current title' });
  await choice.uncheck();
  await expect.poll(() => color(page, '--color-primary')).not.toContain(' 150)');
  await page.reload();
  await expect(choice).not.toBeChecked();
  await choice.check();
  await expect.poll(() => color(page, '--color-primary')).toContain(' 150)');

  // A gray cover has no color to give.
  await read('gray', at(5), 'gray.jpg');
  await page.reload();
  await expect.poll(() => color(page, '--color-primary')).not.toContain(' 150)');
});

test('keeps the text easy to read with each hue', async ({ page }) => {
  await page.goto('/');
  const worst = await page.evaluate(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'dark');
    root.setAttribute('data-cover-colors', '');
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const luminance = (name: string) => {
      canvas.fillStyle = getComputedStyle(root).getPropertyValue(name);
      canvas.fillRect(0, 0, 1, 1);
      const [red, green, blue] = [...canvas.getImageData(0, 0, 1, 1).data].map((part) =>
        part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4
      );
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const contrast = (a: string, b: string) => {
      const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };
    let lowest = Infinity;
    for (let hue = 0; hue < 360; hue += 5) {
      for (const part of ['', '-secondary', '-accent']) root.style.setProperty(`--cover-hue${part}`, String(hue));
      for (const name of ['primary', 'secondary', 'accent'])
        lowest = Math.min(lowest, contrast(`--color-${name}`, `--color-${name}-content`), contrast(`--color-${name}`, '--color-base-100'));
      lowest = Math.min(lowest, contrast('--color-base-content', '--color-base-100'));
    }
    return lowest;
  });
  expect(worst).toBeGreaterThan(4.5);
});
