import { isBrowsed } from '../api/browseApi';
import { languageName } from './immersionLanguages';
import { authorId, makerPath } from './makers';
import type { IMakerRef, IMediaPage, IRelatedTitlesResponse, ITitleFacts } from '../types';

/** A piece of a text. With `to`, it is a link. */
export interface FactPart {
  text: string;
  to?: string;
  /** The person or the studio that the link opens. */
  makerId?: string;
}

export interface FactRow {
  label: string;
  /** The parts make one text. */
  parts: FactPart[];
}

/** The type of the title for a source of AniList. The app cannot find the other sources there. */
const SOURCE_TYPES: Record<string, IMediaPage['type']> = {
  manga: 'manga',
  light_novel: 'light-novel',
  web_novel: 'light-novel',
  novel: 'light-novel',
};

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
const plain = (text: string): FactPart[] => (text ? [{ text }] : []);

/** Puts a comma between the names, in a part of its own. */
const joined = (names: FactPart[]) => names.flatMap((name, index) => (index > 0 ? [{ text: ', ' }, name] : [name]));

/** An answer that the computer kept from an older version has only the names. */
function makers(list: (IMakerRef | string)[] | undefined): FactPart[] {
  return joined((list ?? []).map((maker) =>
    typeof maker === 'string' ? { text: maker } : { text: maker.original ?? maker.name, to: makerPath(maker.id), makerId: maker.id },
  ));
}

const SHOWN_NAMES = 6;

/** The parts that a long fact shows first, and the number of the names after them. */
export function shortFact(parts: FactPart[]): { shown: FactPart[]; hidden: number } {
  // A comma is between two names.
  const names = (parts.length + 1) / 2;
  return names > SHOWN_NAMES
    ? { shown: parts.slice(0, SHOWN_NAMES * 2 - 1), hidden: names - SHOWN_NAMES }
    : { shown: parts, hidden: 0 };
}

/** The saved authors have no ID. The one of free reading can be the name of a site. */
function authors({ type, authors: saved }: IMediaPage, facts: ITitleFacts | null | undefined): FactPart[] {
  if (!saved?.length) return makers(facts?.writers);
  return type === 'book' ? makers(saved.map((name) => ({ id: authorId(name), name }))) : joined(saved.map((text) => ({ text })));
}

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

function released(media: IMediaPage, facts: ITitleFacts | null | undefined): FactPart[] {
  const start = media.airingStartDate ?? media.publishedDate;
  const year = facts?.year ?? (start ? new Date(start).getUTCFullYear() : media.releaseYear);
  if (!year) return [];
  const { type } = media;
  const to = isBrowsed(type) ? `/browse?${new URLSearchParams({ types: type, year: String(year) })}` : undefined;
  // The link finds the whole year, so the season is not in it.
  return [...plain(facts?.season ? `${words(facts.season)} ` : ''), { text: String(year), to }];
}

/** The kind of the source, with a link when the relations have one title of this kind as the source. */
function basedOn(facts: ITitleFacts | null | undefined, relations: IRelatedTitlesResponse['relations']): FactPart[] {
  // A light novel is often its own source, which says nothing.
  if (!facts?.source || facts.source === 'original') return [];
  const type = SOURCE_TYPES[facts.source];
  const sources = relations.filter((other) => other.relation === 'source' && other.type === type);
  const to = sources.length === 1 ? `/${sources[0].type}/${encodeURIComponent(sources[0].contentId)}` : undefined;
  return [{ text: words(facts.source), to }];
}

/** Such as "8.2 / 10", from the 0 to 100 of the sources. */
export function sourceScore(facts: ITitleFacts | null | undefined): string {
  return facts?.score ? `${(facts.score / 10).toFixed(1)} / 10` : '';
}

/** The facts of a title that somebody knows, in the order of the page. */
export function titleFacts(
  media: IMediaPage,
  facts: ITitleFacts | null | undefined,
  relations: IRelatedTitlesResponse['relations'] = [],
  /** AniList gives the voice actors in an answer of their own. */
  actors?: IMakerRef[],
): FactRow[] {
  const { type } = media;
  const isWatched = type === 'anime' || type === 'movie' || type === 'tv show';
  const isAnime = type === 'anime';
  const characters = media.jiten?.mainDeck.characterCount || media.characters;
  const rows: [string, string | FactPart[]][] = [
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
    [isWatched ? 'Studio' : 'Developer', makers(facts?.makers)],
    ['Director', makers(facts?.directors)],
    [isWatched || type === 'vn' ? 'Writer' : 'Author', authors(media, facts)],
    ['Character design', makers(facts?.characterDesigners)],
    ['Artist', makers(facts?.artists)],
    ['Music', makers(facts?.musicians)],
    ['Vocals', makers(facts?.singers)],
    ['Voice actors', makers(actors ?? facts?.voices)],
    ['Based on', isWatched ? basedOn(facts, relations) : ''],
    ['Platforms', (media.platforms ?? []).slice(0, 5).join(', ')],
    ['Language', media.originalLanguage ? languageName(media.originalLanguage) : ''],
  ];
  return rows
    .map(([label, value]) => ({ label, parts: typeof value === 'string' ? plain(value) : value }))
    .filter(({ parts }) => parts.length > 0);
}
