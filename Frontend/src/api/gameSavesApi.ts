import api from './axiosConfig';

export interface ISaveCopy {
  name: string;
  at: string;
  files: number;
  bytes: number;
  /** Where the saves were at the time of the copy. */
  folder: string | null;
  /** The single files that the owner chose then. */
  chosen: string[];
}

export interface IGameSaves {
  folder: string | null;
  chosen: string[];
  /** Why the last copy failed. */
  problem: string | null;
  /** Newest first. */
  copies: ISaveCopy[];
}

const savesPath = (type: string, id: string) => `programs/${encodeURIComponent(type)}/${encodeURIComponent(id)}/saves`;

export async function getGameSavesFn(type: string, id: string) {
  const { data } = await api.get<IGameSaves>(savesPath(type, id));
  return data;
}

/** `made` is false when nothing changed since the newest copy. */
export async function copyGameSavesFn(type: string, id: string) {
  const { data } = await api.post<IGameSaves & { made: boolean }>(savesPath(type, id));
  return data;
}

export async function restoreGameSavesFn(type: string, id: string, name: string) {
  await api.post(`${savesPath(type, id)}/${encodeURIComponent(name)}/restore`);
}

/** Folders on this computer that can have the saves of a game. */
export async function suggestSavesFn(path: string, title: string) {
  const { data } = await api.post<string[]>('programs/suggest-saves', { path, title });
  return data;
}
