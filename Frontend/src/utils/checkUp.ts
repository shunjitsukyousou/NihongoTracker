import type { IAnkiOverview, IKnownWords } from '../api/ankiApi';
import type { BackupCopyStatus, KeptCovers, ReleaseWatch, SourceCheck, WeeklyBackupStatus } from '../api/checkUpApi';
import type { IPhoneAccess } from '../api/phoneApi';
import type { ISyncStatus } from '../api/syncApi';
import { plural } from './plural';

/** `off` is not a problem: the owner does not use the part, or it is not open now. */
export type CheckState = 'ok' | 'problem' | 'off';

export interface Check {
  state: CheckState;
  text: string;
  /** What the owner can do about it. */
  help?: string;
}

type Format = (date: string) => string;

export function checkBackup({ problem, newest }: Pick<WeeklyBackupStatus, 'problem' | 'newest'>, dayText: Format): Check {
  const last = newest ? `The newest one is from ${dayText(newest)}.` : 'There is none yet.';
  if (problem)
    return {
      state: 'problem',
      text: `${problem}. ${last}`,
      help: 'Check that the disk has free space and that the app can write in its data folder (File > Data folder). The app tries again each hour.',
    };
  return { state: 'ok', text: newest ? last : `${last} The app makes the first one within an hour after your first log.` };
}

export function checkBackupCopy(copy: BackupCopyStatus | null, dayText: Format): Check {
  if (!copy) return { state: 'off', text: 'The backups are only on the disk with your data.' };
  const last = copy.newest ? `The newest copy is from ${dayText(copy.newest)}.` : 'There is no copy yet.';
  if (copy.problem)
    return {
      state: 'problem',
      text: `${copy.problem}. ${last}`,
      help: 'Connect the drive, or choose another folder in the settings. The app tries again each hour.',
    };
  return { state: 'ok', text: last };
}

export function checkCovers({ wanted, kept }: KeptCovers): Check {
  if (!wanted) return { state: 'ok', text: 'No title has a cover from the internet yet.' };
  const text = `${kept} of ${wanted} ${plural(wanted, 'cover is', 'covers are')} on this computer.`;
  return { state: 'ok', text: kept < wanted ? `${text} The app loads the others slowly.` : text };
}

export function checkKnownWords({ isOn, words, readAt, titles, waiting }: IKnownWords, ago: Format): Check {
  if (!isOn) return { state: 'off', text: 'No Japanese deck has a word field.' };
  if (!readAt) return { state: 'ok', text: 'The app reads the words when Anki is open.' };
  const known = `${words} known ${plural(words, 'word', 'words')} from Anki, last read ${ago(readAt)}.`;
  const done = `${titles} ${plural(titles, 'title has', 'titles have')} an estimate.`;
  return { state: 'ok', text: waiting ? `${known} ${done} The app still reads ${waiting} from Jiten, slowly.` : `${known} ${done}` };
}

export function checkReleases({ watched, waiting, checkedAt }: ReleaseWatch, ago: Format): Check {
  if (!watched) return { state: 'off', text: 'No finished title can have a sequel or a season that the app finds.' };
  if (!checkedAt) return { state: 'ok', text: 'The first check comes some minutes after the start of the app.' };
  const count = `${waiting} ${plural(waiting, 'sequel or season is', 'sequels and seasons are')} not out yet.`;
  return { state: 'ok', text: `${count} Last check: ${ago(checkedAt)}.` };
}

export function checkSync(status: ISyncStatus, ago: Format): Check {
  if (!status.connected) return { state: 'off', text: 'This computer does not sync with another one.' };
  const last = status.lastSyncAt ? `Last sync: ${ago(status.lastSyncAt)}.` : 'No sync yet.';
  if (status.lastError)
    return {
      state: 'problem',
      text: `${status.lastError}. ${last}`,
      help: 'Check the internet connection. When GitHub refuses the token or does not find the repository, connect it again in the settings.',
    };
  const waiting = status.pending
    ? ` ${status.pending} ${plural(status.pending, 'change waits', 'changes wait')} for the next one.`
    : '';
  return { state: 'ok', text: last + waiting };
}

export function checkPhone({ enabled, problem, phones }: IPhoneAccess): Check {
  if (problem)
    return {
      state: 'problem',
      text: `${problem}. Phones cannot connect.`,
      help: 'Close the other program that uses this port. The app tries again by itself.',
    };
  if (!enabled) return { state: 'off', text: 'Phones cannot connect, because you turned this off.' };
  const count = phones.length;
  return { state: 'ok', text: count ? `${count} ${plural(count, 'phone is', 'phones are')} connected.` : 'Ready for a phone.' };
}

export function checkAnki({ connected, decks, autoLog: { isOn, problem } }: IAnkiOverview): Check {
  if (!decks.length) return { state: 'off', text: 'No deck counts for your study time.' };
  if (isOn && problem?.part === 'open')
    return {
      state: 'problem',
      text: `Anki did not open for the last automatic log: ${problem.text}.`,
      help: 'Open Anki to log these reviews. If the app does not find Anki, choose its file on the Anki page.',
    };
  if (isOn && problem)
    return {
      state: 'problem',
      text: `Anki did not sync before the last automatic log: ${problem.text}.`,
      help: 'Press Sync in Anki. It can ask which side to keep.',
    };
  if (!connected)
    return {
      state: 'off',
      text: 'Anki did not answer, so it is probably closed.',
      help: 'If Anki is open, check that it has the AnkiConnect add-on (code 2055492159).',
    };
  const missing = decks.filter((deck) => deck.found === false).map((deck) => deck.name);
  if (missing.length)
    return {
      state: 'problem',
      text: `Anki does not have ${missing.join(', ')} anymore.`,
      help: 'Remove the deck on the Anki page, or attach it again with its new name.',
    };
  return { state: 'ok', text: `${decks.length} ${plural(decks.length, 'deck', 'decks')} attached.` };
}

/** What a source without its key does not give. */
const WITHOUT_KEY: Record<string, string> = {
  'Google Books': 'It has no key, so Open Library finds the books.',
  IGDB: 'It has no key, so Jiten finds the games.',
};

const NEEDS_KEY = /status (400|401|403)\b/;

export function checkSource({ name, state, problem }: SourceCheck): Check {
  if (state === 'ok') return { state, text: 'It answers.' };
  if (state === 'off') return { state, text: WITHOUT_KEY[name] ?? 'It has no key.' };
  return {
    state: 'problem',
    text: problem ? `It did not answer: ${problem}` : 'It did not answer.',
    help:
      name in WITHOUT_KEY && NEEDS_KEY.test(problem ?? '')
        ? 'Check its key in Settings, This computer.'
        : 'Its titles can be missing in a search. You can only wait until it answers again.',
  };
}
