import type { ILog } from '../types';

/** Fewer characters give a number that jumps. */
const MIN_CHARACTERS = 1000;
/** Each half of a comparison needs this many. */
const MIN_HALF = 5000;

type Counted = Pick<ILog, 'chars' | 'lookups' | 'date'>;

export interface LookupRates {
  /** The lookups for 1,000 characters. */
  rate: number;
  /** The rates of the first and the second half of the characters. Null while there is too little text. */
  halves: { first: number; second: number } | null;
}

function rateOf(logs: Counted[]) {
  const chars = logs.reduce((sum, log) => sum + (log.chars ?? 0), 0);
  const lookups = logs.reduce((sum, log) => sum + (log.lookups ?? 0), 0);
  return { chars, rate: chars > 0 ? (lookups / chars) * 1000 : 0 };
}

/** The lookups of a title. Null when its logs have no count, or too few characters with one. */
export function lookupRates(logs: Counted[]): LookupRates | null {
  const counted = logs
    .filter((log) => log.lookups !== undefined && (log.chars ?? 0) > 0)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const all = rateOf(counted);
  if (all.chars < MIN_CHARACTERS) return null;
  // The cut is the one that divides the characters best, because a log can be very long.
  let read = 0;
  const cuts = counted.map((log) => Math.abs((read += log.chars ?? 0) - all.chars / 2));
  const cut = cuts.indexOf(Math.min(...cuts)) + 1;
  const [first, second] = [rateOf(counted.slice(0, cut)), rateOf(counted.slice(cut))];
  const isEnough = first.chars >= MIN_HALF && second.chars >= MIN_HALF;
  return { rate: all.rate, halves: isEnough ? { first: first.rate, second: second.rate } : null };
}
