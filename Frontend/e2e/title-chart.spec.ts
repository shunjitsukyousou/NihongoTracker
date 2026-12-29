import type { APIRequestContext } from '@playwright/test';
import { addLog, expect, test } from './test';

test.use({ timezoneId: 'America/Sao_Paulo' });

const read = (request: APIRequestContext, id: string, date: string, more: Record<string, unknown> = {}) =>
  addLog(request, {
    type: 'vn', time: 60, chars: 9000, date: `${date}T15:00:00Z`, mediaId: id, mediaData: { contentTitleNative: '猫のゲーム' }, ...more,
  });

test('starts a short title with its progress, and shows no chart for one day', async ({ page, request }) => {
  await read(request, 'v1', '2026-01-05');
  await page.goto('/vn/v1');
  await expect(page.getByRole('region', { name: 'When you read it' })).toBeVisible();
  const chart = page.getByRole('region', { name: 'Activity Chart' });
  await expect(chart).toBeHidden();

  await read(request, 'v1', '2026-01-12');
  await read(request, 'v1', '2026-01-13', { unknownDate: true });
  await page.reload();
  await expect(chart).toContainText('Characters in total, Jan 5, 2026 to Jan 12, 2026');
  await expect(chart).toContainText('1 log has no date');
  await chart.getByRole('button', { name: 'Amount' }).click();
  await chart.getByRole('button', { name: 'Time' }).click();
  await expect(chart).toContainText('Time per day, Jan 5, 2026 to Jan 12, 2026');
  await expect(chart.getByRole('button', { name: 'Episodes' })).toBeHidden();
});

test('opens the days of a month of a long title', async ({ page, request }) => {
  await read(request, 'v1', '2025-07-05');
  await read(request, 'v1', '2025-07-20');
  await read(request, 'v1', '2026-03-10');
  await page.goto('/vn/v1');
  const chart = page.getByRole('region', { name: 'Activity Chart' });
  await expect(chart).toContainText('Characters per month, Jul 5, 2025 to Mar 10, 2026');

  // The first bar with the mouse. Nine months share the width.
  const canvas = chart.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const { width, height } = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: width * 0.1, y: height * 0.6 } });
  await expect(chart).toContainText('Characters per day, Jul 1, 2025 to Jul 31, 2025');
  await chart.getByRole('button', { name: 'Show all' }).click();
  await expect(chart).toContainText('Characters per month');

  // The last bar with the keys. A month without a log does not open.
  await canvas.focus();
  await canvas.press('ArrowLeft');
  for (let month = 0; month < 9; month += 1) await canvas.press('ArrowRight');
  await canvas.press('ArrowLeft');
  await canvas.press('Enter');
  await expect(chart).toContainText('Characters per month');
  await canvas.press('ArrowRight');
  await canvas.press('Enter');
  await expect(chart).toContainText('Characters per day, Mar 1, 2026 to Mar 31, 2026');
});
