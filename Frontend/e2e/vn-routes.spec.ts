import type { APIRequestContext } from '@playwright/test';
import { addLog, expect, test } from './test';

async function addVn(request: APIRequestContext, routes: Record<string, unknown>[]) {
  const vn = await (await request.post('/api/own-titles', { data: { type: 'vn', name: '雪の詩' } })).json();
  const ids: string[] = [];
  for (const route of routes) {
    const answer = await request.post(`/api/vn-routes/media/${vn.contentId}`, { data: { type: 'main', spoiler: 0, ...route } });
    expect(answer.ok(), await answer.text()).toBe(true);
    ids.push((await answer.json()).routeId);
  }
  return { vn: vn.contentId as string, ids };
}

test('puts the routes in an order and shows the next one', async ({ page, request }) => {
  const { vn, ids } = await addVn(request, [{ name: 'Yuki' }, { name: 'Sora' }, { name: 'Umi', spoiler: 2 }]);
  await page.goto(`/vn/${vn}/learner/characters`);
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Order to play' }) });
  const rows = section.getByRole('listitem');
  await expect(rows).toHaveText([/1\. Yuki.*Next/, /2\. Sora/, /3\. Hidden route/]);

  const saved = page.waitForResponse((answer) => answer.url().endsWith('/order'));
  await section.getByRole('button', { name: 'Move 2. Sora' }).focus();
  await page.keyboard.press('Space');
  // The drag with the keyboard starts in the next frame.
  await expect(section.getByRole('button', { name: 'Move 2. Sora' })).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await saved;
  await expect(rows).toHaveText([/1\. Sora.*Next/, /2\. Yuki/, /3\. Hidden route/]);

  await addLog(request, { type: 'vn', time: 10, mediaId: vn, vnRoute: ids[1] });
  for (const id of ids.slice(0, 2)) await request.put(`/api/vn-routes/${id}/completion`);
  await page.goto(`/vn/${vn}/learner`);
  await expect(page.getByText('Next route:')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Hidden route' })).toBeVisible();
  await expect(page.getByText('Umi')).toHaveCount(0);
});

test('links the routes on the map and hides a spoiler', async ({ page, request }) => {
  const { vn, ids } = await addVn(request, [{ name: 'True end', spoiler: 1 }, { name: 'Yuki' }]);
  await page.goto(`/vn/${vn}/learner/characters`);
  const map = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Route map' }) });
  await map.getByRole('button', { name: 'Hidden route' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Show this route' }).click();
  await expect(dialog.getByRole('heading', { name: 'True end' })).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Yuki' }).click();
  await expect(dialog.getByRole('checkbox', { name: 'Yuki' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(map.locator('svg path')).not.toHaveCount(0);

  await map.getByRole('button', { name: 'Yuki' }).click();
  await dialog.getByRole('checkbox', { name: 'True end' }).click();
  await expect(page.getByText('These routes would wait for each other')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'True end' })).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(dialog.getByRole('button', { name: 'Finished', exact: true })).toBeVisible();
  const list = await (await request.get(`/api/vn-routes/media/${vn}`)).json();
  expect(list.nextRouteId).toBe(ids[0]);
  await page.keyboard.press('Escape');
});
