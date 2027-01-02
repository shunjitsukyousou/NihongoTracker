import type { IMakerPreview, IWork } from '../types';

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

/** Developers count as studios. */
export const isStudio = (id: string) => /^(ast|p)\d+$/.test(id);

/** Such as "Writer, Music". */
export const makerRoles = ({ makerId, roles }: Pick<IMakerPreview, 'makerId' | 'roles'>) => roles.join(', ') || makerSource(makerId).label;

/** What a maker did in a title. A voice actor shows the characters. */
export const workNote = ({ roles, characters }: IWork) =>
  roles.map((role) => (role === 'Voice actor' && characters?.length ? `Voice of ${characters.join(', ')}` : role)).join(', ');

/** Joins the roles of a title that a source gives more than once, also on different pages. */
export function joinWorks(works: IWork[]): IWork[] {
  const joined = new Map<string, IWork>();
  for (const work of works) {
    const key = `${work.type}:${work.contentId}`;
    const known = joined.get(key);
    const roles = [...(known?.roles ?? []), ...work.roles];
    const characters = [...(known?.characters ?? []), ...(work.characters ?? [])];
    joined.set(key, { ...work, roles: [...new Set(roles)], characters: [...new Set(characters)] });
  }
  return [...joined.values()];
}
