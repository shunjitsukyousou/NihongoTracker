import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MONGOD_VERSION,
  getLocalDbOptions,
  localDbProcess,
  localDbUrl,
  startLocalDb,
  stopLocalDb,
} from '../localDb.js';

const directories: string[] = [];

function tempDirectory() {
  const directory = mkdtempSync(path.join(tmpdir(), 'nt-localdb-'));
  directories.push(directory);
  return directory;
}

/** A stand-in for mongod that opens the port and stops on SIGTERM. */
function fakeMongod(directory: string) {
  const file = path.join(directory, 'fake-mongod.mjs');
  writeFileSync(
    file,
    `#!${process.execPath}
import net from 'node:net';
const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]);
const server = net.createServer((socket) => socket.end());
server.listen(port, '127.0.0.1');
process.on('SIGTERM', () => server.close(() => process.exit(0)));
`
  );
  chmodSync(file, 0o755);
  return file;
}

function freePort() {
  return new Promise<number>((resolve) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

afterEach(async () => {
  await stopLocalDb(0);
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function testOptions(dataPath: string, port: number, mongodPath: string | null) {
  return { dataPath, port, mongodPath, binaryPath: path.join(dataPath, 'bin'), version: '7.0.24' };
}

describe('local database', () => {
  it('reads its folder, port, and program from the environment', () => {
    const options = getLocalDbOptions({
      LOCAL_DB_PORT: '27100',
      MONGOD_PATH: '/opt/mongod',
      DATA_PATH: '/srv/nihongo',
    });
    expect(options.port).toBe(27100);
    expect(options.mongodPath).toBe('/opt/mongod');
    expect(options.dataPath).toBe(path.resolve('/srv/nihongo/db'));
    expect(
      getLocalDbOptions({ DATA_PATH: '/srv/nihongo', LOCAL_DB_PATH: 'other' }).dataPath
    ).toBe(path.resolve('/srv/nihongo/other'));
    expect(() => getLocalDbOptions({ LOCAL_DB_PORT: 'abc' })).toThrow('LOCAL_DB_PORT');
  });

  it('downloads a pinned MongoDB version when no program is set', () => {
    const defaults = getLocalDbOptions({ DATA_PATH: '/srv/nihongo' });
    expect(defaults.mongodPath).toBeNull();
    expect(defaults.version).toBe(DEFAULT_MONGOD_VERSION);
    expect(defaults.binaryPath).toBe(path.resolve('/srv/nihongo/mongodb'));
    expect(getLocalDbOptions({ MONGOD_VERSION: '8.0.4' }).version).toBe('8.0.4');
  });

  it.skipIf(process.platform === 'win32')(
    'starts mongod on the data folder and stops it',
    async () => {
      const directory = tempDirectory();
      const dataPath = path.join(directory, 'db');
      const port = await freePort();

      const url = await startLocalDb(testOptions(dataPath, port, fakeMongod(directory)));

      expect(url).toBe(localDbUrl(port));
      expect(existsSync(dataPath)).toBe(true);
      const proc = localDbProcess();
      expect(proc).not.toBeNull();
      await stopLocalDb(0);
      expect(proc?.exitCode).toBe(0);
      expect(localDbProcess()).toBeNull();
    }
  );

  it('uses a database that is already open on the port', async () => {
    const server = net.createServer((socket) => socket.end());
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const { port } = server.address() as net.AddressInfo;
    try {
      const url = await startLocalDb(testOptions(path.join(tempDirectory(), 'db'), port, null));
      expect(url).toBe(localDbUrl(port));
      expect(localDbProcess()).toBeNull();
    } finally {
      server.close();
    }
  });

  it('explains how to fix a missing mongod program', async () => {
    await expect(
      startLocalDb(testOptions(path.join(tempDirectory(), 'db'), await freePort(), '/missing/mongod'))
    ).rejects.toThrow('Set MONGOD_PATH');
  });
});
