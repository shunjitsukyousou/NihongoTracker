import type { IMediaDocument } from '../types';
import type { Notebook } from '../utils/notebooks';
import type { NoteTarget, NoteTargetKind } from '../utils/noteMentions';
import api from './axiosConfig';

type TitleOfNote = Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'originalLanguage'>;

export interface INoteCategory {
  id: string;
  name: string;
  color: string;
}

export interface IConnectedTitle {
  type: string;
  mediaId: string;
  media: TitleOfNote | null;
  /** The titles of one series are connected without a choice of the owner. */
  isSeries: boolean;
  pages: number;
}

export interface INotebook {
  isOn: boolean;
  categories: INoteCategory[];
  connected: IConnectedTitle[];
  /** The note for the next log. */
  draft: string;
}

/** What the owner thinks of a theory now. */
export type TheoryState = 'open' | 'confirmed' | 'wrong';

/** A category without an ID is a new one. */
export type NotebookChange = { isOn?: boolean; categories?: (Omit<INoteCategory, 'id'> & { id?: string })[] };

export interface INotePage {
  _id: string;
  /** `stem`, or the type of the title. */
  type: string;
  mediaId: string | null;
  category: INoteCategory | null;
  /** Null for a page that is no theory. */
  state: TheoryState | null;
  /** The moment when the owner set the theory to confirmed or wrong. */
  settledAt?: string | null;
  name: string;
  names: string[];
  text: string;
  /** The character of the source that the page comes from. */
  characterId?: string;
  image?: string | null;
  isAdultImage?: boolean;
  /** The title of the page. Null for STEM, or when no source has it. */
  media?: TitleOfNote | null;
  createdAt: string;
  updatedAt: string;
}

/** A text that a newer version of its note replaced, for example after a change on two computers. */
export interface IReplacedText {
  _id: string;
  source: 'page' | 'draft' | 'topic';
  /** The ID of the page or of the topic. */
  targetId: string;
  /** Null for the note for the next log, and for a topic that is gone. */
  name: string | null;
  isGone: boolean;
  text: string;
  writtenAt: string;
}

/** An empty category takes the page out of its one. */
export type NotePageInput = Partial<Pick<INotePage, 'name' | 'names' | 'text'> & { category: string; state: TheoryState; textBefore: string }>;

/** A page or a topic as the suggestions show it. */
export interface INoteCard {
  kind: NoteTargetKind;
  id: string;
  type: string;
  category: INoteCategory | null;
  /** Null for a topic and for a page that is no theory. */
  state?: TheoryState | null;
  name: string;
  names: string[];
  image?: string | null;
  isAdultImage?: boolean;
  media?: TitleOfNote | null;
  /** The topics above a topic, from the subject down. */
  path?: string[];
}

export interface IFoundNotes {
  pages: INoteCard[];
  /** Other titles with pages. The pages of one show after its name and a slash. */
  titles: TitleOfNote[];
}

export interface INotePreview extends INoteCard {
  text: string;
  /** The number of texts that mention it. */
  mentions: number;
}

export interface IMentioned {
  source: 'log' | 'savedLine' | 'stemLog' | 'exercise';
  id: string;
  date: string;
  unknownDate?: boolean;
  name: string | null;
  /** For a saved line, its note. */
  text: string;
  /** The saved line itself. */
  line?: string;
  language?: string | null;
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

/** The color of each page by its ID. */
export async function getNoteColorsFn() {
  return (await api.get<Record<string, string>>('notes/colors')).data;
}

export async function getNotebookFn(notebook: Notebook) {
  return (await api.get<INotebook>('notes/notebook', { params: notebook })).data;
}

export async function changeNotebookFn(notebook: Notebook, change: NotebookChange) {
  return (await api.patch<INotebook>('notes/notebook', { ...notebook, ...change })).data;
}

/** `textBefore` is the text that the page had. Another one on the server then stays as a replaced text. */
export async function saveNoteDraftFn(notebook: Notebook, text: string, textBefore: string) {
  await api.put('notes/draft', { ...notebook, text, textBefore });
}

/** Removes the note that a log took. A newer text on the server stays. */
export async function takeNoteDraftFn(notebook: Notebook, text: string) {
  await api.post('notes/draft/taken', { ...notebook, text });
}

export async function connectNotebookFn(notebook: Notebook, other: { type: string; mediaId: string }, isConnected: boolean) {
  return (await api.post<INotebook>('notes/connections', { ...notebook, other, isConnected })).data;
}

export async function addCharacterPageFn(notebook: Notebook, characterId: string) {
  return (await api.post<INotePage>('notes/characters', { ...notebook, characterId })).data;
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
  return (await api.get<IFoundNotes>('notes/find', { params: { ...notebook, search } })).data;
}

export async function getNotePreviewFn(note: NoteTarget) {
  return (await api.get<INotePreview>(`notes/card/${target(note)}`)).data;
}

export async function getReplacedTextsFn(notebook: Notebook) {
  return (await api.get<IReplacedText[]>('notes/copies', { params: notebook })).data;
}

export async function restoreReplacedTextFn(id: string) {
  await api.post(`notes/copies/${encodeURIComponent(id)}/restore`);
}

export async function deleteReplacedTextFn(id: string) {
  await api.delete(`notes/copies/${encodeURIComponent(id)}`);
}

export async function getMentionedInFn(note: NoteTarget) {
  return (await api.get<IMentionedIn>(`notes/mentioned-in/${target(note)}`)).data;
}
