import type { IGameFolder } from '../api/programsApi';
import type { SearchResultType } from '../types';

export type GameTitle = Pick<SearchResultType, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'isAdultImage'>;

/** What the owner chose for one folder. A name in place of a title makes a custom program. */
export interface GameChoice {
  isOn: boolean;
  program: string;
  title: GameTitle | null;
  name: string | null;
}

const plain = (text: string | null | undefined) =>
  (text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const names = ({ title }: GameTitle) =>
  [title.contentTitleNative, title.contentTitleRomaji, title.contentTitleEnglish].map(plain).filter(Boolean);

const isExact = (query: string, title: GameTitle) => names(title).includes(plain(query));

export const titleKey = (title: Pick<GameTitle, 'type' | 'contentId'>) => `${title.type}:${title.contentId}`;

/** The title to suggest for a folder: one with the same name, or else the first result. */
export function bestTitle(query: string, found: GameTitle[]): GameTitle | null {
  return found.find((title) => isExact(query, title)) ?? found[0] ?? null;
}

/**
 * The first choice for a folder. It is on only when the name of the title is the same and the title has
 * no program yet, so a wrong match is never on by itself.
 */
export function firstChoice(game: IGameFolder, found: GameTitle[], linked: ReadonlySet<string>): GameChoice {
  const title = bestTitle(game.query, found);
  const isOn = title !== null && isExact(game.query, title) && !linked.has(titleKey(title));
  return { isOn, program: game.programs[0], title, name: null };
}

/** The titles that more than one chosen folder has. A title can have only one program. */
export function repeatedTitles(choices: GameChoice[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { isOn, title, name } of choices) {
    if (!isOn || !title || name !== null) continue;
    const key = titleKey(title);
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  }
  return repeated;
}

/** The path of a program in the folder of its game. */
export function pathInFolder(folder: string, path: string): string {
  return path.startsWith(folder) ? path.slice(folder.length).replace(/^[\\/]+/, '') : path;
}
