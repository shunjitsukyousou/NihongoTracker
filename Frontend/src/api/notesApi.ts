import type { Notebook } from '../constants/noteCategories';
import type { IMediaDocument } from '../types';
import type { NoteTarget, NoteTargetKind } from '../utils/noteMentions';
import api from './axiosConfig';

type TitleOfNote = Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'originalLanguage'>;

export interface INotePage {
  _id: string;
  /** `stem`, or the type of the title. */
  type: string;
  mediaId: string | null;
  category: string;
  name: string;
  names: string[];
  text: string;
  /** The title of the page. Null for STEM, or when no source has it. */
  media?: TitleOfNote | null;
  createdAt: string;
  updatedAt: string;
}

export type NotePageInput = Partial<Pick<INotePage, 'category' | 'name' | 'names' | 'text'>>;

/** A page or a topic as the suggestions show it. */
export interface INoteCard {
  kind: NoteTargetKind;
  id: string;
  type: string;
  category: string;
  name: string;
  names: string[];
  media?: TitleOfNote | null;
  /** The topics above a topic, from the subject down. */
  path?: string[];
}

export interface INotePreview extends INoteCard {
  text: string;
  /** The number of texts that mention it. */
  mentions: number;
}

export interface IMentioned {
  source: 'log' | 'stemLog' | 'exercise';
  id: string;
  date: string;
  unknownDate?: boolean;
  name: string | null;
  text: string;
  type?: string;
  media?: TitleOfNote | null;
}

export interface IMentionedIn {
  /** From the oldest to the newest. */
  dated: IMentioned[];
  pages: INoteCard[];
}

const target = ({ kind, id }: NoteTarget) => `${kind}/${encodeURIComponent(id)}`;

export async function getNotePagesFn(notebook: Notebook) {
  return (await api.get<INotePage[]>('notes/pages', { params: notebook })).data;
}

/** The category of each page by its ID. */
export async function getNoteCategoriesFn() {
  return (await api.get<Record<string, string>>('notes/categories')).data;
}

export async function getNotePageFn(id: string) {
  return (await api.get<INotePage>(`notes/pages/${encodeURIComponent(id)}`)).data;
}

export async function addNotePageFn(notebook: Notebook, page: NotePageInput) {
  return (await api.post<INotePage>('notes/pages', { ...notebook, ...page })).data;
}

export async function updateNotePageFn(id: string, changes: NotePageInput) {
  return (await api.patch<INotePage>(`notes/pages/${encodeURIComponent(id)}`, changes)).data;
}

export async function deleteNotePageFn(id: string) {
  await api.delete(`notes/pages/${encodeURIComponent(id)}`);
}

export async function findNotesFn(notebook: Notebook, search: string) {
  return (await api.get<INoteCard[]>('notes/find', { params: { ...notebook, search } })).data;
}

export async function getNotePreviewFn(note: NoteTarget) {
  return (await api.get<INotePreview>(`notes/card/${target(note)}`)).data;
}

export async function getMentionedInFn(note: NoteTarget) {
  return (await api.get<IMentionedIn>(`notes/mentioned-in/${target(note)}`)).data;
}
