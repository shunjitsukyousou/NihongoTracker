const LAST_LOGGED_VOLUME_KEY_PREFIX = 'nt_last_logged_volume';

const getLastLoggedVolumeKey = (type: 'manga' | 'light-novel', mediaId: string) =>
  `${LAST_LOGGED_VOLUME_KEY_PREFIX}:${type}:${mediaId}`;

export const readLastLoggedVolume = (
  type: 'manga' | 'light-novel',
  mediaId: string
): number | undefined => {
  const stored = localStorage.getItem(getLastLoggedVolumeKey(type, mediaId));
  if (!stored) return undefined;
  const parsed = Number(stored);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.floor(parsed);
};

export const writeLastLoggedVolume = (
  type: 'manga' | 'light-novel',
  mediaId: string,
  volume: number
) => {
  if (!Number.isFinite(volume) || volume <= 0) return;
  localStorage.setItem(
    getLastLoggedVolumeKey(type, mediaId),
    String(Math.floor(volume))
  );
};

/** A repeat of a series starts at its first volume again. */
export const forgetLastLoggedVolume = (type: 'manga' | 'light-novel', mediaId: string) =>
  localStorage.removeItem(getLastLoggedVolumeKey(type, mediaId));

/** The start that all names share, without the digits at its end: they can belong to a volume, as in "10" and "11". */
function sharedStart(names: string[]): string {
  let start = names[0] ?? '';
  for (const name of names) while (!name.startsWith(start)) start = start.slice(0, -1);
  return start.replace(/\d+$/, '');
}

/** The number of the volume in each name. The name of the series can have a number too, as in 3月のライオン. */
function volumeNumbers(names: (string | null)[]): (number | null)[] {
  const known = names.filter((name) => name !== null);
  const start = known.length > 1 ? sharedStart(known) : '';
  return names.map((name) => {
    const numbers = name?.slice(start.length).match(/\d+/g);
    // One name alone does not show where the name of the series ends.
    const number = Number((known.length > 1 ? numbers?.[0] : numbers?.[numbers.length - 1]) ?? 0);
    return number > 0 ? number : null;
  });
}

/** The Jiten deck of a volume: the one with the number in its title, or the one at that place. */
export const getDeckForVolume = (
  subDecks:
    | Array<{
        originalTitle: string;
        romajiTitle: string | null;
        englishTitle: string | null;
        characterCount: number;
      }>
    | undefined,
  volume: number
) => {
  const decks = subDecks ?? [];
  const numbers = (['originalTitle', 'romajiTitle', 'englishTitle'] as const).map((field) =>
    volumeNumbers(decks.map((deck) => deck[field]))
  );
  return decks.find((_, index) => numbers.some((list) => list[index] === volume)) ?? decks[volume - 1];
};
