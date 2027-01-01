import { LEVEL_LABELS } from '../../constants/browse';
import {
  ANIME_KINDS,
  EPISODE_LABELS,
  FORMAT_LABELS,
  SEASON_LABELS,
  SOURCE_LABELS,
  withAnimeValue,
  type AnimeFilters,
} from '../../utils/animeFilters';
import { withToggled, yearsText } from '../../utils/browseFilters';
import { valueChips } from './chips';
import type { Chip } from './FilterChips';

export function animeChips(filters: AnimeFilters): Chip<AnimeFilters>[] {
  const { from, to, season } = filters;
  return [
    ...ANIME_KINDS.flatMap((kind) =>
      valueChips(kind, filters.values[kind], (value, isWanted) => withAnimeValue(filters, kind, value, isWanted))
    ),
    ...filters.formats.map((format) => ({
      key: `format:${format}`,
      label: FORMAT_LABELS[format],
      without: { ...filters, formats: withToggled(filters.formats, format) },
    })),
    ...filters.episodes.map((episodes) => ({
      key: `episodes:${episodes}`,
      label: `${EPISODE_LABELS[episodes]} episodes`,
      without: { ...filters, episodes: withToggled(filters.episodes, episodes) },
    })),
    ...(season ? [{ key: 'season', label: SEASON_LABELS[season], without: { ...filters, season: undefined } }] : []),
    ...filters.sources.map((source) => ({
      key: `source:${source}`,
      label: source === 'original' ? 'Original story' : `From a ${SOURCE_LABELS[source].toLowerCase()}`,
      without: { ...filters, sources: withToggled(filters.sources, source) },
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
