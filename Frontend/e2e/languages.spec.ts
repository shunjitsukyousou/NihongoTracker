import type { Locator } from '@playwright/test';
import { addLog, choose, expect, test } from './test';

test('adds a language and shows its statistics alone', async ({ page, request }) => {
  await page.goto('/settings?tab=preferences');
  await choose(page, 'Add', 'Chinese');
  await page.getByText('Add', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove Chinese' })).toBeVisible();

  await addLog(request, { type: 'audio', time: 60, description: 'Japanese podcast' });
  await addLog(request, { type: 'audio', time: 120, description: 'Chinese podcast', language: 'zh' });

  await page.goto('/user/learner/stats');
  const chinese = page.getByRole('group', { name: 'Language of the statistics' }).getByRole('button', { name: 'Chinese' });
  const time = page.getByRole('region', { name: 'Progress' }).getByRole('button', { name: /^Time/ });
  await expect(time).toContainText('3 h');
  await chinese.click();
  await expect(time).toContainText('2 h');

  await page.reload();
  await expect(chinese).toHaveAttribute('aria-pressed', 'true');
  await expect(time).toContainText('2 h');
});

test('shows one language beside STEM', async ({ page, request }) => {
  await page.goto('/settings?tab=preferences');
  await choose(page, 'Add', 'Chinese');
  await page.getByText('Add', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove Chinese' })).toBeVisible();
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  await addLog(request, { type: 'audio', time: 60, description: 'Japanese podcast' });
  await addLog(request, { type: 'audio', time: 60, description: 'Japanese podcast', date: yesterday });
  await addLog(request, { type: 'audio', time: 120, description: 'Chinese podcast', language: 'zh' });
  const topics = await (await request.get('/api/stem/topics')).json();
  await request.post('/api/stem/logs', { data: { topics: [topics[0]._id], minutes: 30 } });
  const chinese = page.getByRole('group', { name: 'Language of the statistics' }).getByRole('button', { name: 'Chinese' });

  await page.goto('/user/learner/stats?period=total');
  const time = page.getByRole('region', { name: 'Time of both' });
  await expect(time).toContainText('4 h 30 min: languages 4 h, STEM 30 min');
  const streaks = page.getByRole('region', { name: 'Streaks' });
  await expect(streaks.getByRole('listitem')).toHaveText([/Japanese2 days/, /Chinese1 day/]);
  await expect(streaks).toContainText('2 days in a row');
  await chinese.click();
  await expect(time).toContainText('2 h 30 min: Chinese 2 h, STEM 30 min');

  // Home and the profile follow the same choice.
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Today', exact: true })).toContainText('2 h 30 minChinese 2 hSTEM 30 min');
  await page.goto('/user/learner');
  await expect(page.getByText('Chinese and STEM')).toBeVisible();

  // The levels follow the language, and the kind of study chooses their sides.
  const xpOf = (name: string) => page.getByRole('progressbar', { name: new RegExp(`^${name}: progress`) });
  const levels = await (await request.get('/api/levels')).json();
  const { ja, zh } = levels.languages.byLanguage;
  const done = ({ xp, levelXp }: { xp: number; levelXp: number }) => String(xp - levelXp);
  await expect(xpOf('Chinese')).toHaveAttribute('value', done(zh));
  await expect(xpOf('Listening')).toHaveAttribute('value', done(zh.listening));
  await expect(xpOf('STEM')).toBeVisible();
  await page.getByRole('group', { name: 'Language of the statistics' }).getByRole('button', { name: 'Japanese' }).click();
  await expect(xpOf('Japanese')).toHaveAttribute('value', done(ja));
  await expect(xpOf('Listening')).toHaveAttribute('value', done(ja.listening));
  const kind = page.getByRole('group', { name: 'Kind of study' });
  await kind.getByRole('button', { name: 'Languages', exact: true }).click();
  await expect(xpOf('STEM')).toHaveCount(0);
  await kind.getByRole('button', { name: 'STEM', exact: true }).click();
  await expect(xpOf('STEM')).toBeVisible();
  await expect(xpOf('Listening')).toHaveCount(0);
  await expect(chinese).toHaveCount(0);
  await kind.getByRole('button', { name: 'Both', exact: true }).click();
  await chinese.click();
  await expect(page.locator('[data-tip*="(today)"]')).toHaveAttribute('data-tip', /: 2 h 30 min: Chinese 2 h, STEM 30 min/);
});

test('suggests the language of the title in the log form', async ({ page, request }) => {
  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'zh'] } });
  const book = { type: 'book', mediaId: 'test-1', mediaData: { contentTitleNative: '活着' } };
  await addLog(request, { ...book, time: 60, language: 'zh' });
  await page.goto('/');
  await page.getByRole('article', { name: '活着' }).getByRole('button', { name: 'Log 活着' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Chinese', exact: true })).toBeVisible();
});

