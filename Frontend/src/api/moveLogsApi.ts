import type { ILog, IMediaDocument, SearchResultType } from '../types';
import { titleData, type Leftover } from '../utils/moveLogs';
import api from './axiosConfig';

/** The logs to move: the ones with these IDs, or all of one title. */
export type LogSource = { ids: string[] } | { from: { type: IMediaDocument['type']; mediaId: string } };

export interface MovePreview {
  /** The logs that move. A log that already has the new title is not one of them. */
  logs: number;
  /** The logs without an amount for the new type. With one of them, no log moves. */
  misfits: number;
  /** The amounts of the new type. A log needs one of them. */
  amounts: ('time' | 'episodes' | 'chars' | 'pages')[];
  from: {
    type: ILog['type'];
    mediaId: string | null;
    /** The name of logs without a title. */
    name: string;
    media: IMediaDocument | null;
    logs: number;
    stays: Leftover[];
  }[];
}

export async function previewMoveFn(source: LogSource, title: SearchResultType) {
  const body = { ...source, type: title.type, mediaId: title.contentId };
  return (await api.post<MovePreview>('logs/move/preview', body)).data;
}

export async function moveLogsFn(source: LogSource, title: SearchResultType) {
  const body = { ...source, type: title.type, mediaId: title.contentId, mediaData: titleData(title) };
  return (await api.post<{ movedCount: number }>('logs/move', body)).data;
}
