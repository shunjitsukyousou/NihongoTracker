import { getLocale } from './timezone';

export const hours = (minutes: number) => minutes / 60;

/** Such as "Mar 10". */
export const dayText = (day: string) =>
  new Intl.DateTimeFormat(getLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
