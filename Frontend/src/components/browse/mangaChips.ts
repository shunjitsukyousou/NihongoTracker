import { LEVEL_LABELS } from '../../constants/browse';
import { withToggled, yearsText } from '../../utils/browseFilters';
import { MANGA_KINDS, STATUS_LABELS, VOLUME_LABELS, withMangaValue, type MangaFilters } from '../../utils/mangaFilters';
import { valueChips } from './chips';
import type { Chip } from './FilterChips';

export function mangaChips(filters: MangaFilters): Chip<MangaFilters>[] {
  const { from, to } = filters;
  return [
    ...MANGA_KINDS.flatMap((kind) =>
      valueChips(kind, filters.values[kind], (value, isWanted) => withMangaValue(filters, kind, value, isWanted))
    ),
    ...filters.statuses.map((status) => ({
      key: `status:${status}`,
      label: STATUS_LABELS[status],
      without: { ...filters, statuses: withToggled(filters.statuses, status) },
    })),
    ...filters.volumes.map((volumes) => ({
      key: `volumes:${volumes}`,
      label: `${VOLUME_LABELS[volumes]} volumes`,
      without: { ...filters, volumes: withToggled(filters.volumes, volumes) },
    })),
    ...filters.levels.map((level) => ({
      key: level,
      label: LEVEL_LABELS[level],
      without: { ...filters, levels: withToggled(filters.levels, level) },
    })),
    ...(from || to
      ? [{ key: 'years', label: yearsText(from, to), without: { ...filters, from: undefined, to: undefined } }]
      : []),
    ...(filters.isAdult ? [{ key: 'adult', label: 'Adult titles only', without: { ...filters, isAdult: false } }] : []),
  ];
}
