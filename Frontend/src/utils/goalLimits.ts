import type { GoalType } from '../types';
import { numberText } from './numberText';

/** The highest amounts of one day. Finished titles have no limit. */
const DAY_LIMITS: Partial<Record<GoalType, { max: number; name: string }>> = {
  time: { max: 24 * 60, name: 'minutes' },
  chars: { max: 100_000, name: 'characters' },
  episodes: { max: 50, name: 'episodes' },
  pages: { max: 500, name: 'pages' }
};

/** Says why a daily or weekly target is not possible. A week allows seven times the amount of a day. */
export function targetError(type: GoalType, target: number, cadence: 'daily' | 'weekly' = 'daily'): string | undefined {
  if (target <= 0) return 'Target must be greater than 0';
  const limit = DAY_LIMITS[type];
  if (!limit) return undefined;
  const [days, name] = cadence === 'weekly' ? [7, 'week'] : [1, 'day'];
  const max = limit.max * days;
  return target > max ? `Enter at most ${numberText(max)} ${limit.name} for a ${name}` : undefined;
}
