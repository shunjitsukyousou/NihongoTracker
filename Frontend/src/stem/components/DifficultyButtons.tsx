import { LEVELS } from '../labels';
import type { Rating } from '../types';

/** The difficulty from 1 to 5, or none. A press on the selected one takes it away. */
export default function DifficultyButtons({
  label,
  value,
  onSelect,
}: {
  label: string;
  value: Rating | null;
  onSelect: (difficulty: Rating | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="join">
      {LEVELS.map((level) => (
        <button
          key={level}
          type="button"
          aria-pressed={value === level}
          aria-label={`Difficulty ${level}`}
          className={
            value === level
              ? 'join-item btn btn-primary btn-sm btn-square'
              : 'join-item btn btn-outline btn-sm btn-square'
          }
          onClick={() => onSelect(value === level ? null : level)}
        >
          {level}
        </button>
      ))}
    </div>
  );
}
