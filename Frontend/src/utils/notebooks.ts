import { isMentionableMediaType } from './markdown';

/** A notebook belongs to a title, or to STEM with all its subjects. */
export type Notebook = { type: 'stem' } | { type: string; mediaId: string };

export const STEM_NOTEBOOK: Notebook = { type: 'stem' };

/** The notebook of the title of a log. A log without a title has none. */
export const notebookOfLog = (type: string | null | undefined, mediaId: string | null | undefined): Notebook | undefined =>
  mediaId && isMentionableMediaType(type ?? undefined) ? { type: type!, mediaId } : undefined;

/** The Notes tab of a title. */
export const notesPath = ({ type, mediaId }: { type: string; mediaId: string }) =>
  `/${encodeURIComponent(type)}/${encodeURIComponent(mediaId)}/notes`;
