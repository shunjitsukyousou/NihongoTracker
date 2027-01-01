import { RotateCcw, X } from 'lucide-react';
import {
  AGE_LABELS,
  LENGTH_LABELS,
  LEVEL_LABELS,
  VALUE_KINDS,
  VOICING_LABELS,
  withoutVnFilters,
  withToggled,
  withValue,
  type VnFilters,
} from '../../utils/vnFilters';
import Button from '../ui/Button';

interface Chip {
  key: string;
  label: string;
  isExcluded?: boolean;
  /** The filters without this one. */
  without: VnFilters;
  /** Changes a wanted value into an excluded one, or back. */
  flipped?: VnFilters;
}

function chipsOf(filters: VnFilters): Chip[] {
  const { from, to, age } = filters;
  return [
    ...VALUE_KINDS.flatMap((kind) =>
      filters.values[kind].map(({ value, isWanted }) => ({
        key: `${kind}:${value.id ?? value.name}`,
        label: isWanted ? value.name : `Not ${value.name}`,
        isExcluded: !isWanted,
        without: withValue(filters, kind, value),
        flipped: withValue(filters, kind, value, !isWanted),
      }))
    ),
    ...filters.lengths.map((length) => ({
      key: `length:${length}`,
      label: LENGTH_LABELS[length],
      without: { ...filters, lengths: withToggled(filters.lengths, length) },
    })),
    ...filters.voiced.map((voicing) => ({
      key: voicing,
      label: VOICING_LABELS[voicing],
      without: { ...filters, voiced: withToggled(filters.voiced, voicing) },
    })),
    ...filters.levels.map((level) => ({
      key: level,
      label: LEVEL_LABELS[level],
      without: { ...filters, levels: withToggled(filters.levels, level) },
    })),
    ...(from || to
      ? [{
          key: 'years',
          label: from === to ? String(from) : from && to ? `${from} to ${to}` : from ? `From ${from}` : `Until ${to}`,
          without: { ...filters, from: undefined, to: undefined },
        }]
      : []),
    ...(age ? [{ key: 'age', label: AGE_LABELS[age], without: { ...filters, age: undefined } }] : []),
  ];
}

/** The chosen filters. A press on a tag, a maker, or a trait excludes it, or includes it again. */
export default function VnChips({ filters, onChange }: { filters: VnFilters; onChange: (filters: VnFilters) => void }) {
  const chips = chipsOf(filters);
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
        onClick={() => onChange({ ...withoutVnFilters(), q: filters.q, sort: filters.sort })}
      >
        <RotateCcw className="size-4" aria-hidden="true" />
        Clear all
      </Button>
    </div>
  );
}
