interface Titled {
  title?: {
    contentTitleNative?: string | null;
    contentTitleRomaji?: string | null;
    contentTitleEnglish?: string | null;
  } | null;
}

/** The title that every screen shows first: the original one, then romaji, then English. */
export function getMediaDisplayTitle(
  media?: Titled | null,
  fallback = 'Unknown media'
): string {
  return (
    media?.title?.contentTitleNative ||
    media?.title?.contentTitleRomaji ||
    media?.title?.contentTitleEnglish ||
    fallback
  );
}
