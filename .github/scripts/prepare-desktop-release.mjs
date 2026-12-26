// Prepare App/tauri.conf.json for a release build.
// The Tauri CLI checks the update signature with plugins.updater.pubkey, so the key must be in the file.
// The app reads NT_UPDATE_PUBKEY at compile time, so this script also exports it for the later steps.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const configPath = fileURLToPath(new URL('../../App/tauri.conf.json', import.meta.url));
const changesPath = fileURLToPath(new URL('../../Server/changes.json', import.meta.url));

function fail(message) {
  console.log(`::error::${message}`);
  process.exit(1);
}

// A minisign key is "Ed", an 8-byte key ID, and a 32-byte Ed25519 key.
function isKeyLine(line) {
  if (!/^RW[A-Za-z0-9+/]{54}$/.test(line)) return false;
  const bytes = Buffer.from(line, 'base64');
  return bytes.length === 42 && bytes[0] === 0x45 && bytes[1] === 0x64;
}

function keyFromFileText(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const keyLine = lines.find(isKeyLine);
  if (!keyLine) return null;
  const comment = lines.find((line) => line.startsWith('untrusted comment:')) ?? 'untrusted comment: minisign public key';
  return `${comment}\n${keyLine}\n`;
}

// Accept the content of the .key.pub file, the decoded file text, or the bare RW line.
// Ignore other words around the key, for example text that was copied by mistake.
function normalizePublicKey(value) {
  const decodedText = keyFromFileText(value);
  if (decodedText) return Buffer.from(decodedText).toString('base64');
  for (const token of value.split(/\s+/).filter(Boolean)) {
    if (isKeyLine(token)) {
      return Buffer.from(`untrusted comment: minisign public key\n${token}\n`).toString('base64');
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(token)) continue;
    const text = keyFromFileText(Buffer.from(token, 'base64').toString('utf8'));
    if (text) return Buffer.from(text).toString('base64');
  }
  return null;
}

const version = (process.env.VERSION ?? '').trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`The version must use the X.Y.Z format. Received: '${version}'`);

// The app shows only the texts up to its own version, so texts for a later version would stay hidden.
const written = JSON.parse(readFileSync(changesPath, 'utf8'))[0].version;
const order = written.localeCompare(version, 'en', { numeric: true });
if (order > 0) fail(`Server/changes.json has the changes of ${written}, but this release is ${version}. Use the same version.`);
if (order < 0) console.log(`::warning::Server/changes.json has no changes for ${version}, so the app shows no page after this update.`);

const config = JSON.parse(readFileSync(configPath, 'utf8'));
config.version = version;

const publicKeyValue = (process.env.PUBLIC_KEY ?? '').trim();
const hasPrivateKey = (process.env.PRIVATE_KEY ?? '').trim() !== '';
let publicKey = null;

if (publicKeyValue) {
  publicKey = normalizePublicKey(publicKeyValue);
  if (!publicKey) {
    fail('NT_UPDATE_PUBKEY is not a minisign public key. Copy the whole nihongotracker.key.pub file (see App/README.md).');
  }
  if (!hasPrivateKey) fail('NT_UPDATE_PUBKEY is set, but the TAURI_SIGNING_PRIVATE_KEY secret is missing.');
} else if (hasPrivateKey) {
  fail('The TAURI_SIGNING_PRIVATE_KEY secret is set, but the NT_UPDATE_PUBKEY variable is missing.');
} else {
  fail('Releases need the TAURI_SIGNING_PRIVATE_KEY secret and the NT_UPDATE_PUBKEY variable (see App/README.md).');
}

config.bundle.createUpdaterArtifacts = true;
config.plugins ??= {};
config.plugins.updater ??= {};
config.plugins.updater.pubkey = publicKey;
writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);

if (process.env.GITHUB_ENV) {
  appendFileSync(process.env.GITHUB_ENV, `NT_UPDATE_PUBKEY=${publicKey}\n`);
}
console.log(`Prepared version ${version} with update key ${Buffer.from(publicKey, 'base64').toString('utf8').split('\n')[1]}.`);
