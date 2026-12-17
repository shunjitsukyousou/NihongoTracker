import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, test } from 'node:test';
import {
  LocalServer,
  findFreePort,
  getDataFolder,
  isNihongoTracker,
  statusFromLog,
} from '../src/server.mjs';

const folder = mkdtempSync(path.join(os.tmpdir(), 'nt-desktop-'));
const backend = path.join(folder, 'Backend');
const dataFolder = path.join(folder, 'data');
mkdirSync(path.join(backend, 'build'), { recursive: true });
mkdirSync(path.join(backend, 'src', 'scripts'), { recursive: true });
mkdirSync(dataFolder);
writeFileSync(path.join(folder, 'package.json'), '{"type":"module"}');
writeFileSync(
  path.join(backend, 'src', 'scripts', 'migrate-indexes.js'),
  "console.log('indexes on', process.env.DATABASE_URL);"
);

/** A small server with the same start and stop rules as the real one. */
const GOOD_SERVER = `
import http from 'node:http';
import { writeFileSync } from 'node:fs';
console.log('Downloading MongoDB 7');
http.createServer((request, response) => response.end('{"message":"API Working"}'))
  .listen(process.env.PORT, '127.0.0.1');
const stop = (reason) => { writeFileSync('stopped.txt', reason); process.exit(0); };
process.on('message', (message) => message === 'shutdown' && stop('message'));
process.once('disconnect', () => stop('disconnect'));
setTimeout(() => {}, 1e6);
if (process.env.CRASH) setTimeout(() => process.exit(7), 1200);
`;

// The app of the user can run on port 3000 during the tests.
const PORT = await findFreePort(0);

let server;
function create(code, options = {}) {
  writeFileSync(path.join(backend, 'build', 'index.js'), code);
  server = new LocalServer({
    serverFolder: folder,
    dataFolder,
    nodePath: process.execPath,
    preferredPort: PORT,
    ...options,
  });
  return server;
}
afterEach(async () => {
  await server?.stop();
  delete process.env.CRASH;
});
after(() => rmSync(folder, { recursive: true, force: true }));

test('starts the server, creates indexes, and closes it with a message', async () => {
  const statuses = [];
  writeFileSync(path.join(dataFolder, 'settings.txt'), 'LOCAL_DB_PORT=27500\r\n');
  const url = await create(GOOD_SERVER, { onStatus: (status) => statuses.push(status) }).start();
  const port = Number(new URL(url).port);
  assert.equal(await isNihongoTracker(port), true);
  assert.match(server.logTail, /indexes on mongodb:\/\/127\.0\.0\.1:27500\/nihongotracker/);
  assert.match(statuses[0], /only once/);
  await server.stop();
  assert.equal(readFileSync(path.join(dataFolder, 'stopped.txt'), 'utf8'), 'message');
  assert.equal(await isNihongoTracker(port), false);
});

test('reports why the server did not start', async () => {
  create("console.error('database is broken'); process.exit(1);");
  await assert.rejects(server.start(), /stopped while it was starting/);
  assert.match(server.logTail, /database is broken/);
});

test('reports a crash, but not a normal stop', async () => {
  const codes = [];
  process.env.CRASH = '1';
  await create(GOOD_SERVER, { onCrash: (code) => codes.push(code) }).start();
  await new Promise((resolve) => { setTimeout(resolve, 2000); });
  assert.deepEqual(codes, [7]);
  delete process.env.CRASH;
  await server.start();
  await server.stop();
  assert.deepEqual(codes, [7]);
});

test('uses another port when a different program has the default port', async () => {
  const other = http.createServer((request, response) => response.end('{}')).listen(PORT, '127.0.0.1');
  try {
    assert.notEqual(new URL(await create(GOOD_SERVER).start()).port, String(PORT));
  } finally {
    other.close();
    other.closeAllConnections();
  }
});

test('connects to an app that start.bat already runs', async () => {
  const other = http
    .createServer((request, response) => response.end('{"message":"API Working"}'))
    .listen(PORT, '127.0.0.1');
  try {
    assert.equal(await create('throw new Error("must not run")').start(), `http://localhost:${PORT}`);
  } finally {
    other.close();
    other.closeAllConnections();
  }
});

test('uses the same data folder as the server', () => {
  assert.equal(
    getDataFolder({ APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'win32', 'C:\\Users\\a'),
    'C:\\Users\\a\\AppData\\Roaming\\NihongoTracker'
  );
  assert.equal(statusFromLog('GET /api 200'), null);
});
