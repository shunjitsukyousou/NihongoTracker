// Collects the files that the installed app needs in the `stage` folder:
// the built server, its packages for Windows, and the Node.js program that runs it.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep this version in the LTS line that setup/start.mjs accepts.
const NODE_VERSION = '24.24.0';
const platform = process.env.TARGET_PLATFORM ?? 'win32';
const arch = 'x64';

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(desktop, '..');
const stage = path.join(desktop, 'stage');
const isWindows = process.platform === 'win32';

function run(command, args, cwd, env = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    // npm is a .cmd file on Windows, so it needs a shell.
    shell: isWindows && command === 'npm',
  });
  if (result.status !== 0) throw new Error(`"${command} ${args.join(' ')}" failed`);
}

console.log('=== Building the app');
run(process.execPath, [path.join(root, 'setup', 'start.mjs'), '--no-start'], root);

console.log('=== Copying the server');
rmSync(stage, { recursive: true, force: true });
const backend = path.join(stage, 'Backend');
mkdirSync(backend, { recursive: true });
const copy = (from, filter) =>
  cpSync(path.join(root, from), path.join(stage, from), { recursive: true, filter });
copy('Backend/build', (file) => !file.includes('__tests__'));
copy('Backend/dist');
copy('Backend/package.json');
copy('Backend/package-lock.json');
copy('Backend/src/scripts/migrate-indexes.js');
// The server translates push messages with the catalogs of the frontend.
copy('Frontend/src/i18n/locales');

console.log(`=== Installing the server packages for ${platform}`);
run(
  'npm',
  ['ci', '--omit=dev', `--os=${platform}`, `--cpu=${arch}`, '--no-audit', '--no-fund'],
  backend,
  // The canvas package downloads its program for this platform.
  { npm_config_platform: platform, npm_config_arch: arch }
);
// Only the development scripts use these packages, and no one runs the command links.
for (const name of ['tsx', 'esbuild', '@esbuild', '.bin']) {
  rmSync(path.join(backend, 'node_modules', name), { recursive: true, force: true });
}

console.log(`=== Downloading Node.js ${NODE_VERSION}`);
const program = platform === 'win32' ? 'node.exe' : 'node';
const packageName = `node-${platform === 'win32' ? 'win' : platform}-${arch}`;
const download = path.join(stage, 'download');
mkdirSync(download);
run('npm', ['pack', '--silent', `${packageName}@${NODE_VERSION}`], download);
run('tar', ['-xzf', `${packageName}-${NODE_VERSION}.tgz`], download);
mkdirSync(path.join(stage, 'node'));
const { bin } = JSON.parse(
  readFileSync(path.join(download, 'package', 'package.json'), 'utf8')
);
cpSync(path.join(download, 'package', bin?.node ?? `bin/${program}`), path.join(stage, 'node', program));
const license = path.join(download, 'package', 'LICENSE');
if (existsSync(license)) cpSync(license, path.join(stage, 'node', 'LICENSE'));
rmSync(download, { recursive: true, force: true });

if (!existsSync(path.join(stage, 'node', program))) throw new Error('Node.js is missing');
console.log('=== The server is ready to package');
