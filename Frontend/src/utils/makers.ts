import type { IWork } from '../types';

/** The page of the other works of a person or a studio. */
export const makerPath = (id: string) => `/makers/${encodeURIComponent(id)}`;

const AUTHOR = 'author:';
/** The sources of books give only the name of an author. */
export const authorId = (name: string) => `${AUTHOR}${name}`;

export interface MakerSource {
  /** What the maker is. */
  label: string;
  /** The page of the maker on the source. A book author has none. */
  link?: { name: string; url: string };
}

/** The start of an ID says its source. See `makers::Id` of the server. */
export function makerSource(id: string): MakerSource {
  if (id.startsWith(AUTHOR)) return { label: 'Author' };
  const [, prefix = '', number = ''] = /^(ast|as|s|p)(\d+)$/.exec(id) ?? [];
  if (prefix === 'ast') return { label: 'Studio', link: { name: 'AniList', url: `https://anilist.co/studio/${number}` } };
  if (prefix === 'as') return { label: 'Person', link: { name: 'AniList', url: `https://anilist.co/staff/${number}` } };
  const link = prefix ? { name: 'VNDB', url: `https://vndb.org/${id}` } : undefined;
  return { label: prefix === 'p' ? 'Developer' : 'Person', link };
}

/** Joins the roles of a title that a source gives more than once, also on different pages. */
export function joinWorks(works: IWork[]): IWork[] {
  const joined = new Map<string, IWork>();
  for (const work of works) {
    const key = `${work.type}:${work.contentId}`;
    const roles = [...(joined.get(key)?.roles ?? []), ...work.roles];
    joined.set(key, { ...work, roles: [...new Set(roles)] });
  }
  return [...joined.values()];
}
