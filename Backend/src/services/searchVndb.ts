import type { IMediaDocument } from '../types.js';
import type { IVnCharacter } from '../models/vnCharacter.model.js';
import { ExpiringCache } from './expiringCache.js';
import type { CachedMedia } from './mediaCache.js';
import {
  MAX_VN_SCREENSHOTS,
  TASTE_MAX_SEIYUU,
  TASTE_MAX_TAGS,
  TASTE_MIN_TAG_SCORE,
  TASTE_MIN_VOTES,
  VN_CHARACTER_ROLES,
  VN_GENRE_TAGS,
  cleanVndbDescription,
  isVnCharacterRole,
  mergeVnCharacterLink,
  pickVnBannerScreenshot,
  type IVnCharacterLink,
  type IVnScreenshot,
} from './vndbFilterPolicy.js';
import {
  isTasteTag,
  type TasteFeature,
  type VnTasteFeatures,
} from './vnTaste.js';
import { VndbTooMuchDataError, vndbRequest } from './vndbUserList.js';

const VN_FIELDS = [
  'olang',
  'titles.lang',
  'titles.title',
  'titles.latin',
  'aliases',
  'released',
  'description',
  'image.url',
  'image.sexual',
  'screenshots.url',
  'screenshots.thumbnail',
  'screenshots.dims',
  'screenshots.sexual',
  'screenshots.violence',
  'screenshots.votecount',
].join(',');
const SEARCH_RESULTS = 20;
const IDS_PER_REQUEST = 50;

type VndbFilter = [string, ...unknown[]];

interface VndbImage {
  url: string;
  sexual?: number;
}

export interface VndbVn {
  id: string;
  olang?: string;
  titles?: Array<{ lang: string; title: string; latin?: string | null }>;
  aliases?: string[];
  released?: string | null;
  description?: string | null;
  image?: VndbImage | null;
  screenshots?: Array<
    VndbImage & {
      thumbnail: string;
      dims?: [number, number];
      violence?: number;
      votecount?: number;
    }
  >;
}

function toScreenshots(vn: VndbVn): IVnScreenshot[] {
  return (vn.screenshots ?? []).slice(0, MAX_VN_SCREENSHOTS).map((shot) => ({
    url: shot.url,
    thumbnailUrl: shot.thumbnail,
    width: shot.dims?.[0] ?? null,
    height: shot.dims?.[1] ?? null,
    // VNDB rates images from 0 to 2. Treat an image without votes as adult.
    isAdult:
      !shot.votecount || (shot.sexual ?? 2) >= 1 || (shot.violence ?? 0) >= 1.5,
  }));
}

/** VNDB dates can be partial, such as "2024-03", or "TBA". */
function releaseYear(released: string | null | undefined): number | null {
  const year = released?.match(/^\d{4}/)?.[0];
  return year ? Number(year) : null;
}

export function vndbTitle(
  vn: Pick<VndbVn, 'id' | 'olang' | 'titles'>
): IMediaDocument['title'] {
  const titles = vn.titles ?? [];
  const original = titles.find((title) => title.lang === vn.olang);
  const english = titles.find((title) => title.lang === 'en');
  return {
    contentTitleNative: original?.title ?? english?.title ?? vn.id,
    contentTitleRomaji: original?.latin ?? undefined,
    contentTitleEnglish: english?.title,
  };
}

export function vndbVnToDocument(vn: VndbVn, isAdult: boolean): IMediaDocument {
  const screenshots = toScreenshots(vn);
  return {
    contentId: vn.id,
    type: 'vn',
    title: vndbTitle(vn),
    contentImage: vn.image?.url,
    coverImage: pickVnBannerScreenshot(screenshots) ?? undefined,
    screenshots,
    description: vn.description
      ? [{ description: vn.description, language: 'eng' }]
      : [],
    synonyms: vn.aliases ?? [],
    isAdult,
    isAdultImage: (vn.image?.sexual ?? 0) >= 1,
    releaseYear: releaseYear(vn.released),
  };
}

