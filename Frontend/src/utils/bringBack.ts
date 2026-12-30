import type {
  BackupItems,
  BackupLogItem,
  BackupLogVersion,
  BackupRoute,
  BackupStatus,
  BackupTitle,
} from '../api/bringBackApi';
import { MEDIA_STATUS_LABELS, MEDIA_TYPE_LABELS, ROUTE_TYPE_LABELS, SPOILER_LEVEL_LABELS } from '../constants/labels';
import type { BackupLogView } from '../stem/types';
import { fieldChanges, type Field } from './fieldChanges';
import { languageName, logLanguage } from './immersionLanguages';
import { getMediaDisplayTitle } from './mediaTitle';
import { numberText } from './numberText';
import { plural } from './plural';

/** An item that the app does not have. */
export type MissingItem =
  | { kind: 'title'; key: string; title: BackupTitle }
  | { kind: 'log'; key: string; log: BackupLogItem }
  | { kind: 'stem'; key: string; log: BackupLogView };

/** An item that the app has with other values. */
export type ChangedItem =
  | { kind: 'log'; key: string; log: BackupLogItem }
  | { kind: 'status'; key: string; title: BackupTitle }
  | { kind: 'route'; key: string; title: BackupTitle; route: BackupTitle['routes'][number] }
  | { kind: 'stem'; key: string; log: BackupLogView };

export const titleName = ({ media, type }: Pick<BackupTitle, 'media' | 'type'>) =>
  getMediaDisplayTitle(media, `${MEDIA_TYPE_LABELS[type]} without a known title`);

export const logName = (log: BackupLogVersion) =>
  getMediaDisplayTitle(log.media, log.mediaTitle || log.description || MEDIA_TYPE_LABELS[log.type]);

const dateOf = (item: MissingItem | ChangedItem) =>
  item.kind === 'log' || item.kind === 'stem' ? String(item.log.backup.date) : null;

/** The titles, statuses, and routes, in the order of the server, and then the logs of both sides by date. */
function inOrder<T extends MissingItem | ChangedItem>(items: T[]): T[] {
  const logs = items.filter((item) => dateOf(item)).sort((a, b) => dateOf(b)!.localeCompare(dateOf(a)!));
  return [...items.filter((item) => !dateOf(item)), ...logs];
}

/** Splits the items of a backup into the ones that the app does not have and the changed ones. */
export function splitItems({ titles, logs, stem }: BackupItems): { missing: MissingItem[]; changed: ChangedItem[] } {
  const missing: MissingItem[] = [];
  const changed: ChangedItem[] = [];
  for (const title of titles) {
    const key = `${title.type}/${title.mediaId}`;
    if (Object.values(title.missing).some(Boolean)) missing.push({ kind: 'title', key, title });
    if (title.status) changed.push({ kind: 'status', key: `status ${key}`, title });
    for (const route of title.routes) changed.push({ kind: 'route', key: route._id, title, route });
    for (const log of title.logs) if (log.now) changed.push({ kind: 'log', key: log._id, log });
  }
  for (const log of logs) (log.now ? changed : missing).push({ kind: 'log', key: log._id, log });
  for (const log of stem) (log.now ? changed : missing).push({ kind: 'stem', key: log._id, log });
  return { missing: inOrder(missing), changed: inOrder(changed) };
}

function searchText(item: MissingItem | ChangedItem): string {
  if (item.kind === 'log') return [logName(item.log.backup), item.log.backup.description].join(' ');
  if (item.kind === 'stem') return [item.log.backup.resource, ...item.log.backup.topics, item.log.backup.note].join(' ');
  return [...Object.values(item.title.media?.title ?? {}), titleName(item.title)].join(' ');
}

export function searchItems<T extends MissingItem | ChangedItem>(items: T[], search: string): T[] {
  const wanted = search.trim().toLowerCase();
  return wanted ? items.filter((item) => searchText(item).toLowerCase().includes(wanted)) : items;
}

