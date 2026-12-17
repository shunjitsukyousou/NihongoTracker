// Starts and stops the NihongoTracker server. This file does not use Electron, so Node can test it.
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';

const DEFAULT_PORT = 3000;
// The first start downloads MongoDB, which can take some minutes.
const START_TIMEOUT_MS = 15 * 60 * 1000;
const STOP_TIMEOUT_MS = 20_000;
const POLL_INTERVAL_MS = 300;
const LOG_TAIL_LENGTH = 4000;

/** The same folder as `getDefaultDataPath` in Backend/src/dataPath.ts. */
export function getDataFolder(env = process.env, platform = process.platform, home = os.homedir()) {
  if (env.DATA_PATH?.trim()) return path.resolve(env.DATA_PATH.trim());
  if (platform === 'win32') {
    return path.win32.join(
      env.APPDATA?.trim() || path.win32.join(home, 'AppData', 'Roaming'),
      'NihongoTracker'
    );
  }
  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'NihongoTracker');
  }
  return path.join(
    env.XDG_DATA_HOME?.trim() || path.join(home, '.local', 'share'),
    'nihongotracker'
  );
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export async function isNihongoTracker(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api`, {
      signal: AbortSignal.timeout(2000),
    });
    return (await response.json()).message === 'API Working';
  } catch {
    return false;
  }
}

/** Returns the port when it is free, or null. Port 0 gives any free port. */
export function findFreePort(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(null));
    probe.listen(port, '127.0.0.1', () => {
      const { port: found } = probe.address();
      probe.close(() => resolve(found));
    });
  });
}

/** Turns a line of the server log into a short status for the loading screen. */
export function statusFromLog(text) {
  if (text.includes('Downloading MongoDB')) {
    return 'Downloading the database program. This happens only once.';
  }
  if (text.includes('Local database started') || text.includes('Database is connected')) {
    return 'Opening your data';
  }
  return null;
}

export class LocalServer {
  #child = null;

  #log = null;

  #tail = '';

  /**
   * @param {object} options
   * @param {string} options.serverFolder Folder that contains Backend.
   * @param {string} options.dataFolder Folder for the database, settings, and logs.
   * @param {string} options.nodePath Node program that runs the server.
   * @param {number} [options.preferredPort]
   * @param {(status: string) => void} [options.onStatus]
   * @param {(code: number | null) => void} [options.onCrash] The server stopped by itself.
   */
  constructor({
    serverFolder,
    dataFolder,
    nodePath,
    preferredPort = DEFAULT_PORT,
    onStatus = () => {},
    onCrash = () => {},
  }) {
    this.backend = path.join(serverFolder, 'Backend');
    this.dataFolder = dataFolder;
    this.nodePath = nodePath;
    this.preferredPort = preferredPort;
    this.onStatus = onStatus;
    this.onCrash = onCrash;
    this.settingsFile = path.join(dataFolder, 'settings.txt');
    this.logFile = path.join(dataFolder, 'logs', 'server.log');
  }

  get logTail() {
    return this.#tail;
  }

  #environment(port) {
    const url = `http://localhost:${port}`;
    return {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      BACKEND_URL: url,
      FRONTEND_URL: url,
      DATA_PATH: this.dataFolder,
      // The server reads the settings of the user from this file.
      DOTENV_CONFIG_PATH: this.settingsFile,
    };
  }

  #write(chunk) {
    this.#log?.write(chunk);
    this.#tail = (this.#tail + chunk).slice(-LOG_TAIL_LENGTH);
  }

  #openLog() {
    mkdirSync(path.dirname(this.logFile), { recursive: true });
    if (existsSync(this.logFile)) {
      renameSync(this.logFile, path.join(path.dirname(this.logFile), 'server.previous.log'));
    }
    this.#log = createWriteStream(this.logFile);
    this.#tail = '';
  }

  /** Starts the server and returns the address of the app. */
  async start() {
    // start.bat can already run the same app on the same data.
    if (await isNihongoTracker(this.preferredPort)) {
      return `http://localhost:${this.preferredPort}`;
    }
    // The browser extension uses the default port, so prefer it.
    const port = (await findFreePort(this.preferredPort)) ?? (await findFreePort(0));

    this.#openLog();
    const child = fork(path.join(this.backend, 'build', 'index.js'), [], {
      cwd: this.dataFolder,
      execPath: this.nodePath,
      env: this.#environment(port),
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });
    this.#child = child;
    const read = (chunk) => {
      const text = chunk.toString();
      this.#write(text);
      const status = statusFromLog(text);
      if (status) this.onStatus(status);
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    let failure = null;
    child.once('error', (error) => { failure = error; });

    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (failure) throw failure;
      if (child.exitCode !== null || child.signalCode !== null) {
        this.#child = null;
        throw new Error('The server stopped while it was starting.');
      }
      if (await isNihongoTracker(port)) {
        await this.#createIndexes(port);
        child.once('exit', (code) => {
          // `stop` clears the child first, so this is a crash.
          if (this.#child === child) {
            this.#child = null;
            this.onCrash(code);
          }
        });
        return `http://localhost:${port}`;
      }
      await sleep(POLL_INTERVAL_MS);
    }
    await this.stop();
    throw new Error('The server did not start in time.');
  }

  /** Production mode does not create database indexes by itself. Existing indexes are skipped. */
  #createIndexes(port) {
    const settings = existsSync(this.settingsFile)
      ? parseEnv(readFileSync(this.settingsFile, 'utf8'))
      : {};
    const databaseUrl =
      settings.DATABASE_URL ||
      `mongodb://127.0.0.1:${settings.LOCAL_DB_PORT || 27018}/nihongotracker`;
    const script = path.join(this.backend, 'src', 'scripts', 'migrate-indexes.js');
    return new Promise((resolve) => {
      const child = spawn(this.nodePath, [script, '--production'], {
        cwd: this.dataFolder,
        env: { ...this.#environment(port), DATABASE_URL: databaseUrl },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      const read = (chunk) => this.#write(chunk.toString());
      child.stdout.on('data', read);
      child.stderr.on('data', read);
      child.once('error', (error) => {
        this.#write(`Index creation failed: ${error.message}\n`);
        resolve();
      });
      child.once('close', resolve);
    });
  }

  /** Asks the server to close the database. The process ends only when it does not answer. */
  async stop() {
    const child = this.#child;
    this.#child = null;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit').then(() => true);
    if (child.connected) child.send('shutdown');
    else child.kill();
    if (!(await Promise.race([exited, sleep(STOP_TIMEOUT_MS)]))) {
      child.kill('SIGKILL');
      await exited;
    }
    this.#log?.end();
  }
}
