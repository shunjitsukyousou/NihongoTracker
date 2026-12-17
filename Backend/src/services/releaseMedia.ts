import Log from '../models/log.model.js';
import { MediaBase } from '../models/media.model.js';
import MediaList from '../models/mediaList.model.js';
import TextSession from '../models/textSession.model.js';
import User from '../models/user.model.js';
import UserMediaStatus from '../models/userMediaStatus.model.js';
import type { IMediaDocument } from '../types.js';
import { rememberMedia } from './mediaCache.js';

/** IDs that a live source can give again. Custom titles exist only in the database. */
const LIVE_ID = /^(\d+|v\d+|(igdb|tvmaze|jiten)-\d+|gbooks-.+)$/;

function canRestore(media: IMediaDocument): boolean {
  // A YouTube channel is read again with the next log.
  return media.type === 'video' || LIVE_ID.test(media.contentId);
}

/** The optional syncs store titles on purpose, so keep all titles while one is on. */
function storesCatalogue(): boolean {
  return [
    process.env.VNDB_DUMP_SYNC_ENABLED,
    process.env.IGDB_DUMP_SYNC_ENABLED,
    process.env.ANILIST_TASTE_SYNC_ENABLED,
  ].some((value) => /^(1|true|yes|on)$/i.test(value?.trim() ?? ''));
}

async function isSaved(mediaId: string): Promise<boolean> {
  const uses = await Promise.all([
    UserMediaStatus.exists({ mediaId }),
    MediaList.exists({ 'entries.mediaId': mediaId }),
    User.exists({ 'favorites.mediaId': mediaId }),
  ]);
  return uses.some(Boolean);
}

/**
 * Removes titles without logs from the database, because it keeps only logged media.
 * Without IDs, this function checks all titles.
 * A title stays while a texthooker session refers to it, or when no live source has it.
 * Titles in a list, status, or favorite move to the cache file.
 */
export async function releaseUnloggedMedia(
  mediaIds?: (string | null | undefined)[]
): Promise<void> {
  try {
    if (storesCatalogue()) return;
    const ids = mediaIds && [
      ...new Set(mediaIds.filter((id): id is string => Boolean(id))),
    ];
    if (ids?.length === 0) return;
    const media = await MediaBase.find(
      ids ? { contentId: { $in: ids } } : {}
    ).lean<IMediaDocument[]>();
    if (media.length === 0) return;

    const [logged, inSession] = await Promise.all([
      Log.distinct('mediaId', {
        mediaId: { $in: media.map((item) => item.contentId) },
      }) as Promise<string[]>,
      TextSession.distinct('mediaId', {
        mediaId: { $in: media.map((item) => item._id) },
      }),
    ]);
    const loggedIds = new Set(logged);
    const sessionIds = new Set(inSession.map(String));
    const unused = media.filter(
      (item) =>
        canRestore(item) &&
        !loggedIds.has(item.contentId) &&
        !sessionIds.has(String(item._id))
    );
    for (const item of unused) {
      if (!(await isSaved(item.contentId))) continue;
      const document: Record<string, unknown> = { ...item };
      delete document._id;
      delete document.__v;
      rememberMedia(document as unknown as IMediaDocument);
    }
    if (unused.length > 0) {
      await MediaBase.deleteMany({ _id: { $in: unused.map((item) => item._id) } });
    }
  } catch (error) {
    // The logs are already deleted. The next deletion of a log can clean up.
    console.error('Could not remove unlogged media:', error);
  }
}
