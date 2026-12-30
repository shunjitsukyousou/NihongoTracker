import { addLog, expect, test } from './test';

/** Each main page with its heading. A page that throws shows the error page, without this heading. */
const PAGES: [path: string, heading: string | RegExp][] = [
  ['/', 'Continue'],
  ['/log', 'Log Your Immersion'],
  ['/browse', 'Browse'],
  ['/lists', 'Lists'],
  ['/user/learner', 'Profile Stats'],
  ['/user/learner/stats', 'Statistics'],
  ['/user/learner/wrapped', 'All study'],
  ['/user/learner/list', '猫の本'],
  ['/user/learner/lists', 'Lists'],
  ['/user/learner/goals', "learner's Goals"],
  ['/user/learner/achievements', "learner's Achievements"],
  ['/book/test-1', '猫の本'],
  ['/notifications', 'All notifications'],
  ['/recommendations', 'For your level'],
  ['/day', /day, /],
  ['/programs', 'Programs'],
  ['/anki', 'Anki'],
  ['/log-check', 'Check your logs'],
  ['/deleted-logs', 'Deleted logs'],
  ['/bring-back', 'Bring back from a backup'],
  ['/check-up', 'App check-up'],
  ['/whats-new', "What's new"],
  ['/stem', 'STEM'],
  ['/stem/reviews', 'Reviews'],
  ['/stem/practice', 'Practice'],
  ['/stem/mistakes', 'Mistakes'],
  ['/stem/session', 'No active timer'],
  ['/stem/stats', 'Statistics'],
  ['/stem/resources', 'Resources'],
  ['/stem/topics', 'Topics'],
  ['/stem/logs', 'Logs'],
  ['/settings', 'Profile Layout'],
  ['/settings?tab=customization', 'Avatar frame'],
  ['/settings?tab=account', 'Account'],
  ['/settings?tab=preferences', 'Languages'],
  ['/settings?tab=keybindings', 'Keybindings'],
  ['/settings?tab=advanced', 'Backup'],
  ['/settings?tab=computer', 'Data folder'],
];

test('opens each main page', async ({ page, request }) => {
  test.slow();
  await addLog(request, { type: 'audio', time: 30, description: 'Podcast' });
  await addLog(request, { type: 'book', time: 60, pages: 40, mediaId: 'test-1', mediaData: { contentTitleNative: '猫の本' } });
  for (const [path, heading] of PAGES) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect.soft(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    });
  }
});
