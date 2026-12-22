import { Flame } from 'lucide-react';
import type { Streak } from '../api/studyApi';
import { plural } from '../utils/plural';

/** Streaks beside each other, such as the ones of each language. */
export default function StreakList({ rows }: { rows: { id: string; name: string; streak: Streak }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-8 gap-y-3">
      {rows.map(({ id, name, streak: { current, longest } }) => (
        <li key={id}>
          <p className="text-sm text-base-content/70">{name}</p>
          <p className="flex items-center gap-1.5 font-semibold tabular-nums">
            <Flame className={current ? 'h-4 w-4 text-secondary' : 'h-4 w-4 text-base-content/70'} aria-hidden="true" />
            {current} {plural(current, 'day', 'days')}
          </p>
          <p className="text-xs text-base-content/70 tabular-nums">Longest: {longest}</p>
        </li>
      ))}
    </ul>
  );
}
