import { addLog, choose, expect, test } from './test';

test('logs the time of a deck with the options of the other logs', async ({ page, request }) => {
  const answer = await request.post('/api/anki/decks', { data: { name: 'Mining', language: 'ja' } });
  expect(answer.ok()).toBe(true);
  await page.goto('/anki');
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Quick Log' });
  await expect(form.getByPlaceholder('Description').first()).toHaveValue('Mining');
  await form.getByPlaceholder('Hours').fill('1');
  await form.getByPlaceholder('Minutes').fill('5');
  await form.getByRole('checkbox', { name: 'Advanced Options' }).check();
  await form.getByRole('textbox', { name: 'Date' }).fill('2026-03-01');
  await form.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(form).toBeHidden();

  const [saved] = await (await request.get('/api/users/learner/logs')).json();
  expect(saved).toMatchObject({ type: 'anki', time: 65, xp: 146, mediaTitle: 'Mining', dayOnly: true });
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Mining' });
  await expect(log).toContainText('Time: 1h 5m');
  await expect(log).toContainText('146 XP');
});

test('edits an old Anki log, which has the type Other', async ({ page, request }) => {
  await addLog(request, { type: 'other', time: 60, description: 'Anki: Mining' });
  await page.goto('/user/learner');
  const log = page.getByRole('article', { name: 'Log entry: Anki: Mining' });
  await expect(log).toContainText('Time: 1h 0m');
  const form = page.getByRole('dialog').filter({ hasText: 'Update Log' });
  const openEdit = async () => {
    await log.getByRole('button', { name: 'Log options' }).click();
    await log.getByRole('button', { name: 'Edit', exact: true }).click();
  };

  await openEdit();
  await form.getByPlaceholder('Minutes').fill('30');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  await expect(log).toContainText('Time: 1h 30m');

  await openEdit();
  await choose(page, 'Other', 'Anki');
  await form.getByRole('button', { name: 'Update Log' }).click();
  await expect(form).toBeHidden();
  await expect(log).toContainText('202 XP');
});
