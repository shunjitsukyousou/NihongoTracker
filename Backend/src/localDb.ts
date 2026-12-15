import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCAL_DB_NAME = 'nihongotracker';
const DEFAULT_PORT = 27018;
const START_TIMEOUT_MS = 60000;
const POLL_INTERVAL_MS = 250;

const backendDirectory = fileURLToPath(new URL('..', import.meta.url));

export interface LocalDbOptions {
  dataPath: string;
  port: number;
  mongodPath: string;
}

export function getLocalDbOptions(
  env: NodeJS.ProcessEnv = process.env
): LocalDbOptions {
  const port = Number(env.LOCAL_DB_PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`LOCAL_DB_PORT must be a port number, not "${env.LOCAL_DB_PORT}"`);
  }
  return {
    // A relative path starts at the Backend folder, so build and src agree.
    dataPath: path.resolve(backendDirectory, env.LOCAL_DB_PATH || 'data/db'),
    port,
    mongodPath: env.MONGOD_PATH || 'mongod',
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

export function localDbProcess() {
  return child;
}

/**
 * Starts mongod on a data folder in the Backend folder and returns its URL.
 * When the port is already open, the database of another server process is used.
 * Scripts can then run while the server runs.
 */
export async function startLocalDb(options = getLocalDbOptions()) {
  const url = localDbUrl(options.port);
  if (await isPortOpen(options.port)) {
    console.log(`💾 Using the local database that is open on port ${options.port}`);
    return url;
  }

  mkdirSync(options.dataPath, { recursive: true });
  const state: { failure: Error | null } = { failure: null };
  let output = '';
  const proc = spawn(
    options.mongodPath,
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
            `Cannot find "${options.mongodPath}". Install MongoDB Community Server, or set MONGOD_PATH to the mongod program.`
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
