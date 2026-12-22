import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import { FRONTEND, PROGRAM } from './paths';

/** Nothing listens here, so AniList, VNDB, and the other sources always fail in the same way. */
const NO_INTERNET = 'http://127.0.0.1:9';

function startServer(data: string) {
  return spawn(PROGRAM, {
    env: {
      ...process.env,
      DATA_PATH: data,
      FRONTEND_PATH: FRONTEND,
      HOST: '127.0.0.1',
      PORT: '0',
      LOCAL_USERNAME: 'learner',
      MEDIA_CACHE_ENABLED: 'false',
      ANKICONNECT_URL: '',
      HTTP_PROXY: NO_INTERNET,
      HTTPS_PROXY: NO_INTERNET,
      ALL_PROXY: NO_INTERNET,
      NO_PROXY: '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

async function addressOf(server: ChildProcess): Promise<string> {
  for await (const line of createInterface({ input: server.stdout! })) {
    const url = line.match(/^Server on (http\S+)/)?.[1];
    if (url) return url;
  }
  throw new Error('The server stopped before it opened a port.');
}

/** Each test gets a server of its own with an empty database, and fails when the page throws. */
export const test = base.extend<{ pageErrors: void }>({
  // Playwright needs the empty pattern for a fixture that uses no other one.
  // eslint-disable-next-line no-empty-pattern
  baseURL: async ({}, run) => {
    const data = await mkdtemp(join(tmpdir(), 'nihongotracker-test-'));
    const server = startServer(data);
    try {
      await run(await addressOf(server));
    } finally {
      if (server.exitCode === null && server.kill()) await once(server, 'exit');
      await rm(data, { recursive: true, force: true, maxRetries: 5 });
    }
  },
  /** Starts on Home, as the app does. Home loads the account, and a profile page does not. */
  page: async ({ page }, run) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Create log' }).or(page.getByRole('button', { name: 'Create log' })).first()).toBeVisible();
    await run(page);
  },
  pageErrors: [
    async ({ page }, run) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await run();
      expect(errors, 'errors of the page').toEqual([]);
    },
    { auto: true },
  ],
});

/** Adds a log through the API, for a test that is not about the form. */
export async function addLog(request: APIRequestContext, log: Record<string, unknown>) {
  const answer = await request.post('/api/logs', { data: { date: new Date().toISOString(), ...log } });
  expect(answer.ok(), await answer.text()).toBe(true);
}

/** Selects an option of `DropdownSelect`, which is a button with a list. */
export async function choose(page: Page, name: string, option: string) {
  await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-haspopup="listbox"]')).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

export { expect };
