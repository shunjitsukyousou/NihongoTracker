import { LEVEL_LABELS } from '../../constants/browse';
import { withToggled, yearsText } from '../../utils/browseFilters';
import {
  AGE_LABELS,
  LENGTH_LABELS,
  VALUE_KINDS,
  VOICING_LABELS,
  withValue,
  type VnFilters,
} from '../../utils/vnFilters';
import { valueChips } from './chips';
import type { Chip } from './FilterChips';

export function vnChips(filters: VnFilters): Chip<VnFilters>[] {
  const { from, to, age } = filters;
  return [
    ...VALUE_KINDS.flatMap((kind) =>
      valueChips(kind, filters.values[kind], (value, isWanted) => withValue(filters, kind, value, isWanted))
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
          label: yearsText(from, to),
          without: { ...filters, from: undefined, to: undefined },
        }]
      : []),
    ...(age ? [{ key: 'age', label: AGE_LABELS[age], without: { ...filters, age: undefined } }] : []),
  ];
}
