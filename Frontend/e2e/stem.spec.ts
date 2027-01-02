import type { Locator } from '@playwright/test';
import { expect, test } from './test';

test('edits the topic tree', async ({ page }) => {
  await page.goto('/stem/topics');
  await page.getByRole('button', { name: 'Topics below Math' }).click();
  await expect(page.getByText('Combinatorics')).toBeVisible();

  await page.getByRole('button', { name: 'Options for Combinatorics' }).click();
  await page.getByRole('menuitem', { name: 'Add below' }).click();
  const name = page.getByRole('textbox', { name: 'New topic below Combinatorics' });
  await name.fill('Own topic');
  await name.press('Enter');
  await expect(name).toHaveValue('');
  await name.fill('Own topic');
  await name.press('Enter');
  await expect(page.getByRole('alert')).toContainText('two topics with the name Own topic');
  await name.fill('Other topic');
  await name.press('Enter');
  await expect(page.getByText('Other topic')).toBeVisible();
  await name.press('Escape');

  const rows = page.getByRole('listitem').filter({ hasText: /^(Own topic|Other topic)/ });
  await page.getByRole('button', { name: 'Options for Other topic' }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(rows.first()).toContainText('Other topic');

  await page.getByRole('button', { name: 'Options for Other topic' }).click();
  await page.getByRole('menuitem', { name: 'Change parents' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('algebra');
  await dialog.getByRole('button', { name: /Algebra/ }).first().click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Also below Algebra')).toBeVisible();

  await page.getByRole('button', { name: 'Options for Own topic' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Own topic')).toHaveCount(0);

  await page.reload();
  await expect(page.getByText('Also below Algebra')).toBeVisible();
});

test('adds a resource with its sections', async ({ page }) => {
  await page.goto('/stem');
  await page.getByRole('button', { name: 'Add a resource' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Enter a title for the resource.')).toBeVisible();
  await expect(form.getByText('Select a level.')).toBeVisible();

  await form.getByRole('textbox', { name: 'Title' }).fill('Concrete Mathematics');
  await form.getByRole('textbox', { name: 'Authors' }).fill('Graham, Knuth, Patashnik');
  await form.getByRole('radio', { name: '×1.5' }).check();
  await form.getByRole('textbox', { name: 'Table of contents' }).fill('1 Sums\n  1.1 Notation\n  1.2 Recurrences\n2 Integers');
  await expect(form.getByText('4 sections')).toBeVisible();

  // A new topic, from inside the form.
  await form.getByRole('button', { name: 'Topic', exact: true }).click();
  const topics = page.getByRole('dialog').last();
  await topics.getByRole('searchbox').fill('Generating functions');
  await topics.getByRole('button', { name: /^Add/ }).click();
  await topics.getByRole('button', { name: 'Combinatorics' }).click();
  await topics.getByRole('button', { name: 'Select' }).click();
  await expect(form.getByRole('button', { name: 'Remove Generating functions' })).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: 'Concrete Mathematics' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['1 Sums', '1.1 Notation', '1.2 Recurrences', '2 Integers']);

  await page.getByRole('button', { name: 'Status of 1.1 Notation' }).click();
  await page.getByRole('option', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Status of 1.1 Notation' })).toHaveText('Done');

  await page.getByRole('button', { name: 'Options for 1.2 Recurrences' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const section = page.getByRole('dialog');
  await section.getByRole('textbox', { name: 'First page' }).fill('30');
  await section.getByRole('textbox', { name: 'Last page' }).fill('21');
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(section.getByRole('alert')).toBeVisible();
  await section.getByRole('textbox', { name: 'Last page' }).fill('41');
  await section.getByRole('textbox', { name: 'Exercises' }).fill('12');
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('p. 30 to 41 · 0 of 12 exercises')).toBeVisible();

  await page.getByRole('button', { name: 'Reorder' }).click();
  await page.getByRole('button', { name: 'Move 2 Integers up' }).click();
  await page.getByRole('button', { name: 'Save order' }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['2 Integers', '1 Sums', '1.1 Notation', '1.2 Recurrences']);

  // The list finds the resource by a topic above the one that it has.
  await page.getByRole('link', { name: 'Resources' }).first().click();
  await page.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Math', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Concrete Mathematics' })).toBeVisible();
  await page.getByRole('button', { name: 'Topic: Math' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Physics', exact: true }).click();
  await expect(page.getByText('No resource matches these filters.')).toBeVisible();
});

test('shows no media page for an unknown STEM address', async ({ page }) => {
  await page.goto('/stem/nothing');
  await expect(page.getByText('404')).toBeVisible();
});

test('fills a new resource from the book search', async ({ page }) => {
  let asked = '';
  // The tests have no internet, so the answer of the source comes from here.
  await page.route('**/api/media/search?*', (route) => {
    asked = new URL(route.request().url()).search;
    return route.fulfill({
      json: [{ contentId: 'gbooks-1', type: 'book', title: { contentTitleNative: 'Calculus' }, authors: ['Michael Spivak'], pageCount: 670 }],
    });
  });
  await page.goto('/stem/resources');
  await page.getByRole('button', { name: 'New resource' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByRole('searchbox', { name: 'Find a book' }).fill('spivak');
  await form.getByRole('searchbox', { name: 'Find a book' }).press('Enter');
  await form.getByRole('button', { name: /Calculus/ }).click();
  expect(asked).toContain('language=en');
  await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('Calculus');
  await expect(form.getByRole('textbox', { name: 'Authors' })).toHaveValue('Michael Spivak');
  await expect(form.getByRole('textbox', { name: 'Length' })).toHaveValue('670');

  // A form with changes asks before it closes.
  await form.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByText('No resources yet')).toBeVisible();
});

test('searches books in a chosen source', async ({ page }) => {
  const titles: Record<string, string> = { auto: 'Any book', 'open-library': 'Open book', 'google-books': 'Google book' };
  await page.route('**/api/media/search?*', (route) => {
    const source = new URL(route.request().url()).searchParams.get('source') ?? '';
    return route.fulfill({
      json: [{ contentId: source, type: 'book', title: { contentTitleNative: titles[source] }, authors: ['Michael Spivak'], pageCount: 670 }],
    });
  });
  const choose = async (area: Locator, name: string) => {
    await area.getByRole('button', { name: 'Book source' }).click();
    await page.getByRole('option', { name }).click();
  };
  await page.goto('/stem/resources');
  await page.getByRole('button', { name: 'New resource' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByRole('searchbox', { name: 'Find a book' }).fill('spivak');
  await form.getByRole('searchbox', { name: 'Find a book' }).press('Enter');
  await expect(form.getByRole('button', { name: /Any book/ })).toBeVisible();
  await choose(form, 'Google Books');
  await expect(form.getByRole('button', { name: /Google book/ })).toBeVisible();

  // The form for language logs starts with the last choice, and a new choice searches again.
  await page.goto('/log');
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await page.getByPlaceholder('Search for media...').fill('spivak');
  await expect(page.getByText('Google book', { exact: true })).toBeVisible();
  await choose(page.locator('form'), 'Open Library');
  await expect(page.getByText('Open book', { exact: true })).toBeVisible();
  await expect(page.getByText('Michael Spivak · 670 pages')).toBeVisible();
  await page.getByText('Open book', { exact: true }).click();
  await expect(page.getByPlaceholder('Search for media...')).toHaveValue('Open book');
});

test('says when no source of books answers', async ({ page }) => {
  // The server has no internet here, so this is its real answer.
  await page.goto('/stem/resources');
  await page.getByRole('button', { name: 'New resource' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByRole('searchbox', { name: 'Find a book' }).fill('spivak');
  await form.getByRole('searchbox', { name: 'Find a book' }).press('Enter');
  await expect(form.getByText('A media source did not answer. Try again later.')).toBeVisible();
  await expect(form.getByText('No books found.')).toBeHidden();
  await form.getByRole('button', { name: 'Book source' }).click();
  await page.getByRole('option', { name: 'Google Books' }).click();
  await expect(form.getByText('Google Books refused the search.')).toBeVisible();

  // The form for language logs has the same search.
  await page.goto('/log');
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await page.getByPlaceholder('Search for media...').fill('spivak');
  await expect(page.getByRole('alert').filter({ hasText: 'Google Books refused the search.' })).toBeVisible();
});

test('drags a chapter with its sections', async ({ page, request }) => {
  const added = await request.post('/api/stem/resources', { data: { title: 'Book', kind: 'textbook', level: 3 } });
  const { _id: id } = await added.json();
  await request.post(`/api/stem/resources/${id}/sections/bulk`, { data: { text: 'One\n  1.1\n  1.2\nTwo' } });
  await page.goto(`/stem/resources/${id}`);
  await page.getByRole('button', { name: 'Reorder' }).click();
  // The mouse reaches only what is in the window.
  await page.getByRole('button', { name: 'Save order' }).scrollIntoViewIfNeeded();
  const [from, to] = await Promise.all(
    ['Move Two', 'Move One'].map((name) => page.getByRole('button', { name, exact: true }).boundingBox()),
  );
  await page.mouse.move(from!.x + 20, from!.y + 20);
  await page.mouse.down();
  await page.mouse.move(to!.x + 20, to!.y + 10, { steps: 12 });
  await page.mouse.up();
  // `@dnd-kit` ignores clicks for 50 ms after a drop.
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Save order' }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Two', 'One', '1.1', '1.2']);
});

test('counts a book in a language for the language too', async ({ page, request }) => {
  await page.goto('/stem/resources');
  await page.getByRole('button', { name: 'New resource' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByRole('textbox', { name: 'Title' }).fill('線形代数入門');
  await form.getByRole('radio', { name: '×1', exact: true }).check();
  await form.getByRole('button', { name: 'Study in a language' }).click();
  await page.getByRole('option', { name: 'Japanese' }).click();
  await expect(form.getByText('XP of Japanese')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('In Japanese')).toBeVisible();

  const [book] = await (await request.get('/api/stem/resources')).json();
  const topics = await (await request.get('/api/stem/topics')).json();
  const topic = topics.find((other: { name: string }) => other.name === 'Linear algebra')._id;
  const log = { resourceId: book._id, topics: [topic], minutes: 40 };
  expect((await request.post('/api/stem/logs', { data: log })).ok()).toBe(true);
  await page.goto('/');
  const today = page.getByRole('region', { name: 'Today', exact: true });
  // Both sides together have the time once.
  await page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name: 'Both' }).click();
  await expect(today).toContainText('STEM 40 min');
  await expect(today).toContainText('Languages 0 min');
  await page.getByRole('group', { name: 'Kind of study' }).getByRole('button', { name: 'Languages' }).click();
  await expect(today).toContainText('40 min');
  await expect(page.getByRole('region', { name: 'Last 14 days' })).toContainText('1 day in a row');
});
