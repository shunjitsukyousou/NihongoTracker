// Installs, builds, and starts NihongoTracker. Later runs skip the steps that have nothing to do.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.join(root, 'Backend');
const frontend = path.join(root, 'Frontend');
const envFile = path.join(backend, '.env');
const isWindows = process.platform === 'win32';
// The first start downloads MongoDB, which can take some minutes.
const START_TIMEOUT_MS = 15 * 60 * 1000;

const step = (text) => console.log(`\n=== ${text}`);

function fail(text) {
  console.error(`\n[!] ${text}`);
  process.exit(1);
}

function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 13)) {
    fail(
      `Node.js ${process.versions.node} is too old. Install the LTS version from https://nodejs.org and run this file again.`
    );
  }
}

/** Runs npm. On Windows, npm is a .cmd file, so it needs a shell. */
function npm(args, cwd, env = {}) {
  const result = spawnSync(args[0], args.slice(1), {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    shell: isWindows,
  });
  if (result.status !== 0) {
    fail(`"${args.join(' ')}" failed in ${cwd}. The messages above show the cause.`);
  }
}

function createEnvFile() {
  if (existsSync(envFile)) return;
  step('Creating Backend/.env');
  const text = readFileSync(path.join(backend, '.env.example'), 'utf8')
    .replace(/^NODE_ENV=.*$/m, 'NODE_ENV=production')
    .replace(/^FRONTEND_URL=.*$/m, 'FRONTEND_URL=http://localhost:3000');
  writeFileSync(envFile, text);
}

const hash = (value) => createHash('sha256').update(value).digest('hex');
const readMarker = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

function install(directory) {
  const marker = path.join(directory, 'node_modules', '.setup-lock');
  const lock = hash(
    `${process.versions.modules}:${readFileSync(path.join(directory, 'package-lock.json'), 'utf8')}`
  );
  if (readMarker(marker) === lock) return;
  step(`Installing packages for ${path.basename(directory)}`);
  // The lock files need npm 11. Other versions reject them or skip install scripts.
  const version = spawnSync('npm', ['--version'], { shell: isWindows, encoding: 'utf8' });
  const isNpm11 = version.stdout?.trim().startsWith('11.');
  const command = isNpm11 ? ['npm'] : ['npx', '-y', 'npm@11'];
  npm([...command, 'ci', '--no-audit', '--no-fund'], directory);
  writeFileSync(marker, lock);
}

/** Lists path, size, and time of each source file, to find out if a new build is necessary. */
function fingerprint(directory, skipped = new Set(['node_modules', 'dist', 'build', '.git'])) {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      if (skipped.has(entry.name)) return [];
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) return fingerprint(file, skipped);
      const { size, mtimeMs } = statSync(file);
      return [`${path.relative(root, file)}:${size}:${mtimeMs}`];
    });
}

function build() {
  const marker = path.join(backend, 'build', '.setup-sources');
  // Settings in Backend/.env do not change the build.
  const sources = hash(
    [...fingerprint(frontend), ...fingerprint(path.join(backend, 'src'))].join('\n')
  );
  const isBuilt =
    existsSync(path.join(backend, 'dist', 'index.html')) &&
    existsSync(path.join(backend, 'build', 'index.js'));
  if (isBuilt && readMarker(marker) === sources) return;
  step('Building the app (this takes a few minutes)');
  npm(['npm', 'run', 'build:frontend'], backend, {
    VITE_APP_ENV: 'production',
    VITE_DOMAIN_URL: 'http://localhost:3000',
  });
  npm(['npm', 'run', 'build'], backend);
  writeFileSync(marker, sources);
}

async function isRunning(url) {
  try {
    const response = await fetch(`${url}/api`, { signal: AbortSignal.timeout(2000) });
    return (await response.json()).message === 'API Working';
  } catch {
    return false;
  }
}

function openBrowser(url) {
  if (process.env.NO_BROWSER) return;
  const [command, args] = isWindows
    ? ['cmd', ['/c', 'start', '', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => undefined)
    .unref();
}

/** Production mode does not create indexes by itself. Existing indexes are skipped. */
function createIndexes(env) {
  const databaseUrl =
    env.DATABASE_URL ||
    `mongodb://127.0.0.1:${env.LOCAL_DB_PORT || 27018}/nihongotracker`;
  return new Promise((resolve) => {
    let output = '';
    const child = spawn(process.execPath, ['src/scripts/migrate-indexes.js', '--production'], {
      cwd: backend,
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('close', (code) => {
      if (code !== 0) console.error(`[!] Could not create the database indexes:\n${output}`);
      resolve();
    });
  });
}

async function start() {
  const require = createRequire(path.join(backend, 'package.json'));
  const env = { ...require('dotenv').parse(readFileSync(envFile)), ...process.env };
  const url = `http://localhost:${env.PORT || 3000}`;
  if (await isRunning(url)) {
    console.log(`\nNihongoTracker is already running at ${url}`);
    openBrowser(url);
    return;
  }

  step('Starting NihongoTracker');
  const server = spawn(process.execPath, ['build/index.js'], { cwd: backend, stdio: 'inherit' });
  let stopped = false;
  server.on('exit', (code) => {
    stopped = true;
    process.exitCode = code ?? 0;
  });
  // The terminal sends the signal to the server too. Wait until it has closed the database.
  for (const signal of ['SIGINT', 'SIGHUP', 'SIGBREAK']) {
    if (signal !== 'SIGBREAK' || isWindows) process.on(signal, () => undefined);
  }
  process.on('SIGTERM', () => server.kill('SIGTERM'));

  const startedAt = Date.now();
  while (!stopped && Date.now() - startedAt < START_TIMEOUT_MS) {
    if (await isRunning(url)) {
      await createIndexes(env);
      console.log(`\n=== NihongoTracker is ready at ${url}`);
      console.log('=== Keep this window open. Press Ctrl+C to stop.\n');
      openBrowser(url);
      return;
    }
    await new Promise((resolve) => { setTimeout(resolve, 1000); });
  }
}

checkNode();
createEnvFile();
install(backend);
install(frontend);
build();
if (!process.argv.includes('--no-start')) await start();
