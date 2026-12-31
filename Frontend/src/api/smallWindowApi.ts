import api from './axiosConfig';

/** The choices of this computer for the small window of the desktop app. */
export interface ISmallWindowSettings {
  /** It opens by itself with a linked game. */
  opens: boolean;
  /** The key that makes it see-through, such as `Ctrl+F9`. Null when it is off. */
  key: string | null;
  isSupported: boolean;
  /** Another program has this key. */
  isTaken: boolean;
}

export async function getSmallWindowSettingsFn() {
  const { data } = await api.get<ISmallWindowSettings>('programs/small-window');
  return data;
}

export async function setSmallWindowSettingsFn(changes: Partial<Pick<ISmallWindowSettings, 'opens' | 'key'>>) {
  await api.put('programs/small-window', changes);
}

/** Changes the window of the desktop app. A browser keeps its size. */
export async function resizeSmallWindowFn(width: number, height: number) {
  await api.post('programs/small-window/size', { width, height });
}

export async function closeSmallWindowFn() {
  await api.post('programs/small-window/close');
}
