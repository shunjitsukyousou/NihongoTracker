import axios from 'axios';
import api from './axiosConfig';

export interface ComputerSetting {
  name: string;
  isSet: boolean;
  /** The environment of the computer sets it, so the page cannot change it. */
  isFixed: boolean;
  /** Always null for a key, because the server never sends it. */
  value: string | null;
  default: string;
}

export interface ComputerSettings {
  settings: ComputerSetting[];
  needsRestart: boolean;
  /** Only the desktop app can start itself again. */
  canRestart: boolean;
  dataFolder: {
    current: string;
    default: string;
    isFixed: boolean;
    /** The folder from the next start on. */
    next: string | null;
    /** The next start copies the data to `next`. False when `next` has data of its own. */
    copies: boolean;
    /** Why the last move failed. */
    problem: string | null;
    canPick: boolean;
  };
}

/** New texts by the names of the settings. Null removes a setting. */
export type SettingChanges = Record<string, string | null>;

export type KeyService = 'igdb' | 'youtube' | 'googleBooks' | 'anki';

export interface KeyTest {
  state: 'ok' | 'failed' | 'off';
  problem: string | null;
}

/** Gives null when the server has no settings file, as in development. */
export async function getComputerSettingsFn(): Promise<ComputerSettings | null> {
  try {
    return (await api.get<ComputerSettings>('settings-file')).data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null;
    throw error;
  }
}

export async function saveComputerSettingsFn(changes: SettingChanges) {
  return (await api.put<ComputerSettings>('settings-file', changes)).data;
}

export async function testKeyFn({ service, values }: { service: KeyService; values: SettingChanges }) {
  return (await api.post<KeyTest>('settings-file/test', { service, values })).data;
}

/** Null keeps the data where it is. `hasData` names a folder with data of its own, which needs `use`. */
export async function chooseDataFolderFn(choice: { folder: string | null; use?: boolean }) {
  return (await api.put<ComputerSettings & { hasData: string | null }>('settings-file/data-folder', choice)).data;
}

export async function restartAppFn() {
  await api.post('settings-file/restart');
}
