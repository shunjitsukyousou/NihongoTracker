import { getDayKeyInTimezone, pickedDayToUtc, shiftByDayStart } from './timezone';

/** The real moments of an activity, from a timer or a tracked program (ISO). */
export interface LogTimes {
  startedAt?: string;
  endedAt?: string;
}

/** The fields of a new log that say when it was. */
export interface LogMoment extends LogTimes {
  date?: Date;
  /** The user chose only the day, so the time of `date` is not real. */
  dayOnly?: true;
}

const NO_DAY = { timezone: 'UTC', dayStartHour: 0 };

/**
 * The date of a new log. `picked` is the day from a date picker, as local midnight. A log without one
 * is a log of now. A log of another day keeps the measured times only when they are on that day.
 */
export function momentOfLog(
  picked: Date | undefined,
  { timezone, dayStartHour } = NO_DAY,
  times: LogTimes = {},
): LogMoment {
  if (!picked) return { date: new Date(), ...measured(times) };
  const dayOf = (moment: Date | string) => getDayKeyInTimezone(shiftByDayStart(moment, dayStartHour), timezone);
  const date = pickedDayToUtc(picked, timezone, dayStartHour);
  if (dayOf(date) === dayOf(new Date())) return { date, ...measured(times) };
  const { startedAt } = times;
  return startedAt && dayOf(startedAt) === dayOf(date)
    ? { date: new Date(startedAt), ...measured(times) }
    : { date, dayOnly: true };
}

/** The new day of a saved log. The user gives no time, also when the day is today. */
export const momentOfMove = (picked: Date, { timezone, dayStartHour } = NO_DAY): LogMoment & { date: Date } => ({
  date: pickedDayToUtc(picked, timezone, dayStartHour),
  dayOnly: true,
});

const measured = ({ startedAt, endedAt }: LogTimes): LogTimes => ({
  ...(startedAt ? { startedAt } : {}),
  ...(endedAt ? { endedAt } : {}),
});

/** A moment of a timer (epoch milliseconds) as the server reads it. */
export const momentText = (at: number | null | undefined) => (at ? new Date(at).toISOString() : undefined);

/**
 * Orders logs from the oldest to the newest. A log with an unknown date has only the moment of its
 * save, so it counts as the oldest.
 */
export const placeInTime = ({ date, unknownDate }: { date: string | Date; unknownDate?: boolean }) =>
  unknownDate ? 0 : new Date(date).getTime();
