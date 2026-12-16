import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_FOLDER = 'NihongoTracker';
const backendDirectory = fileURLToPath(new URL('..', import.meta.url));

/** The folder that held the data before it moved out of the repository. */
export const LEGACY_DATA_PATH = path.resolve(backendDirectory, 'data');

/** Returns the folder for app data of this user on this operating system. */
export function getDefaultDataPath(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home: string = os.homedir()
): string {
  if (platform === 'win32') {
    const base = env.APPDATA?.trim() || path.win32.join(home, 'AppData', 'Roaming');
    return path.win32.join(base, APP_FOLDER);
  }
  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', APP_FOLDER);
  }
  const base = env.XDG_DATA_HOME?.trim() || path.join(home, '.local', 'share');
  return path.join(base, APP_FOLDER.toLowerCase());
}

/**
 * Returns the folder that holds the database, the MongoDB program, and uploads.
 * It is outside the repository, so an update or a new clone keeps the data.
 * A relative DATA_PATH starts at the Backend folder.
 */
export function getDataPath(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.DATA_PATH?.trim();
  if (configured) return path.resolve(backendDirectory, configured);
  return getDefaultDataPath(env);
}

/** Resolves a folder setting. A relative value starts at the data folder. */
export function resolveDataFolder(
  value: string | undefined,
  fallback: string,
  env: NodeJS.ProcessEnv = process.env
): string {
  return path.resolve(getDataPath(env), value?.trim() || fallback);
}