/** Such as "5 logs, status, 2 routes". */
export function missingText({ logs, status, routes, endings, nicknames }: BackupTitle['missing']): string {
  const count = (value: number, one: string, many: string) => value > 0 && `${numberText(value)} ${plural(value, one, many)}`;
  return [
    count(logs, 'log', 'logs'),
    status && 'status',
    count(routes, 'route', 'routes'),
    count(endings, 'ending', 'endings'),
    nicknames && 'nicknames',
  ]
    .filter(Boolean)
    .join(', ');
}

/** The amounts of a log, such as "3 episodes, 72 min". */
export function amountText(log: BackupLogVersion): string {
  const amounts: [number | undefined, string, string][] = [
    [log.episodes, 'episode', 'episodes'],
    [log.pages, 'page', 'pages'],
    [log.chars, 'character', 'characters'],
    [log.time, 'min', 'min'],
  ];
  return amounts
    .flatMap(([value, one, many]) => (value ? [`${numberText(value)} ${plural(value, one, many)}`] : []))
    .join(', ');
}

/** Formats a moment of a log. `dayOnly` means that its time is not real. */
export type DateText = (date: string, dayOnly?: boolean) => string;

const tagNames = (tags: BackupLogVersion['tags']) =>
  (tags ?? []).map((tag) => (typeof tag === 'string' ? tag : tag.name)).sort().join(', ');

export function logChanges(now: BackupLogVersion, backup: BackupLogVersion, dateText: DateText) {
  const fields: Field<BackupLogVersion>[] = [
    ['Type', (log) => MEDIA_TYPE_LABELS[log.type]],
    ['Title', (log) => getMediaDisplayTitle(log.media, log.mediaTitle || ' ').trim()],
    ['Description', (log) => log.description],
    ['Date', (log) => (log.unknownDate ? 'Unknown' : dateText(String(log.date), log.dayOnly))],
    ['Start', (log) => log.startedAt && dateText(log.startedAt)],
    ['End', (log) => log.endedAt && dateText(log.endedAt)],
    ['Episodes', (log) => log.episodes],
    ['Volume', (log) => log.volume],
    ['Pages', (log) => log.pages],
    ['Characters', (log) => log.chars],
    ['Minutes', (log) => log.time],
    ['Language', (log) => languageName(logLanguage(log))],
    ['Route', (log) => log.routeName],
    ['Repeat', (log) => (log.pass ?? 1) - 1],
    ['Tags', (log) => tagNames(log.tags)],
  ];
  return fieldChanges(now, backup, fields);
}

const statusName = (status?: string | null) => status && ((MEDIA_STATUS_LABELS as Record<string, string>)[status] ?? status);

const trackTexts = (tracks: BackupStatus['tracks']) =>
  Object.entries(tracks ?? {}).map(([code, { status, pass }]) =>
    [`${languageName(code)}: ${statusName(status) || 'no status'}`, (pass ?? 1) > 1 && `repeat ${pass! - 1}`].filter(Boolean).join(', '));

export function statusChanges(now: BackupStatus, backup: BackupStatus, dateText: DateText) {
  return fieldChanges(now, backup, [
    ['Status', ({ status }) => statusName(status)],
    ['Started', ({ startedAt }) => startedAt && dateText(startedAt)],
    ['Completed', ({ completedAt }) => completedAt && dateText(completedAt)],
    ['Repeat', ({ pass }) => (pass ?? 1) - 1],
    ['Other languages', ({ tracks }) => trackTexts(tracks).join('. ')],
    ['Your score', ({ score }) => score],
    ['Hidden from the list', ({ hiddenFromList }) => (hiddenFromList ? 'Yes' : 'No')],
  ]);
}

export function routeChanges(now: BackupRoute, backup: BackupRoute) {
  return fieldChanges(now, backup, [
    ['Name', ({ name }) => name],
    ['Type', ({ type }) => ROUTE_TYPE_LABELS[type]],
    ['Spoiler', ({ spoiler }) => SPOILER_LEVEL_LABELS[(spoiler ?? 0) as keyof typeof SPOILER_LEVEL_LABELS]],
    ['Completed', ({ completed }) => (completed ? 'Yes' : 'No')],
    ['Place in the order', ({ order }) => (order == null ? null : order + 1)],
    ['Opens after', ({ after }) => after?.join(', ')],
  ]);
}
