import type { HomeGoal } from '../utils/homeGoals';

const COLORS = { both: 'bg-base-content', languages: 'bg-primary', stem: 'bg-accent' } as const;

/** A goal with its progress in one line and a bar. */
export default function GoalLine({ goal: { name, text, percent, side } }: { goal: HomeGoal }) {
  return (
    <li className="space-y-1.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{name}</span>
        <span className="shrink-0 text-base-content/70 tabular-nums">{text}</span>
      </div>
      <div
        role="progressbar"
        aria-label={name}
        aria-valuetext={text}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="h-2 overflow-hidden rounded-full bg-base-300"
      >
        <div className={`h-full rounded-full ${COLORS[side]}`} style={{ width: `${percent}%` }} />
      </div>
    </li>
  );
}
