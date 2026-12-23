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
  const hours = (count: number) => page.getByText(`${count} hours`, { exact: true });
  await expect(hours(3).first()).toBeVisible();
  await chinese.click();
  await expect(hours(2).first()).toBeVisible();
  await expect(hours(3)).toHaveCount(0);

  await page.reload();
  await expect(chinese).toHaveAttribute('aria-pressed', 'true');
  await expect(hours(2).first()).toBeVisible();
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
  await expect(streaks.getByRole('listitem')).toHaveText([/All languages2 days/, /Japanese2 days/, /Chinese1 day/]);
  await chinese.click();
  await expect(time).toContainText('2 h 30 min: Chinese 2 h, STEM 30 min');

  // Home and the profile follow the same choice.
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'All study today' })).toContainText('2 h 30 minChinese 2 hSTEM 30 min');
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
