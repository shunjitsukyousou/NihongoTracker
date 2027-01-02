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

/** Adds a picture that `shrinkPhoto` made. */
export async function addGamePictureFn(type: string, id: string, picture: Blob) {
  const { data } = await api.post<{ name: string }>(place(type, id), picture, { headers: { 'Content-Type': picture.type } });
  return data;
}

export async function deleteGamePictureFn(type: string, id: string, name: string) {
  await api.delete(`${place(type, id)}/${name}`);
}

/** Takes a picture of a linked program that runs on this computer. The server tells the user when it fails. */
export async function takeScreenshotFn(program: string) {
  await api.post('programs/screenshot', { program });
}

export async function getScreenshotKeyFn() {
  const { data } = await api.get<IScreenshotKey>('programs/screenshot-key');
  return data;
}

export async function setScreenshotKeyFn(key: string | null) {
  await api.put('programs/screenshot-key', { key });
}
