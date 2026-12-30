import type { ILog } from '../types';
import type { StatusFilter } from '../utils/immersionList';

/** The keys are the log types that the server stores. */
export const MEDIA_TYPE_LABELS: Record<ILog['type'], string> = {
  anime: 'Anime',
  anki: 'Anki',
  audio: 'Audio',
  book: 'Book',
  game: 'Video Game',
  manga: 'Manga',
  movie: 'Movie',
  other: 'Other',
  quiz: 'Quiz',
  'light-novel': 'Light Novel',
  reading: 'Reading',
  'tv show': 'TV Show',
  video: 'Video',
  vn: 'Visual Novel',
};

export const MEDIA_STATUS_LABELS: Record<StatusFilter, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  planning: 'Planning',
  paused: 'Paused',
  dropped: 'Dropped',
  unset: 'No status',
};

export const FORECAST_UNIT_LABELS = {
  episodes: 'episodes',
  pages: 'pages',
  volumes: 'volumes',
  chars: 'characters',
  minutes: 'min',
};


export const ROUTE_TYPE_LABELS = {
  common: 'Common route',
  other: 'Other',
  main: 'Main',
  true: 'True route',
  side: 'Side',
  bonus: 'Bonus',
};

export const SPOILER_LEVEL_LABELS = {
  0: 'No spoiler',
  1: 'Minor spoiler',
  2: 'Major spoiler',
};

export const RARITY_LABELS = {
  common: 'Common',
  secret: 'Secret',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};
