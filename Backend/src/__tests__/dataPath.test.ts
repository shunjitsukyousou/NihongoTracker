import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  LEGACY_DATA_PATH,
  getDataPath,
  getDefaultDataPath,
  resolveDataFolder,
} from '../dataPath.js';

describe('data folder', () => {
  it('uses the app data folder of each operating system', () => {
    expect(getDefaultDataPath({ APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'win32', 'C:\\Users\\a')).toBe(
      'C:\\Users\\a\\AppData\\Roaming\\NihongoTracker'
    );
    expect(getDefaultDataPath({}, 'darwin', '/Users/a')).toBe(
      '/Users/a/Library/Application Support/NihongoTracker'
    );
    expect(getDefaultDataPath({}, 'linux', '/home/a')).toBe('/home/a/.local/share/nihongotracker');
    expect(getDefaultDataPath({ XDG_DATA_HOME: '/data' }, 'linux', '/home/a')).toBe(
      '/data/nihongotracker'
    );
  });

  it('keeps the default folder outside the repository', () => {
    const repository = path.dirname(path.dirname(LEGACY_DATA_PATH));
    expect(getDataPath({}).startsWith(repository + path.sep)).toBe(false);
  });

  it('reads DATA_PATH and resolves relative folders inside it', () => {
    expect(getDataPath({ DATA_PATH: '/srv/nihongo' })).toBe(path.resolve('/srv/nihongo'));
    expect(resolveDataFolder(undefined, 'uploads', { DATA_PATH: '/srv/nihongo' })).toBe(
      path.resolve('/srv/nihongo/uploads')
    );
    expect(resolveDataFolder('/elsewhere', 'uploads', { DATA_PATH: '/srv/nihongo' })).toBe(
      path.resolve('/elsewhere')
    );
  });
});
