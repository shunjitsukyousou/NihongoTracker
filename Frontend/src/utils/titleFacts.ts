import { languageName } from './immersionLanguages';
import type { IMediaPage, ITitleFacts } from '../types';

export interface FactRow {
  label: string;
  value: string;
}

/** The codes of AniList. The app has pages of their own for manga, novels, and movies. */
const FORMATS: Record<string, string> = {
  tv: 'TV',
  tv_short: 'TV short',
  ova: 'OVA',
  ona: 'ONA',
  special: 'Special',
  music: 'Music video',
};

const STATUSES: Record<string, string> = {
  finished: 'Finished',
  releasing: 'Releasing',
  not_yet_released: 'Not released yet',
  cancelled: 'Cancelled',
  hiatus: 'On hiatus',
  in_development: 'In development',
};

const count = (value: number | null | undefined) => (value ? value.toLocaleString('en-US') : '');
const names = (list: string[] | null | undefined, most = 3) => (list ?? []).slice(0, most).join(', ');

/** Such as `light_novel` to "Light novel". */
function words(code: string | null | undefined): string {
  const text = (code ?? '').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function duration(minutes: number | null | undefined): string {
  if (!minutes) return '';
  const [hours, rest] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ');
}

function released(media: IMediaPage, facts: ITitleFacts | null | undefined): string {
  const start = media.airingStartDate ?? media.publishedDate;
  const year = facts?.year ?? (start ? new Date(start).getUTCFullYear() : media.releaseYear);
  if (!year) return '';
  return facts?.season ? `${words(facts.season)} ${year}` : String(year);
}

/** Such as "8.2 / 10", from the 0 to 100 of the sources. */
export function sourceScore(facts: ITitleFacts | null | undefined): string {
  return facts?.score ? `${(facts.score / 10).toFixed(1)} / 10` : '';
}

/** The facts of a title that somebody knows, in the order of the page. */
export function titleFacts(media: IMediaPage, facts: ITitleFacts | null | undefined): FactRow[] {
  const { type } = media;
  const isWatched = type === 'anime' || type === 'movie' || type === 'tv show';
  const isAnime = type === 'anime';
  const characters = media.jiten?.mainDeck.characterCount || media.characters;
  const rows: [string, string][] = [
    ['Format', isAnime ? (FORMATS[facts?.format ?? ''] ?? '') : ''],
    ['Released', released(media, facts)],
    ['Status', STATUSES[facts?.status ?? ''] ?? ''],
    ['Seasons', count(media.seasons)],
    ['Episodes', type === 'movie' ? '' : count(media.episodes)],
    [type === 'movie' ? 'Length' : 'Episode length', duration(type === 'movie' ? media.runtime : media.episodeDuration)],
    ['Volumes', count(media.volumes)],
    ['Chapters', count(media.chapters)],
    ['Pages', count(media.pageCount)],
    ['Characters', count(characters)],
    ['Usual length', type === 'vn' ? duration(facts?.minutes && Math.round(facts.minutes / 60) * 60) : ''],
    [isWatched ? 'Studio' : 'Developer', names(facts?.makers)],
    ['Director', names(facts?.directors)],
    [isWatched || type === 'vn' ? 'Writer' : 'Author', names(media.authors?.length ? media.authors : facts?.writers)],
    // A light novel is often its own source, which says nothing.
    ['Based on', isWatched && facts?.source !== 'original' ? words(facts?.source) : ''],
    ['Platforms', names(media.platforms, 5)],
    ['Language', media.originalLanguage ? languageName(media.originalLanguage) : ''],
  ];
  return rows.filter(([, value]) => value).map(([label, value]) => ({ label, value }));
}
