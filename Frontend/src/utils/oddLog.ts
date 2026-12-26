import type { ILog, LogMark } from '../types';
import { minutesText } from '../stem/labels';
import { confirmDialog } from './confirmDialog';
import { effectiveLogMinutes } from './immersionTime';
import { READING_TYPES } from './logTypes';
import { numberText } from './numberText';

const MIN_SPEED = 800;
const MAX_SPEED = 60_000;
const MAX_MINUTES = 24 * 60;
const TEXT_TYPES = ['light-novel', 'reading', 'book'];

/** `value` has characters per hour for `fast` and `slow`, and minutes for `long`. */
export interface OddReason {
  rule: 'fast' | 'slow' | 'long';
  value: number;
}

interface Amounts {
  type?: ILog['type'] | null;
  time?: number | null;
  chars?: number | null;
  pages?: number | null;
  episodes?: number | null;
}

/**
 * Why the amounts of a log look like a typing error.
 *
 * This is the browser copy of `odd` in `Server/src/log_check.rs`. The cases in
 * `Server/tests/fixtures/log-check.json` test both, so change the rule in both places.
 */
export function oddReasons({ type, time, chars, episodes }: Amounts): OddReason[] {
  const reasons: OddReason[] = [];
  if (READING_TYPES.some((reading) => reading === type) && (time ?? 0) > 0 && (chars ?? 0) > 0) {
    const speed = (chars! / time!) * 60;
    if (speed > MAX_SPEED) reasons.push({ rule: 'fast', value: Math.round(speed) });
    else if (speed < MIN_SPEED && TEXT_TYPES.includes(type!)) reasons.push({ rule: 'slow', value: Math.round(speed) });
  }
  const minutes = effectiveLogMinutes({ type: type ?? undefined, time, episodes });
  if (minutes > MAX_MINUTES) reasons.push({ rule: 'long', value: Math.round(minutes) });
  return reasons;
}

/** Such as "90,000 characters per hour". */
export const oddText = ({ rule, value }: OddReason) =>
  rule === 'long' ? `${minutesText(value)} in one log` : `${numberText(value)} characters per hour`;

export const confirmOddLogs = (lines: string[]) =>
  confirmDialog(lines.join('\n'), {
    title: lines.length > 1 ? 'Save these amounts?' : 'Save this amount?',
    confirmLabel: 'Save',
    cancelLabel: 'Go back',
  });

const hasSameAmounts = (a: Amounts, b: Amounts) =>
  a.type === b.type && (['time', 'chars', 'pages', 'episodes'] as const).every((field) => (a[field] || 0) === (b[field] || 0));

/**
 * Asks before a save of odd amounts. Gives the marks to send with the log, or null when the user
 * goes back. `saved` is the log before an edit: its confirmed amounts need no second question.
 * `keptMinutes` is a time that the user confirmed a moment ago.
 */
export async function askAboutOddLog(
  log: Amounts,
  saved?: Amounts & { checked?: LogMark[] },
  keptMinutes?: number,
): Promise<{ checked?: LogMark[] } | null> {
  const reasons = oddReasons(log);
  if (!reasons.length) return {};
  if (saved?.checked?.includes('odd') && hasSameAmounts(log, saved)) return {};
  const questions = reasons.filter(({ rule }) => rule !== 'long' || !keptMinutes || log.time !== keptMinutes);
  if (questions.length && !(await confirmOddLogs(questions.map(oddText)))) return null;
  // The server forgets that a log is complete when its type changes, so do not send that mark again.
  const isComplete = saved?.type === log.type && saved?.checked?.includes('gaps');
  return { checked: isComplete ? ['odd', 'gaps'] : ['odd'] };
}
