import api from './axiosConfig';

/** The folder of the browser extension. Null without the desktop app. */
export async function getExtensionFolderFn() {
  const { data } = await api.get<{ extension: string | null }>('programs/browser-links');
  return data.extension;
}
