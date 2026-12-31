interface CoverMarks {
  type?: string | null;
  isAdult?: boolean | null;
  isAdultImage?: boolean | null;
}

/**
 * True when the cover of a title is for adults. A VN has a mark for its cover, because a VN for adults
 * can have a safe cover. For the other types, the mark of the work counts.
 * Give `type` when the title does not have it.
 */
export function hasAdultCover(media: CoverMarks | null | undefined, type = media?.type): boolean {
  return Boolean(type === 'vn' ? media?.isAdultImage : media?.isAdult);
}
