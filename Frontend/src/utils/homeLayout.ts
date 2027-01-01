import type { HomeBlockId } from '../types';
import type { BlockMeta } from './blockLayout';

/** The blocks of Home in their first order. Keep the IDs equal to `HOME_BLOCKS` in `Server/src/settings.rs`. */
export const HOME_BLOCKS: BlockMeta<HomeBlockId>[] = [
  { id: 'today', label: 'Today', description: 'With the goals and the last 14 days.' },
  {
    id: 'waiting',
    label: 'Waiting for you',
    description: 'Reviews, time to log, new games, and the next title. When it is hidden, one line tells you that something waits.',
  },
  { id: 'examPlan', label: 'Exam plan', description: 'It shows when the quizzes have a plan. Make one in the tab Mock exam.' },
  { id: 'continue', label: 'Continue' },
  { id: 'activity', label: 'Activity' },
  { id: 'challenges', label: 'Challenges', description: 'Three small goals for this week, from your usual week.' },
  { id: 'month', label: 'This month' },
  { id: 'onThisDay', label: 'On this day' },
  { id: 'levelPicks', label: 'For your level' },
];

/** The other blocks need the whole width. */
const NARROW: HomeBlockId[] = ['activity', 'challenges', 'month', 'onThisDay', 'levelPicks'];

export type HomeRow = { id: HomeBlockId; ids?: undefined } | { id: string; ids: HomeBlockId[] };

/** Puts the narrow blocks that follow each other in one row. */
export function homeRows(shown: HomeBlockId[]): HomeRow[] {
  const rows: HomeRow[] = [];
  for (const id of shown) {
    const last = rows[rows.length - 1];
    if (!NARROW.includes(id)) rows.push({ id });
    else if (last?.ids) last.ids.push(id);
    else rows.push({ id: `row-${id}`, ids: [id] });
  }
  return rows;
}

/** The wide column has the activity, and the side column has the other blocks. The first block decides which one is left. */
export function homeColumns(ids: HomeBlockId[]): HomeBlockId[][] {
  const main = ids.filter((id) => id === 'activity');
  const side = ids.filter((id) => id !== 'activity');
  return ids[0] === 'activity' ? [main, side] : [side, main];
}
