import axios from 'axios';
import api from './axiosConfig';
import type { ILog, IMediaDocument } from '../types';

/** A program with a name of the user has this type in place of a media type. */
export const CUSTOM_PROGRAM = 'custom';
export type ProgramType = IMediaDocument['type'] | typeof CUSTOM_PROGRAM;

type ProgramMedia = Omit<Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'originalLanguage' | 'contentImage' | 'isAdult' | 'isAdultImage'>, 'type'> & {
  type: ProgramType;
};

export interface IProgram {
  _id: string;
  mediaId: string;
  type: ProgramType;
  /** The log type of a custom program. Null for a program of a title. */
  logType: ILog['type'] | null;
  path: string;
  /** The folder of the game, when it is not the one of the program. */
  folder?: string | null;
  /** The folder that the app copies when the game closes. */
  savesFolder?: string | null;
  /** Single files that the app copies too. Old programs do not have them. */
  savesFiles?: string[];
  arguments: string;
  processName: string;
  track: boolean;
  /** Start meikipop together with this program. */
  meikipop?: boolean;
  media: ProgramMedia;
  createdAt: string;
  launchedAt: string | null;
}

export interface IProgramInput {
  path: string;
  /** An empty text means the folder of the program. Without the field, the folder stays. */
  folder?: string;
  /** An empty text stops the copies of the saves. */
  savesFolder?: string;
  /** The full paths of single files. Without the field, they stay. */
  savesFiles?: string[];
  arguments: string;
  processName: string;
  track: boolean;
  /** Without the field, the choice stays. */
  meikipop?: boolean;
  /** Sets the path of meikipop for all programs of this computer. */
  meikipopPath?: string;
}

export interface IPlaySession {
  _id: string;
  program: string;
  mediaId: string;
  type: ProgramType;
  logType: ILog['type'] | null;
  media: ProgramMedia;
  startedAt: string;
  lastSeenAt: string;
  seconds: number;
  /** The characters that a texthooker counted. Old sessions do not have them. */
  characters?: number;
  /** The words that the user looked up. Without a number, nobody counted them. */
  lookups?: number | null;
  /** The characters of each 5 minutes with the focus. */
  parts?: number[];
  open: boolean;
}

/** The session that had the focus last, or the game that runs. */
export interface ICurrentPlaySession extends Omit<IPlaySession, '_id' | 'startedAt' | 'lastSeenAt'> {
  /** Null for a game without time, for example after its log. */
  _id: string | null;
  /** Its program has the focus now. */
  counts: boolean;
  /** The characters per hour of the last minutes. Null while there is no steady number. */
  speed: number | null;
  /** The usual speed, from the logs of the title or else of its type. It comes with `speed`. */
  usualSpeed?: { speed: number; ofTitle: boolean };
}

export interface IProgramStatus {
  tracking: boolean;
  canPick: boolean;
  /** The path of meikipop on this computer. */
  meikipop: string | null;
  /** The program file of Anki, and if the app opens it at the end of the day. */
  anki: { opens: boolean; path: string | null };
}

/** An empty path goes back to the one that the app finds. */
export async function setAnkiProgramFn(changes: { opens?: boolean; path?: string }) {
  await api.put('programs/anki', changes);
}

/** An empty path removes it. */
export async function setMeikipopFn(path: string) {
  await api.put('programs/meikipop', { path });
}

/** Gives null where programs are not available, such as on the phone port. */
export async function getProgramStatusFn(): Promise<IProgramStatus | null> {
  try {
    const { data } = await api.get<IProgramStatus>('programs/status');
    return data;
  } catch (error) {
    if (axios.isAxiosError(error) && (error.response?.status === 404 || error.response?.status === 403)) {
      return null;
    }
    throw error;
  }
}

const programPath = (type: string, contentId: string) =>
  `programs/${encodeURIComponent(type)}/${encodeURIComponent(contentId)}`;

export async function getProgramFn(type: string, contentId: string) {
  const { data } = await api.get<IProgram | null>(programPath(type, contentId));
  return data;
}

