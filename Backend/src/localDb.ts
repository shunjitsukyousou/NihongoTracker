import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { LEGACY_DATA_PATH, getDataPath, resolveDataFolder } from './dataPath.js';

export const LOCAL_DB_NAME = 'nihongotracker';
// Change this version with care. A data folder works only with the same or the next major version.
export const DEFAULT_MONGOD_VERSION = '7.0.24';
const DEFAULT_PORT = 27018;
const START_TIMEOUT_MS = 60000;
const POLL_INTERVAL_MS = 250;

export interface LocalDbOptions {
  dataPath: string;
  port: number;
  /** The mongod program. When it is null, the server downloads MongoDB to binaryPath. */
  mongodPath: string | null;
  binaryPath: string;
  version: string;
}

export function getLocalDbOptions(
  env: NodeJS.ProcessEnv = process.env
): LocalDbOptions {
  const port = Number(env.LOCAL_DB_PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`LOCAL_DB_PORT must be a port number, not "${env.LOCAL_DB_PORT}"`);
  }
  return {
    dataPath: resolveDataFolder(env.LOCAL_DB_PATH, 'db', env),
    port,
    mongodPath: env.MONGOD_PATH?.trim() || null,
    binaryPath: path.join(getDataPath(env), 'mongodb'),
    version: env.MONGOD_VERSION?.trim() || DEFAULT_MONGOD_VERSION,
  };
}

export function localDbUrl(port: number) {
  return `mongodb://127.0.0.1:${port}/${LOCAL_DB_NAME}`;
}

function isPortOpen(port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

let child: ChildProcess | null = null;

/** Return the mongod program. Download MongoDB Community Server the first time when no program is set. */
export async function resolveMongod(options: LocalDbOptions): Promise<string> {
  if (options.mongodPath) return options.mongodPath;
  const { DryMongoBinary, MongoBinary } = await import('mongodb-memory-server-core');
  const download = { version: options.version, downloadDir: options.binaryPath };
  if (!(await DryMongoBinary.locateBinary(download))) {
    console.log(`💾 Downloading MongoDB ${options.version} to ${options.binaryPath}. This happens once.`);
  }
  try {
    return await MongoBinary.getPath({ ...download, checkMD5: true });
  } catch (error) {
    throw new Error(
      `Cannot download MongoDB ${options.version}. Check the internet connection, or set MONGOD_PATH to an installed mongod program. ${(error as Error).message}`
    );
  }
}

export function localDbProcess() {
  return child;
}

/**
 * Starts mongod on the local data folder and returns its URL.
 * When the port is already open, the database of another server process is used.
 * Scripts can then run while the server runs.
 */
export async function startLocalDb(options = getLocalDbOptions()) {
  const url = localDbUrl(options.port);
  if (await isPortOpen(options.port)) {
    console.log(`💾 Using the local database that is open on port ${options.port}`);
    return url;
  }

  const legacyDataPath = path.join(LEGACY_DATA_PATH, 'db');
  if (!existsSync(options.dataPath) && existsSync(legacyDataPath)) {
    console.warn(
      `⚠️ The data moved out of the repository. Stop the server and move the contents of ${LEGACY_DATA_PATH} into ${getDataPath()} to keep your data, or set DATA_PATH to ${LEGACY_DATA_PATH}.`
    );
  }
  const mongodPath = await resolveMongod(options);
  mkdirSync(options.dataPath, { recursive: true });
  const state: { failure: Error | null } = { failure: null };
  let output = '';
  const proc = spawn(
    mongodPath,
    [
      '--dbpath',
      options.dataPath,
      '--port',
      String(options.port),
      '--bind_ip',
      '127.0.0.1',
      '--quiet',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
  );
  const keepOutput = (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-4000);
  };
  proc.stdout?.on('data', keepOutput);
  proc.stderr?.on('data', keepOutput);
  proc.once('error', (error: NodeJS.ErrnoException) => {
    state.failure =
      error.code === 'ENOENT'
        ? new Error(
            `Cannot find "${mongodPath}". Set MONGOD_PATH to the mongod program, or leave it empty so the server downloads MongoDB.`
          )
        : error;
  });
  proc.once('exit', (code) => {
    if (!state.failure) {
      state.failure = new Error(`mongod stopped with code ${code}. Its last output:\n${output}`);
    }
    if (child === proc) child = null;
  });

  const startedAt = Date.now();
  while (Date.now() - startedAt < START_TIMEOUT_MS) {
    if (state.failure) throw state.failure;
    if (await isPortOpen(options.port)) {
      child = proc;
      console.log(`💾 Local database started in ${options.dataPath}`);
      return url;
    }
    await sleep(POLL_INTERVAL_MS);
  }
  proc.kill();
  throw new Error(`mongod did not open port ${options.port} in time. Its last output:\n${output}`);
}

function waitForExit(proc: ChildProcess, ms: number) {
  return new Promise<boolean>((resolve) => {
    if (proc.exitCode !== null || proc.signalCode !== null) {
      resolve(true);
      return;
    }
    const timer = setTimeout(() => resolve(false), ms);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

/**
 * Waits for the mongod process that this process started to stop.
 * Send the shutdown command before you call this function.
 * A signal stops mongod only when it does not stop by itself in time.
 */
export async function stopLocalDb(graceMs = 10000) {
  const proc = child;
  if (!proc) return;
  if (await waitForExit(proc, graceMs)) return;
  proc.kill('SIGTERM');
  if (await waitForExit(proc, 15000)) return;
  proc.kill('SIGKILL');
}
