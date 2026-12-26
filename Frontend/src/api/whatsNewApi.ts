import api from './axiosConfig';

export interface WhatsNew {
  /** The version of the desktop app. Null without it. */
  version: string | null;
  /** Newest first. */
  releases: { version: string; isNew: boolean; changes: string[] }[];
}

export async function getWhatsNewFn() {
  return (await api.get<WhatsNew>('whats-new')).data;
}

/** Remembers on this computer that the owner saw the changes of the current version. */
export async function markWhatsNewSeenFn() {
  await api.post('whats-new/seen');
}
