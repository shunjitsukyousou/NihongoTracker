import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext } from '@playwright/test';
import { expect, test as base } from './test';

const EXTENSION = fileURLToPath(new URL('../../Extension', import.meta.url));

interface Links {
  context: BrowserContext;
  /** The addresses that the app got. */
  asked: string[];
  /** If the app has the titles. */
  app: { opens: boolean };
}

/** A browser with the extension, and a small server in place of the desktop app. */
const test = base.extend<{ links: Links }>({
  // eslint-disable-next-line no-empty-pattern
  links: async ({}, use) => {
    const asked: string[] = [];
    const app = { opens: true };
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (part) => (body += part));
      request.on('end', () => {
        const url: string = JSON.parse(body).url;
        asked.push(url);
        const opened = app.opens && /\/(v|anime\/)\d+/.test(url);
        response.setHeader('content-type', 'application/json').end(JSON.stringify({ opened }));
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const folder = await mkdtemp(path.join(tmpdir(), 'nt-extension-'));
    const extension = path.join(folder, 'extension');
    await cp(EXTENSION, extension, { recursive: true });
    for (const name of ['manifest.json', 'background.js']) {
      const file = path.join(extension, name);
      // Several tests run at a time, so each one needs a port of its own.
      await writeFile(file, (await readFile(file, 'utf8')).replace(':3000', `:${(server.address() as AddressInfo).port}`));
    }
    const context = await chromium.launchPersistentContext(path.join(folder, 'profile'), {
      channel: 'chromium',
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    await context.route(/^https:/, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<a href="https://vndb.org/v11">Same tab</a> <a href="https://vndb.org/v12" target="_blank">New tab</a>',
      })
    );
    if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
    await use({ context, asked, app });
    await context.close();
    server.close();
    await rm(folder, { recursive: true, force: true });
  },
});

test('sends the page of a title to the app and returns to the link', async ({ links: { context, asked } }) => {
  const page = await context.newPage();
  await page.goto('https://example.com/');
  await page.getByText('Same tab').click();
  await expect.poll(() => asked).toEqual(['https://vndb.org/v11']);
  await expect(page).toHaveURL('https://example.com/');

  const opened = context.waitForEvent('page');
  await page.getByText('New tab').click();
  const tab = await opened;
  await expect.poll(() => tab.isClosed()).toBe(true);
  expect(asked).toEqual(['https://vndb.org/v11', 'https://vndb.org/v12']);
  await expect(page).toHaveURL('https://example.com/');
});

test('follows a site that changes its page without a load', async ({ links: { context, asked } }) => {
  const page = await context.newPage();
  await page.goto('https://anilist.co/home');
  await page.evaluate(() => {
    history.pushState(null, '', '/anime/1');
    history.replaceState(null, '', '/anime/1/Neko');
  });
  const titles = () => asked.filter((url) => url.includes('/anime/'));
  await expect.poll(titles).toEqual(['https://anilist.co/anime/1']);
  await expect(page).toHaveURL('https://anilist.co/home');
  expect(titles()).toHaveLength(1);
});

test('leaves the links of the app and the pages that the app does not have', async ({ links: { context, asked, app } }) => {
  const page = await context.newPage();
  await page.goto('https://anilist.co/anime/1#nihongotracker');
  // The site removes the mark.
  await page.evaluate(() => history.replaceState(null, '', '/anime/1/Neko'));
  app.opens = false;
  await page.goto('https://anilist.co/anime/2');
  await expect.poll(() => asked).toEqual(['https://anilist.co/anime/2']);
  await expect(page).toHaveURL('https://anilist.co/anime/2');
});

test('stops with its switch', async ({ links: { context, asked } }) => {
  const [worker] = context.serviceWorkers();
  await worker.evaluate('chrome.storage.local.set({ isOff: true })');
  const page = await context.newPage();
  await page.goto('https://vndb.org/v11');
  await page.goto('https://vndb.org/v12');
  await expect(page).toHaveURL('https://vndb.org/v12');
  expect(asked).toEqual([]);
});

test('shows how to add the extension', async ({ page }) => {
  await page.route('**/api/programs/browser-links', (route) => route.fulfill({ json: { extension: 'C:\\Apps\\extension' } }));
  await page.goto('/settings?tab=computer');
  const card = page.getByRole('region', { name: 'Links in your browser' });
  await expect(card).toContainText('C:\\Apps\\extension');
  await expect(card.getByRole('button', { name: 'Copy' })).toBeVisible();
});
