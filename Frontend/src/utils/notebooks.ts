import type { Notebook } from '../constants/noteCategories';
import { isMentionableMediaType } from './markdown';

/** The notebook of the title of a log. A log without a title has none. */
export const notebookOfLog = (type: string | null | undefined, mediaId: string | null | undefined): Notebook | undefined =>
  mediaId && isMentionableMediaType(type ?? undefined) ? { type: type!, mediaId } : undefined;
