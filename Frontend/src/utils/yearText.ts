import { getLocale } from './timezone';
import { numberWithCommas } from './utils';

export const hours = (minutes: number) => minutes / 60;

/** Such as "Mar 10". */
export const dayText = (day: string) =>
  new Intl.DateTimeFormat(getLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

/** Such as "2.5 h". */
export const hoursText = (minutes: number) => `${numberWithCommas(Math.round(hours(minutes) * 10) / 10)} h`;
