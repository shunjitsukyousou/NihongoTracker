import axios from 'axios';
import type { IMediaDocument } from '../types.js';

// TVmaze is free and needs no key. Its license requires a link to TVmaze, which the media page shows.
const TVMAZE_API = 'https://api.tvmaze.com';
const TIMEOUT_MS = 15000;
const ID_PREFIX = 'tvmaze-';
const JAPANESE_TEXT = /[\u3040-\u30ff\u3400-\u9fff]/;

export interface TvmazeShow {
  id: number;
  name: string;
  language?: string | null;
  genres?: string[];
  runtime?: number | null;
  averageRuntime?: number | null;
  premiered?: string | null;
  image?: { medium?: string; original?: string } | null;
  summary?: string | null;
  _embedded?: {
    akas?: { name: string; country?: { code?: string } | null }[];
    episodes?: { season?: number }[];
  };
}

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

export function tvmazeShowToDocument(show: TvmazeShow): IMediaDocument {
  const akas = show._embedded?.akas ?? [];
  const episodes = show._embedded?.episodes ?? [];
  const native = akas.find((aka) => JAPANESE_TEXT.test(aka.name))?.name;
  const english = akas.find((aka) =>
    ['US', 'GB'].includes(aka.country?.code ?? '')
  )?.name;
  return {
    contentId: `${ID_PREFIX}${show.id}`,
    type: 'tv show',
    title: {
      contentTitleNative: native ?? show.name,
      contentTitleRomaji: native ? show.name : undefined,
      contentTitleEnglish: english,
    },
    contentImage: show.image?.original ?? show.image?.medium,
    description: show.summary
      ? [{ description: plainText(show.summary), language: 'eng' }]
      : [],
    genres: show.genres ?? [],
    releaseYear: Number(show.premiered?.slice(0, 4)) || null,
    synonyms: akas.map((aka) => aka.name).filter((name) => name !== show.name),
    episodeDuration: show.averageRuntime ?? show.runtime ?? undefined,
    ...(episodes.length > 0 && {
      episodes: episodes.length,
      seasons: new Set(episodes.map((episode) => episode.season)).size,
    }),
    isAdult: false,
  };
}

/** Searches Japanese shows. Other languages are not immersion in Japanese. */
export async function searchTvmaze(query: string): Promise<IMediaDocument[]> {
  const { data } = await axios.get<{ show: TvmazeShow }[]>(
    `${TVMAZE_API}/search/shows`,
    { params: { q: query }, timeout: TIMEOUT_MS }
  );
  return data
    .filter(({ show }) => show.language === 'Japanese')
    .map(({ show }) => tvmazeShowToDocument(show));
}

export async function getTvmazeShow(
  contentId: string
): Promise<IMediaDocument | null> {
  if (!/^tvmaze-\d+$/.test(contentId)) return null;
  const { data, status } = await axios.get<TvmazeShow>(
    `${TVMAZE_API}/shows/${contentId.slice(ID_PREFIX.length)}?embed[]=akas&embed[]=episodes`,
    {
      timeout: TIMEOUT_MS,
      validateStatus: (code) => code === 200 || code === 404,
    }
  );
  return status === 200 ? tvmazeShowToDocument(data) : null;
}
