import type { Types } from 'mongoose';
import { MediaBase } from '../../models/media.model.js';
import User from '../../models/user.model.js';
import type { IMediaDocument } from '../../types.js';
import { NO_TITLE_MATCH, scoreTitles } from './titleMatch.js';

type MediaType = IMediaDocument['type'];

const MEDIA_FIELDS =
  'contentId title contentImage coverImage episodes episodeDuration chapters volumes runtime pageCount isAdult isAdultImage synonyms type';

export interface ScoredMedia {
  media: IMediaDocument;
  score: number;
}

export function scoreMedia(query: string, media: IMediaDocument): number {
  return scoreTitles(query, [
    media.title?.contentTitleNative,
    media.title?.contentTitleRomaji,
    media.title?.contentTitleEnglish,
    ...(media.synonyms ?? []),
  ]);
}

/**
 * Finds stored media by title, best match first.
 * The collection holds only media that the user works with, so each search reads it directly.
 */
export async function searchStoredMedia(
  types: readonly MediaType[],
  query: string
): Promise<ScoredMedia[]> {
  const media = await MediaBase.find({ type: { $in: types } })
    .select(MEDIA_FIELDS)
    .lean<IMediaDocument[]>();
  return media
    .map((item) => ({ media: item, score: scoreMedia(query, item) }))
    .filter((item) => item.score > NO_TITLE_MATCH)
    .sort((a, b) => b.score - a.score);
}

export async function searchStoredUserIds(
  query: string,
  limit: number
): Promise<string[]> {
  const users = await User.find({})
    .select('username displayName')
    .lean<
      { _id: Types.ObjectId; username: string; displayName?: string | null }[]
    >();
  return users
    .map((user) => ({
      id: String(user._id),
      score: scoreTitles(query, [user.username, user.displayName]),
    }))
    .filter((user) => user.score > NO_TITLE_MATCH)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((user) => user.id);
}
