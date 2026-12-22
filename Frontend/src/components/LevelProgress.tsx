import type { LevelNode } from '../api/levelsApi';
import { numberText } from '../utils/numberText';

/** A level with its progress to the next one. */
export default function LevelProgress({
  title,
  node: { xp, level, levelXp, nextLevelXp },
  small = false,
}: {
  title: string;
  node: LevelNode;
  small?: boolean;
}) {
  const size = nextLevelXp - levelXp;
  const done = Math.max(0, Math.round(xp) - levelXp);
  return (
    <div className={small ? 'min-w-0 space-y-1' : 'min-w-0 space-y-1.5'}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0">
          <span className={small ? 'text-sm break-words text-base-content/80' : 'block text-sm break-words text-base-content/80'}>{title}</span>
          <span className={small ? 'text-sm font-semibold tabular-nums' : 'block text-2xl font-bold tabular-nums'}>
            {small ? ' · ' : ''}Level {level}
          </span>
        </span>
        <span className="shrink-0 text-xs text-base-content/70 tabular-nums">
          {numberText(done)} / {numberText(size)} XP
        </span>
      </div>
      <progress
        className={small ? 'progress progress-primary block h-1.5 w-full' : 'progress progress-primary block w-full'}
        aria-label={`${title}: progress to level ${level + 1}`}
        value={done}
        max={size}
      />
    </div>
  );
}
