interface Titled {
  title?: {
    contentTitleNative?: string | null;
    contentTitleRomaji?: string | null;
    contentTitleEnglish?: string | null;
  } | null;
  originalLanguage?: string | null;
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

/**
 * The `lang` attribute of a text, which selects its font in `index.css`. Only Chinese characters
 * need it, because their shape depends on the language. Kana is always Japanese.
 */
export function textLang(text?: string | null, language?: string | null): string | undefined {
  if (!text) return undefined;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return 'ja';
  if (!language || !/\p{Script=Han}/u.test(text)) return undefined;
  // Cantonese uses the Chinese font too.
  return language === 'yue' ? 'zh' : language;
}

/** The `lang` attribute of the display title. `fallback` is the language of a log of the title. */
export function titleLang(media?: Titled | null, fallback?: string): string | undefined {
  return textLang(getMediaDisplayTitle(media, ''), media?.originalLanguage || fallback);
}
