import api from './axiosConfig';

export interface IGamePicture {
  name: string;
  at: string;
}

export interface IScreenshotKey {
  /** Such as `Ctrl+F10`. Null when it is off. */
  key: string | null;
  isSupported: boolean;
  /** Another program has this key. */
  isTaken: boolean;
}

const place = (type: string, id: string) => `game-pictures/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;

/** The address of a picture for an image. */
export const gamePictureUrl = (type: string, id: string, name: string) => `/api/${place(type, id)}/${name}`;

/** Newest first. */
export async function getGamePicturesFn(type: string, id: string) {
  const { data } = await api.get<IGamePicture[]>(place(type, id));
  return data;
}

export async function deleteGamePictureFn(type: string, id: string, name: string) {
  await api.delete(`${place(type, id)}/${name}`);
}

export async function getScreenshotKeyFn() {
  const { data } = await api.get<IScreenshotKey>('programs/screenshot-key');
  return data;
}

export async function setScreenshotKeyFn(key: string | null) {
  await api.put('programs/screenshot-key', { key });
}
