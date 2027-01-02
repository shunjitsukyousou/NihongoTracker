import api from './axiosConfig';
import type { ILog, IMediaDocument } from '../types';
import { CUSTOM_PROGRAM, type IProgram, type IProgramInput, type IProgramOnDisk } from './programsApi';

/** A game or another program in the library. It syncs, and its program stays on one computer. */
export interface ILibraryEntry extends Pick<IProgram, '_id' | 'mediaId' | 'type' | 'logType' | 'media' | 'createdAt'> {
  /** The page of the download, or a magnet. */
  link: string | null;
  /** The program on this computer. */
  program: IProgram | null;
  /** The names of the other computers that have it. */
  computers: string[];
  /** Only with one entry: what the disk has of its program. */
  state?: IProgramOnDisk['state'];
}

export type LibraryTitle = Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'isAdultImage'>;

export interface ILibraryInput {
  /** A title, or a name with a log type. Without both, they stay. */
  title?: LibraryTitle;
  name?: string;
  logType?: ILog['type'];
  link?: string;
  /** Null takes the program off this computer. Without the field, it stays. */
  program?: IProgramInput | null;
}

const entryPath = ({ type, mediaId }: Pick<ILibraryEntry, 'type' | 'mediaId'>) =>
  `library/${encodeURIComponent(type)}/${encodeURIComponent(mediaId)}`;

export async function getLibraryFn() {
  const { data } = await api.get<ILibraryEntry[]>('library');
  return data;
}

export async function getLibraryEntryFn(type: string, mediaId: string) {
  const { data } = await api.get<ILibraryEntry | null>(entryPath({ type: type as ILibraryEntry['type'], mediaId }));
  return data;
}

/** Changes an entry, or adds one without `entry`. */
export async function saveLibraryEntryFn(entry: ILibraryEntry | null, { title, name, ...input }: ILibraryInput) {
  const what = title
    ? { type: title.type, mediaId: title.contentId, media: title }
    : name !== undefined
      ? { type: CUSTOM_PROGRAM, name }
      : {};
  const body = { ...what, ...input };
  const { data } = entry ? await api.put<ILibraryEntry>(entryPath(entry), body) : await api.post<ILibraryEntry>('library', body);
  return data;
}

/** Deletes the entry on all computers. */
export async function deleteLibraryEntryFn(entry: ILibraryEntry) {
  await api.delete(entryPath(entry));
}

/** Opens the link on this computer: a page in the browser, or a magnet in the torrent program. */
export async function openLibraryLinkFn(entry: ILibraryEntry) {
  await api.post(`${entryPath(entry)}/open-link`);
}
