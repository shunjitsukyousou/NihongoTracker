import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import { FRONTEND, PROGRAM } from './paths';

function startServer(data: string, proxy: string, port = '0') {
  return spawn(PROGRAM, {
    env: {
      ...process.env,
      DATA_PATH: data,
      FRONTEND_PATH: FRONTEND,
      HOST: '127.0.0.1',
      PORT: port,
      PHONE_PORT: '0',
      LOCAL_USERNAME: 'learner',
      MEDIA_CACHE_ENABLED: 'false',
      ANKICONNECT_URL: '',
      SETTINGS_FILE: join(data, 'settings.txt'),
      HTTP_PROXY: proxy,
      HTTPS_PROXY: proxy,
      ALL_PROXY: proxy,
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

/** The server takes the time zone of the computer, so a test with a zone of its own must choose it there too. */
async function chooseTimeZone(address: string, zone: string) {
  const form = new FormData();
  form.set('timezone', zone);
  const answer = await fetch(`${address}/api/users`, { method: 'PUT', body: form });
  if (!answer.ok) throw new Error(`The server did not take the time zone: ${await answer.text()}`);
}

interface TestServer {
  address: string;
  /** Ends the server at once, as a power cut does, and starts it again with the same data and address. */
  crash: () => Promise<void>;
}

/** Each test gets a server of its own with an empty database, and fails when the page throws. */
export const test = base.extend<{ server: TestServer; pageErrors: void; celebrations: boolean; noRewards: void }, { noInternet: string }>({
  /** Shows the new rewards. A first log unlocks an achievement, and its animation covers the page. */
  celebrations: [false, { option: true }],
  noRewards: [
    async ({ context, celebrations }, run) => {
      // Do not use `context.route` here. It turns off the cache of the browser, so each page loads all files again.
      if (!celebrations)
        await context.addInitScript(() => {
          const open = XMLHttpRequest.prototype.open;
          XMLHttpRequest.prototype.open = function (method: string, url: string | URL) {
            const isReward = new URL(url, location.href).pathname === '/api/study/rewards';
            open.call(this, isReward ? 'GET' : method, isReward ? 'data:application/json,[]' : url, true);
          };
        });
      await run();
    },
    { auto: true },
  ],
  // This proxy closes each connection, so AniList, VNDB, and the other sources always fail in the same way.
  // A port without a program is not enough. Windows tries such a connection for two seconds before it fails.
  noInternet: [
    // Playwright needs the empty pattern for a fixture that uses no other one.
    // eslint-disable-next-line no-empty-pattern
    async ({}, run) => {
      const proxy = createServer((socket) => socket.on('error', () => {}).destroy());
      proxy.listen(0, '127.0.0.1');
      await once(proxy, 'listening');
      await run(`http://127.0.0.1:${(proxy.address() as AddressInfo).port}`);
      proxy.close();
    },
    { scope: 'worker' },
  ],
  server: async ({ noInternet, timezoneId }, run) => {
    const data = await mkdtemp(join(tmpdir(), 'nihongotracker-test-'));
    let server = startServer(data, noInternet);
    try {
      const address = await addressOf(server);
      if (timezoneId) await chooseTimeZone(address, timezoneId);
      const crash = async () => {
        if (server.kill('SIGKILL')) await once(server, 'exit');
        server = startServer(data, noInternet, new URL(address).port);
        await addressOf(server);
      };
      await run({ address, crash });
    } finally {
      if (server.exitCode === null && server.kill()) await once(server, 'exit');
      await rm(data, { recursive: true, force: true, maxRetries: 5 });
    }
  },
  baseURL: ({ server }, run) => run(server.address),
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