async function queryVndb<T>(
  path: string,
  body: Record<string, unknown>
): Promise<{ results: T[]; more: boolean }> {
  const response = await vndbRequest<{ results?: T[]; more?: boolean }>(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return { results: response.results ?? [], more: response.more === true };
}

async function queryVns(body: Record<string, unknown>): Promise<VndbVn[]> {
  return (await queryVndb<VndbVn>('/vn', body)).results;
}

function idFilter(ids: string[]): VndbFilter {
  const filters = ids.map((id) => ['id', '=', id] as VndbFilter);
  return filters.length === 1 ? filters[0] : ['or', ...filters];
}

async function findAdultIds(vns: VndbVn[]): Promise<Set<string>> {
  if (vns.length === 0) return new Set();
  // A VN is adult when one of its releases is adult. Only a filter can tell this.
  const adult = await queryVns({
    filters: [
      'and',
      idFilter(vns.map((vn) => vn.id)),
      ['release', '=', ['or', ['has_ero', '=', 1], ['minage', '>=', 18]]],
    ],
    results: vns.length,
  });
  return new Set(adult.map((vn) => vn.id));
}

async function toDocuments(vns: VndbVn[]): Promise<IMediaDocument[]> {
  const adultIds = await findAdultIds(vns);
  return vns.map((vn) => vndbVnToDocument(vn, adultIds.has(vn.id)));
}

/** Searches VNDB for visual novels with a Japanese release. */
export async function searchVndb(query: string): Promise<IMediaDocument[]> {
  return toDocuments(
    await queryVns({
      filters: [
        'and',
        ['search', '=', query],
        ['release', '=', ['lang', '=', 'ja']],
      ],
      fields: VN_FIELDS,
      sort: 'searchrank',
      results: SEARCH_RESULTS,
    })
  );
}

export async function getVndbVns(ids: string[]): Promise<IMediaDocument[]> {
  const documents: IMediaDocument[] = [];
  for (let index = 0; index < ids.length; index += IDS_PER_REQUEST) {
    const batch = ids.slice(index, index + IDS_PER_REQUEST);
    documents.push(
      ...(await toDocuments(
        await queryVns({
          filters: idFilter(batch),
          fields: VN_FIELDS,
          results: batch.length,
        })
      ))
    );
  }
  return documents;
}

const CATALOGUE_FIELDS = [
  'olang',
  'titles.lang',
  'titles.title',
  'titles.latin',
  'aliases',
  'released',
  'description',
  'image.url',
  'image.sexual',
  'votecount',
  'rating',
  'tags.id',
  'tags.name',
  'tags.category',
  'tags.rating',
  'tags.spoiler',
  'tags.lie',
  'developers.id',
  'developers.name',
  'staff.id',
  'staff.name',
  'staff.role',
].join(',');
// Tags and casts make each result large, and VNDB rejects large responses.
export const CATALOGUE_BATCH_SIZE = 25;
const ID_PAGE_SIZE = 100;

interface VndbCatalogueVn extends VndbVn {
  votecount?: number;
  rating?: number | null;
  tags?: Array<{
    id: string;
    name: string;
    category: string;
    rating: number;
    spoiler: number;
    lie: boolean;
  }>;
  developers?: Array<{ id: string; name: string }>;
  staff?: Array<{ id: string; name: string; role: string }>;
}

function people(vn: VndbCatalogueVn, role: string): TasteFeature[] {
  const staff = (vn.staff ?? []).filter((person) => person.role === role);
  return [
    ...new Map(
      staff.map(({ id, name }) => [id, { id, name, w: 1 }] as const)
    ).values(),
  ];
}

interface VndbCastVn {
  id: string;
  va?: Array<{
    staff: { id: string; name: string };
    character: { vns?: Array<{ id: string; role: string }> };
  }>;
}

/** Voice actors of one VN. The actors of the main characters come first. */
export function vndbCast(vn: VndbCastVn): TasteFeature[] {
  const ranks = new Map<string, { name: string; rank: number }>();
  for (const { staff, character } of vn.va ?? []) {
    const roles = (character.vns ?? [])
      .filter((link) => link.id === vn.id && isVnCharacterRole(link.role))
      .map((link) => (VN_CHARACTER_ROLES as readonly string[]).indexOf(link.role));
    const rank = Math.min(VN_CHARACTER_ROLES.length, ...roles);
    const current = ranks.get(staff.id);
    if (!current || rank < current.rank) ranks.set(staff.id, { name: staff.name, rank });
  }
  return [...ranks]
    .sort((a, b) => a[1].rank - b[1].rank)
    .slice(0, TASTE_MAX_SEIYUU)
    .map(([id, { name }]) => ({ id, name, w: 1 }));
}

/** Runs a request for many IDs. When VNDB rejects its size, two smaller requests replace it. */
async function queryInParts<T>(
  ids: string[],
  query: (part: string[]) => Promise<T[]>
): Promise<T[]> {
  if (ids.length === 0) return [];
  try {
    return await query(ids);
  } catch (error) {
    if (!(error instanceof VndbTooMuchDataError) || ids.length === 1) throw error;
    const middle = Math.ceil(ids.length / 2);
    return [
      ...(await queryInParts(ids.slice(0, middle), query)),
      ...(await queryInParts(ids.slice(middle), query)),
    ];
  }
}

async function getCasts(ids: string[]): Promise<Map<string, TasteFeature[]>> {
  const vns = await queryInParts(
    ids,
    async (part) =>
      (
        await queryVndb<VndbCastVn>('/vn', {
          filters: idFilter(part),
          fields:
            'va.staff.id, va.staff.name, va.character.vns.id, va.character.vns.role',
          results: part.length,
        })
      ).results
  );
  return new Map(vns.map((vn) => [vn.id, vndbCast(vn)]));
}

/** The same rules as the features from the VNDB dump. */
export function vndbTasteFeatures(
  vn: VndbCatalogueVn,
  seiyuu: TasteFeature[] = []
): VnTasteFeatures {
  const tags = (vn.tags ?? [])
    .filter(
      (tag) =>
        isTasteTag({ name: tag.name, cat: tag.category, applicable: true }) &&
        tag.rating >= TASTE_MIN_TAG_SCORE &&
        tag.spoiler < 2 &&
        !tag.lie
    )
    .map(({ id, name, rating }) => ({
      id,
      name,
      w: Math.round((Math.min(rating, 3) / 3) * 100) / 100,
    }))
    .sort((a, b) => b.w - a.w || a.id.localeCompare(b.id))
    .slice(0, TASTE_MAX_TAGS);
  return {
    tags,
    writers: people(vn, 'scenario'),
    directors: people(vn, 'director'),
    seiyuu,
    developers: (vn.developers ?? []).map(({ id, name }) => ({ id, name, w: 1 })),
  };
}

async function toCatalogueEntries(vns: VndbCatalogueVn[]): Promise<CachedMedia[]> {
  const adultIds = await findAdultIds(vns);
  const casts = await getCasts(vns.map((vn) => vn.id));
  return vns.map((vn) => {
    const features = vndbTasteFeatures(vn, casts.get(vn.id));
    return {
      media: {
        ...vndbVnToDocument(vn, adultIds.has(vn.id)),
        genres: features.tags
          .map((tag) => tag.name)
          .filter((name) => VN_GENRE_TAGS.has(name)),
      },
      catalogue: 'vndb',
      votes: vn.votecount ?? null,
      rating: vn.rating ?? null,
      features,
      // The screenshots are read when the user opens the VN.
      partial: true,
    };
  });
}

/** IDs of VNs with a Japanese release, most voted first. */
export async function getPopularVndbIds(
  page: number
): Promise<{ ids: string[]; more: boolean }> {
  const { results, more } = await queryVndb<{ id: string }>('/vn', {
    filters: [
      'and',
      ['release', '=', ['lang', '=', 'ja']],
      ['votecount', '>=', TASTE_MIN_VOTES],
    ],
    sort: 'votecount',
    reverse: true,
    results: ID_PAGE_SIZE,
    page,
  });
  return { ids: results.map((vn) => vn.id), more };
}

export async function getVndbCatalogueEntries(
  ids: string[]
): Promise<CachedMedia[]> {
  const entries: CachedMedia[] = [];
  for (let index = 0; index < ids.length; index += CATALOGUE_BATCH_SIZE) {
    const vns = await queryInParts(
      ids.slice(index, index + CATALOGUE_BATCH_SIZE),
      async (part) =>
        (
          await queryVndb<VndbCatalogueVn>('/vn', {
            filters: idFilter(part),
            fields: CATALOGUE_FIELDS,
            results: part.length,
          })
        ).results
    );
    entries.push(...(await toCatalogueEntries(vns)));
  }
  return entries;
}

interface VndbCharacter {
  id: string;
  name: string;
  original?: string | null;
  image?: (VndbImage & { votecount?: number }) | null;
  description?: string | null;
  age?: number | null;
  height?: number | null;
  birthday?: [number, number] | null;
  blood_type?: string | null;
  vns?: Array<{ id: string; role: string; spoiler: number }>;
}

export type VndbCharacterView = Omit<IVnCharacter, 'mediaId' | 'syncedAt'>;

const CHARACTER_PAGE_SIZE = 100;
const CHARACTER_MAX_PAGES = 5;
const characterCache = new ExpiringCache<Promise<VndbCharacterView[]>>(
  24 * 60 * 60 * 1000,
  200
);

export function vndbCharacterView(
  character: VndbCharacter,
  vnId: string
): VndbCharacterView[] {
  const links: IVnCharacterLink[] = [];
  for (const { id, role, spoiler } of character.vns ?? []) {
    // VNDB repeats a link for each release.
    if (id === vnId && isVnCharacterRole(role)) {
      mergeVnCharacterLink(links, { vnId: id, role, spoiler });
    }
  }
  const [link] = links;
  if (!link) return [];
  const { image } = character;
  return [
    {
      characterId: character.id,
      name: character.name,
      original: character.original ?? null,
      image: image?.url ?? null,
      isAdultImage: Boolean(image) && (!image?.votecount || (image.sexual ?? 2) >= 1),
      role: link.role,
      spoiler: link.spoiler,
      description: cleanVndbDescription(character.description ?? null),
      age: character.age ?? null,
      height: character.height ?? null,
      birthMonth: character.birthday?.[0] ?? null,
      birthDay: character.birthday?.[1] ?? null,
      bloodType: character.blood_type?.toUpperCase() ?? null,
    },
  ];
}

async function readCharacters(vnId: string): Promise<VndbCharacterView[]> {
  const characters: VndbCharacterView[] = [];
  for (let page = 1; page <= CHARACTER_MAX_PAGES; page += 1) {
    const { results, more } = await queryVndb<VndbCharacter>('/character', {
      filters: ['vn', '=', ['id', '=', vnId]],
      fields:
        'name, original, image.url, image.sexual, image.votecount, description, age, height, birthday, blood_type, vns.id, vns.role, vns.spoiler',
      results: CHARACTER_PAGE_SIZE,
      page,
    });
    characters.push(...results.flatMap((item) => vndbCharacterView(item, vnId)));
    if (!more) break;
  }
  return characters;
}

/** Reads the characters of a VN. They are cached in memory for a day and never stored. */
export async function getVndbCharacters(
  vnId: string
): Promise<VndbCharacterView[]> {
  const cached = characterCache.get(vnId);
  if (cached) return cached;
  const request = readCharacters(vnId);
  characterCache.set(vnId, request);
  try {
    return await request;
  } catch (error) {
    characterCache.delete(vnId);
    throw error;
  }
}
