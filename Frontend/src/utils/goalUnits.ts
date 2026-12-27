import type { GoalType } from '../types';
import { plural } from './plural';

const UNITS = { time: 'min', chars: 'chars', episodes: 'ep', pages: 'pages' } as const;

/** The unit beside the amount of a goal. */
export const goalUnit = (type: GoalType, count: number): string =>
  type === 'titles' ? plural(count, 'title', 'titles') : UNITS[type];
