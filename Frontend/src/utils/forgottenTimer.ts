import type { QuickLogInitialValues } from '../components/QuickLog';
import type { ILog } from '../types';
import { momentText } from './logTimes';
import { sessionElapsedMs, type ImmersionSession } from './sessionTimer';

const MINUTE = 60_000;
/** A shorter session needs no question. */
export const LONG_SESSION_MINUTES = 3 * 60;
/** The suggestion for a type without enough logs. */
export const DEFAULT_SESSION_MINUTES = 60;
/** Fewer logs do not show what is usual. */
const MIN_LOGS = 3;

/** The time of a session, with at least one minute. */
export const sessionMinutes = (session: ImmersionSession) =>
  Math.max(1, Math.floor(sessionElapsedMs(session) / MINUTE));

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return Math.round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
}

/** The middle time of the logs of the title, or of its type when the title has few. `logs` has one type. */
export function usualMinutes(logs: Pick<ILog, 'mediaId' | 'time'>[], mediaId: string): number | null {
  const timed = logs.filter(({ time }) => (time ?? 0) > 0);
  const ofTitle = timed.filter((log) => log.mediaId === mediaId);
  const used = ofTitle.length >= MIN_LOGS ? ofTitle : timed;
  return used.length >= MIN_LOGS ? median(used.map(({ time }) => time!)) : null;
}

/** A session of more than 3 hours that is also more than twice as long as usual. */
export const isForgottenSession = (minutes: number, usual: number | null) =>
  minutes > Math.max(LONG_SESSION_MINUTES, 2 * (usual ?? 0));

/**
 * The end of a paused session that the user cut to `minutes`. The cut time goes from the end of the
 * last run. A longer cut goes over a break, so nobody knows the end.
 */
function endOfSession(session: ImmersionSession, minutes: number): number | undefined {
  if (minutes >= sessionMinutes(session)) return session.pausedAt;
  const cut = sessionElapsedMs(session) - minutes * MINUTE;
  return session.pausedAt && cut <= (session.lastRunMs ?? 0) ? session.pausedAt - cut : undefined;
}

/** The form values of a paused session, with the time that the user gave for it. */
export function sessionLogValues(session: ImmersionSession, minutes = sessionMinutes(session)): QuickLogInitialValues {
  return {
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
    startedAt: momentText(session.startedAt),
    endedAt: momentText(endOfSession(session, minutes)),
  };
}
