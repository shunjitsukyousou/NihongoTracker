import { fieldChanges, type Field } from '../utils/fieldChanges';
import { CAUSE_LABELS, exerciseName, minutesText, secondsText } from './labels';
import type { BackupLog, BackupTry } from './types';

export const backupLogName = (log: BackupLog) => log.resource ?? (log.topics.join(', ') || 'Study');

/** Such as "1.2 Exercise 4: wrong (Concept, 3 min)". */
function tryText({ where, sectionName, result, seconds, cause }: BackupTry): string {
  const details = [cause && CAUSE_LABELS[cause], seconds && secondsText(seconds)].filter(Boolean).join(', ');
  const place = [sectionName, exerciseName(where)].filter(Boolean).join(' ');
  return `${place}: ${result}${details && ` (${details})`}`;
}

/** The fields that a log of a backup has with other values than the one of the app. */
export function backupLogChanges(now: BackupLog, backup: BackupLog, dateText: (date: string, dayOnly?: boolean) => string) {
  const fields: Field<BackupLog>[] = [
    ['Date', (log) => dateText(log.date, log.dayOnly)],
    ['Resource', (log) => log.resource],
    ['Sections', (log) => log.sections.join('\n')],
    ['Topics', (log) => log.topics.join(', ')],
    ['Time', (log) => log.minutes && minutesText(log.minutes)],
    ['Pages', (log) => log.pages && `${log.pages.from} to ${log.pages.to}`],
    ['Number of pages', (log) => log.pageCount],
    ['Units', (log) => log.units],
    ['Note', (log) => log.note],
    ['Tries', (log) => log.tries.map(tryText).join('\n')],
  ];
  return fieldChanges(now, backup, fields);
}