export interface IDetectedGame {
  /** The lowercase path of the program file. */
  _id: string;
  process: string;
  path: string;
  title: string;
  /** Search text from the window title. */
  query: string;
  engine: string | null;
  seconds: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface IOpenWindow {
  process: string;
  path: string;
  title: string;
  query: string;
  /** The ID of the program that this window already belongs to. */
  linked: string | null;
}

interface ICustomProgramInput extends IProgramInput {
  name: string;
  logType: ILog['type'];
}

type ProgramTarget = Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'isAdultImage'>;

/** With `detected`, the time of that detected game moves to a play session of the new program. */
export async function saveProgramFn(media: ProgramTarget, input: IProgramInput, detected?: string) {
  const snapshot: ProgramMedia = {
    contentId: media.contentId,
    type: media.type,
    title: media.title,
    contentImage: media.contentImage,
    isAdult: media.isAdult,
    isAdultImage: media.isAdultImage,
  };
  const { data } = await api.put<IProgram>(programPath(media.type, media.contentId), {
    ...input,
    media: snapshot,
    detected,
  });
  return data;
}

/** Adds a custom program, or changes one when `id` is set. */
export async function saveCustomProgramFn(input: ICustomProgramInput, id?: string, detected?: string) {
  if (id) {
    const { data } = await api.put<IProgram>(programPath(CUSTOM_PROGRAM, id), input);
    return data;
  }
  const { data } = await api.post<IProgram>('programs', { ...input, detected });
  return data;
}

export async function getProgramsFn() {
  const { data } = await api.get<IProgram[]>('programs');
  return data;
}

export async function getOpenWindowsFn() {
  const { data } = await api.get<IOpenWindow[]>('programs/windows');
  return data;
}

export async function removeProgramFn(type: string, contentId: string) {
  await api.delete(programPath(type, contentId));
}

export async function launchProgramFn(type: string, contentId: string) {
  /** `meikipopError` says why meikipop did not start. The game started anyway. */
  const { data } = await api.post<IProgram & { meikipopError: string | null }>(`${programPath(type, contentId)}/launch`);
  return data;
}

/** What is on the disk for a linked program. */
export interface IProgramOnDisk {
  _id: string;
  /** `away` is a drive that is not connected, and `unknown` is a link. */
  state: 'installed' | 'missing' | 'away' | 'unknown';
  folder: string | null;
  /** Null before the count, and for a folder that is not there. */
  bytes: number | null;
  isFinished: boolean;
}

export interface IDisk {
  programs: IProgramOnDisk[];
  totalBytes: number;
  isCounting: boolean;
}

export async function getDiskFn() {
  const { data } = await api.get<IDisk>('programs/disk');
  return data;
}

export async function openProgramFolderFn(type: string, contentId: string) {
  await api.post(`${programPath(type, contentId)}/open-folder`);
}

export async function pickProgramFn() {
  const { data } = await api.post<{ path: string | null }>('programs/pick');
  return data.path;
}

export async function pickFolderFn() {
  const { data } = await api.post<{ path: string | null }>('programs/pick-folder');
  return data.path;
}

/** Gives no path when the owner closes the dialog. */
export async function pickFilesFn() {
  const { data } = await api.post<{ paths: string[] }>('programs/pick-files');
  return data.paths;
}

/** A folder with a game, in the folder of the games. */
export interface IGameFolder {
  folder: string;
  name: string;
  /** Search text from the name of the folder. */
  query: string;
  /** The paths of its programs. The first one is probably the game. */
  programs: string[];
  /** The ID of a program that is already in this folder. */
  linked: string | null;
}

export async function getGameFoldersFn() {
  const { data } = await api.get<{ folder: string | null; exists: boolean; games: IGameFolder[] }>('programs/games');
  return data;
}

export async function setGamesFolderFn(folder: string) {
  await api.put('programs/games', { folder });
}

export async function getPlaySessionsFn() {
  const { data } = await api.get<IPlaySession[]>('play-sessions');
  return data;
}

export async function getCurrentPlaySessionFn() {
  const { data } = await api.get<ICurrentPlaySession | null>('play-sessions/current');
  return data;
}

export async function discardPlaySessionFn(id: string) {
  await api.delete(`play-sessions/${encodeURIComponent(id)}`);
}

/** The part of a play session that a log covers. */
export interface LoggedPart {
  sessionId: string;
  seconds?: number;
  characters?: number;
  lookups?: number;
  until?: string;
}

/** Takes the time of a log off its session. The time that came after this part stays. */
export async function takeLoggedPartFn({ sessionId, seconds, characters, lookups, until }: LoggedPart) {
  await api.delete(`play-sessions/${encodeURIComponent(sessionId)}`, { params: { seconds, characters, lookups, until } });
}

export async function getIgnoredGamesFn() {
  const { data } = await api.get<IDetectedGame[]>('programs/ignored');
  return data;
}

export async function setGameIgnoredFn(id: string, ignored: boolean) {
  await api.put('programs/ignored', { id, ignored });
}

export async function getDetectedGamesFn() {
  const { data } = await api.get<IDetectedGame[]>('programs/detected');
  return data;
}