test('shows Chinese titles in a Chinese font', async ({ page, request }) => {
  const fontOf = (title: Locator) => title.evaluate((element) => getComputedStyle(element).fontFamily);
  const title = (name: string) => page.getByRole('article', { name }).getByRole('link', { name, exact: true }).first();
  const book = (id: string, name: string) => ({ type: 'book', time: 60, mediaId: id, mediaData: { contentTitleNative: name } });
  await addLog(request, { ...book('test-1', '骨与直'), language: 'zh' });
  await addLog(request, book('test-2', '骨と直'));
  await page.goto('/');

  const chinese = title('骨与直');
  await expect(chinese).toBeVisible();
  expect(await chinese.evaluate((element) => element.closest('[lang]')?.getAttribute('lang'))).toBe('zh');
  expect(await fontOf(chinese)).toContain('Microsoft YaHei');
  expect(await fontOf(chinese)).not.toContain('Noto Sans JP');
  expect(await fontOf(title('骨と直'))).toContain('Noto Sans JP');

  await page.goto('/book/test-1');
  const heading = page.getByRole('heading', { level: 1, name: '骨与直' });
  await expect(heading).toHaveAttribute('lang', 'zh');
  expect(await fontOf(heading)).toContain('Microsoft YaHei');
});

test('shows the languages beside each other', async ({ page, request }) => {
  await addLog(request, { type: 'vn', time: 60, chars: 9000, description: '物語' });
  await addLog(request, { type: 'audio', time: 60, description: 'Japanese podcast' });
  await page.goto('/user/learner/stats?tab=languages');
  const tabs = page.getByRole('group', { name: 'Part of the statistics' });
  // One language has nothing beside it.
  await expect(tabs.getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-pressed', 'true');
  await expect(tabs.getByRole('button', { name: 'Languages' })).toHaveCount(0);

  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'zh'] } });
  await addLog(request, { type: 'book', time: 40, chars: 4000, description: '书', language: 'zh' });
  await page.goto('/user/learner/stats?tab=languages');
  const table = page.getByRole('table', { name: 'Numbers of the languages' });
  const row = (name: string) => table.getByRole('row', { name: new RegExp(`^${name} \\d`) }).getByRole('cell');
  await expect(table.getByRole('columnheader')).toHaveText(['Japanese', 'Chinese']);
  await expect(row('Time')).toHaveText(['2 h', '40 min']);
  await expect(row('Part of the time')).toHaveText(['75%', '25%']);
  await expect(row('Characters per hour')).toHaveText(['9,000', '6,000']);
  await expect(page.getByRole('table', { name: 'Levels of the languages' }).getByRole('row')).toHaveCount(5);
  await expect(page.getByRole('img', { name: 'Time in Japanese and Chinese by date' }).locator('canvas')).toBeVisible();

  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('group', { name: 'Types' }).getByRole('button', { name: 'Audio' }).click();
  await expect(row('Part of the time')).toHaveText(['100%', '0%']);
});

test('gives a language its color', async ({ page, request }) => {
  await request.put('/api/users/me/immersion-languages', { data: { languages: ['ja', 'zh'] } });
  await addLog(request, { type: 'audio', time: 60, description: 'Chinese podcast', language: 'zh' });
  await page.goto('/settings?tab=preferences');
  await page.getByRole('button', { name: 'Color of Chinese' }).click();
  const colors = page.getByRole('group', { name: 'Colors for Chinese' });
  await expect(colors.getByRole('button', { name: 'orange' })).toHaveAttribute('aria-pressed', 'true');
  await colors.getByRole('button', { name: 'green' }).click();
  await expect(colors.getByRole('button', { name: 'green' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/user/learner/stats?tab=languages');
  const dot = page.getByRole('table', { name: 'Numbers of the languages' }).getByRole('columnheader', { name: 'Chinese' }).locator('span span');
  await expect(dot).toHaveCSS('background-color', 'rgb(22, 163, 74)');
});
