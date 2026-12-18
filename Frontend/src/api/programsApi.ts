import axios from 'axios';
import api from './axiosConfig';
import type { IMediaDocument } from '../types';

type ProgramMedia = Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult'>;

export interface IProgram {
  _id: string;
  mediaId: string;
  type: IMediaDocument['type'];
  path: string;
  arguments: string;
  processName: string;
  track: boolean;
  media: ProgramMedia;
  createdAt: string;
  launchedAt: string | null;
}

export interface IProgramInput {
  path: string;
  arguments: string;
  processName: string;
  track: boolean;
}

export interface IPlaySession {
  _id: string;
  program: string;
  mediaId: string;
  type: IMediaDocument['type'];
  media: ProgramMedia;
  startedAt: string;
  lastSeenAt: string;
  seconds: number;
  open: boolean;
}

export interface IProgramStatus {
  tracking: boolean;
  canPick: boolean;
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

export async function saveProgramFn(media: IMediaDocument, input: IProgramInput) {
  const snapshot: ProgramMedia = {
    contentId: media.contentId,
    type: media.type,
    title: media.title,
    contentImage: media.contentImage,
    isAdult: media.isAdult,
  };
  const { data } = await api.put<IProgram>(programPath(media.type, media.contentId), { ...input, media: snapshot });
  return data;
}

export async function removeProgramFn(type: string, contentId: string) {
  await api.delete(programPath(type, contentId));
}

export async function launchProgramFn(type: string, contentId: string) {
  const { data } = await api.post<IProgram>(`${programPath(type, contentId)}/launch`);
  return data;
}

export async function pickProgramFn() {
  const { data } = await api.post<{ path: string | null }>('programs/pick');
  return data.path;
}

export async function getPlaySessionsFn() {
  const { data } = await api.get<IPlaySession[]>('play-sessions');
  return data;
}

export async function discardPlaySessionFn(id: string) {
  await api.delete(`play-sessions/${encodeURIComponent(id)}`);
}
