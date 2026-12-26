import { addLog, choose, expect, test } from './test';

const year = new Date().getFullYear();
/** A day of the year before, so the day of the test changes nothing. */
const at = (day: string) => `${year - 1}-${day}T12:00:00.000Z`;

test('shows the year of languages, of STEM, and of both', async ({ page, request }) => {
  const topics = await (await request.get('/api/stem/topics')).json();
  const idOf = (name: string) => topics.find((other: { name: string }) => other.name === name)._id as string;
  const data = { title: 'Calculus', kind: 'textbook', level: 3, topics: [idOf('Algebra')] };
  const book = (await (await request.post('/api/stem/resources', { data })).json())._id;
  const exercises = ['right', 'wrong'].map((result, index) => ({
    where: { number: index + 1 }, topics: [idOf('Algebra')], difficulty: 3, result,
  }));
  const log = (fields: object) => request.post('/api/stem/logs', { data: fields });
  await log({ resourceId: book, minutes: 180, date: at('03-10'), exercises });
  await log({ topics: [idOf('Dynamics')], minutes: 60, date: at('03-11') });
  const [, second] = await (await request.get('/api/stem/exercises')).json();
  await request.post(`/api/stem/exercises/${second._id}/attempts`, { data: { result: 'wrong', date: at('05-01') } });
  await request.patch(`/api/stem/resources/${book}`, { data: { status: 'finished' } });
  await addLog(request, { type: 'audio', time: 120, description: 'Podcast', date: at('04-01') });

  const scope = (name: string) =>
    page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name, exact: true }).click();
  const card = (name: string) => page.getByRole('article', { name: `${name} Wrapped` });
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast', date: at('03-10') });
  await page.goto('/user/learner/wrapped');
  const both = page.getByRole('article');
  await expect(both).toHaveAccessibleName(`Wrapped ${year}`);
  await choose(page, 'Year', String(year - 1));
  await expect(both).toHaveAccessibleName(`Wrapped ${year - 1}`);
  await expect(both).toContainText('7 hours of study');
  await expect(both).toContainText('Languages · 3hSTEM · 4h');
  await expect(both).toContainText(/Days active4\/36[56]/);
  await expect(both).toContainText('Days with both1');
  await expect(both).toContainText('Longest streak of both1 day');
  await expect(both).toContainText('Most active dayMar 10');
  await expect(both).toContainText('Achievements');
  await expect(both).toContainText('Calculus3 h · 2 new exercises');

  // The recap of one month. The other year keeps the month.
  await choose(page, 'Month', 'March');
  await expect(both).toHaveAccessibleName(`Recap March ${year - 1}`);
  await expect(both).toContainText('5 hours of study');
  await expect(both).toContainText('Days active2/31');
  await expect(both).toContainText('Daily activity');
  await expect(both).toContainText('New');
  await page.reload();
  await expect(both).toHaveAccessibleName(`Recap March ${year - 1}`);
  const recap = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  expect((await recap).suggestedFilename()).toBe(`study-recap-learner-${year - 1}-03.png`);
  await choose(page, 'Month', 'Whole year');
  await expect(both).toHaveAccessibleName(`Wrapped ${year - 1}`);

  await scope('Languages');
  await expect(card('Nihongo')).toContainText('3 hours of immersion');
  await expect(card('Nihongo')).toContainText('Achievements');
  await expect(card('Nihongo')).not.toContainText('Percentile');

  await scope('STEM');
  await expect(card('Nihongo')).toHaveCount(0);
  await expect(card('STEM')).toContainText('4 hours of study');
  await expect(card('STEM')).toContainText('Longest streak2 days');
  await expect(card('STEM')).toContainText('Most active dayMar 10');
  await expect(card('STEM')).toContainText('Right first try');
  await expect(card('STEM')).toContainText('Algebra3 h · 2 new exercises');
  await expect(card('STEM')).toContainText('Exercise 2CalculusWrong 2 times');
  await expect(card('STEM')).toContainText('First year');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe(`stem-wrapped-learner-${year - 1}.png`);

  // The book was marked as finished in this year.
  await choose(page, 'Year', String(year));
  await expect(card('STEM')).toContainText('Resources finished1');
  await expect(card('STEM')).toContainText('-100%');
  await scope('Languages');
  await expect(card('STEM')).toHaveCount(0);
  await expect(card('Nihongo')).toBeVisible();
});

test('makes a poster of the finished titles', async ({ page, request }) => {
  const finish = async (mediaId: string, title: string, day: string, fields: object = {}) => {
    const mediaData = { contentTitleNative: title, ...fields };
    await addLog(request, { type: 'vn', time: 60, mediaId, mediaData, date: at(day) });
    const data = { type: 'vn', mediaId, status: 'completed', completedAt: at(day) };
    expect((await request.post('/api/users/media/status', { data })).ok()).toBe(true);
  };
  await finish('v2', '犬の話', '05-01');
  await finish('v1', '猫の話', '03-01');
  await page.goto(`/user/learner/wrapped?year=${year - 1}`);
  await page.getByRole('button', { name: 'Covers' }).click();
  const poster = page.getByRole('article', { name: `Finished in ${year - 1}` });
  await expect(poster).toContainText('2 titles finished');
  await expect(poster.getByRole('link')).toHaveText(['猫の話', '犬の話']);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe(`covers-learner-${year - 1}.png`);

  // The choice of the period keeps the view.
  await choose(page, 'Month', 'April');
  await expect(page.getByRole('article')).toContainText('No title finished this month.');
  await page.getByRole('button', { name: 'Summary' }).click();
  await expect(page.getByRole('article')).toHaveAccessibleName(`Recap April ${year - 1}`);
});
