import { expect, test } from './test';

test('follows the road of Math', async ({ page }) => {
  await page.goto('/stem');
  await page.getByRole('navigation', { name: 'STEM' }).getByRole('link', { name: 'Map' }).click();
  await expect(page.getByText('19 modules, 0 of 388 skills done')).toBeVisible();
  const road = page.getByRole('region', { name: 'Road' });
  const stops = road.getByRole('button');
  const names = await stops.evaluateAll((all) => all.map((stop) => stop.textContent?.match(/[A-Z][a-z A-Z]+?(?=0 of)/)?.[0]));
  expect(names).toEqual([
    'Algebra', 'Sets and logic', 'Functions', 'Geometry', 'Trigonometry', 'Sequences', 'Combinatorics', 'Vectors',
    'Complex numbers', 'Calculus', 'Infinite series', 'Linear algebra', 'Multivariable calculus', 'Vector calculus',
    'Differential equations', 'Fourier and Laplace transforms', 'Probability and statistics', 'Number theory',
    'Numerical methods',
  ]);

  // What a module needs, and a shorter road to it.
  await stops.filter({ hasText: 'Infinite series' }).click();
  const panel = page.getByRole('complementary', { name: 'Infinite series' });
  await expect(panel.getByRole('region', { name: 'Take first' }).getByRole('button', { name: 'Calculus' })).toBeVisible();
  await page.getByRole('button', { name: 'Road to' }).click();
  await page.getByRole('option', { name: 'Differential equations' }).click();
  await expect(page.getByText('15 modules, 0 of 177 skills done')).toBeVisible();
  await page.reload();
  await expect(stops).toHaveCount(15);

  // The next skill moves on after a mark, and the topic page has the same mark.
  const next = page.getByRole('region', { name: 'Next skill' });
  const first = await next.getByRole('heading').innerText();
  await next.getByRole('button', { name: 'I know this' }).click();
  await expect(next.getByRole('heading')).not.toHaveText(first);
  await expect(page.getByText('15 modules, 1 of 177 skills done')).toBeVisible();
  await stops.filter({ hasText: 'Algebra' }).first().click();
  await page.getByRole('button', { name: 'See its skills' }).click();
  await expect(page.getByRole('heading', { name: 'Algebra', level: 1 })).toBeVisible();
  await stops.filter({ hasText: first }).click();
  await page.getByRole('complementary', { name: first }).getByRole('link', { name: 'Open topic' }).click();
  await expect(page.getByRole('button', { name: 'I know this' })).toHaveAttribute('aria-pressed', 'true');

  // Back returns to the same skill, then to the whole road.
  await page.goBack();
  await expect(page.getByRole('complementary', { name: first })).toBeVisible();
  await page.getByRole('link', { name: 'All modules' }).click();
  await expect(stops).toHaveCount(15);
});

test('opens the panel over the road in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/stem/map');
  const panel = page.getByRole('complementary');
  await expect(page.getByRole('region', { name: 'Road' }).getByRole('button')).toHaveCount(19);
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: /^2\s*Sets and logic/ }).click();
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('opens a module with a double click, and returns to its skill after a quiz', async ({ page }) => {
  await page.goto('/stem/map');
  const road = page.getByRole('region', { name: 'Road' });
  await road.getByRole('button', { name: /Geometry/ }).dblclick();
  await expect(page.getByRole('heading', { name: 'Geometry', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('complementary', { name: 'Geometry' })).toBeVisible();
  await road.getByRole('button', { name: /Geometry/ }).dblclick();

  await expect(road.getByRole('button', { name: /Ellipse/ })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY), 'a module opens at its top').toBe(0);
  const stop = road.getByRole('button', { name: /Ellipse/ });
  await stop.click();
  await page.getByRole('complementary', { name: 'Ellipse' }).getByRole('link', { name: 'Quiz' }).click();
  const chat = page.getByRole('list', { name: 'Messages' });
  await expect(chat.getByText(/1 of 10$/)).toBeVisible();
  const back = chat.getByRole('link', { name: 'Back to the map' });
  await expect(back).toHaveCount(0);
  const message = page.getByRole('textbox', { name: 'Message #math' });
  for (const text of ['stop', 's']) {
    await message.fill(text);
    await message.press('Enter');
  }
  await expect(chat.getByText('You started this quiz from Ellipse on the map.')).toBeVisible();
  await back.click();
  await expect(page.getByRole('heading', { name: 'Geometry', level: 1 })).toBeVisible();
  await expect(stop).toHaveAttribute('aria-pressed', 'true');
  await expect(stop).toBeInViewport();
});

test('opens a module with a double click in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/stem/map');
  await page.getByRole('button', { name: /^2\s*Sets and logic/ }).dblclick();
  await expect(page.getByRole('heading', { name: 'Sets and logic', level: 1 })).toBeVisible();
});
