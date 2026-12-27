import { addLog, expect, test } from './test';

const LINK = 'https://www.example.com/news/1';

test('a link gives a reading log its title, and the log is in the immersion list', async ({ page, request }) => {
  await page.route('**/api/media/utils/link?**', (route) =>
    route.fulfill({
      json: {
        contentId: '', type: 'reading', title: { contentTitleNative: '猫の記事' }, authors: ['example.com'],
        contentImage: '/favicon.png', isAdult: false, link: LINK,
      },
    })
  );
  await page.goto('/log');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  const name = page.getByPlaceholder('https://... or a title');
  await name.fill(LINK);
  await expect(name).toHaveValue('猫の記事');
  await expect(page.getByRole('img', { name: 'Selected Media' })).toHaveAttribute('src', '/favicon.png');
  const author = page.getByLabel('Author (optional)');
  await expect(author).toHaveValue('example.com');
  await author.fill('夏目');
  await page.getByPlaceholder('Minutes').fill('20');
  const saved = page.waitForResponse((answer) => answer.url().endsWith('/api/logs') && answer.request().method() === 'POST');
  await page.getByRole('button', { name: 'Create Log' }).last().click();
  const { mediaId } = await (await saved).json();

  await page.goto('/user/learner/list');
  await expect(page.getByText('猫の記事').first()).toBeVisible();
  await page.goto(`/reading/${mediaId}`);
  await expect(page.getByText('夏目')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the page' })).toHaveAttribute('href', LINK);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit title' }).click();
  await page.getByRole('dialog').getByLabel('Author').fill('漱石');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('漱石')).toBeVisible();
  expect((await (await request.get(`/api/media/reading/${mediaId}`)).json()).link).toBe(LINK);
});

test('a reading log with only a name is in the immersion list', async ({ page, request }) => {
  await addLog(request, { type: 'reading', time: 30, description: '長い夜' });
  await page.goto('/user/learner/list');
  await expect(page.getByText('長い夜').first()).toBeVisible();
  await expect(page.getByText('Reading', { exact: true }).first()).toBeVisible();
});
