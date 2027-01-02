import { RotateCcw, X } from 'lucide-react';
import Button from '../ui/Button';

/** `T` has all filters of the page. */
export interface Chip<T> {
  key: string;
  label: string;
  isExcluded?: boolean;
  /** The filters without this one. */
  without: T;
  /** Changes a wanted value into an excluded one, or back. */
  flipped?: T;
}

/** The chosen filters. A press on a tag, a maker, or a trait excludes it, or includes it again. */
export default function FilterChips<T>({ chips, onChange, onClear }: {
  chips: Chip<T>[];
  onChange: (filters: T) => void;
  onClear: () => void;
}) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul className="contents" aria-label="Filters">
        {chips.map(({ key, label, isExcluded, without, flipped }) => (
          <li
            key={key}
            className={
              isExcluded
                ? 'flex items-center rounded-selector border border-error bg-error/15 text-sm font-medium'
                : 'flex items-center rounded-selector border border-primary bg-primary/15 text-sm font-medium'
            }
          >
            {flipped ? (
              <button
                type="button"
                className="cursor-pointer py-1 pl-3"
                title={isExcluded ? 'Include it' : 'Exclude it'}
                onClick={() => onChange(flipped)}
              >
                {label}
              </button>
            ) : (
              <span className="py-1 pl-3">{label}</span>
            )}
            <button
              type="button"
              className="cursor-pointer py-2 pl-1.5 pr-2.5"
              aria-label={`Remove ${label}`}
              onClick={() => onChange(without)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        appearance="ghost"
        onClick={onClear}
      >
        <RotateCcw className="size-4" aria-hidden="true" />
        Clear all
      </Button>
    </div>
  );
}
