import type { ILog } from '../types';

/** A log without a language is Japanese, because the first versions knew only Japanese. */
export const JAPANESE = 'ja';

/** The languages that the settings offer. The server accepts any ISO 639 code. */
export const LANGUAGE_CHOICES = [
  'ja', 'zh', 'yue', 'ko', 'en', 'es', 'pt', 'fr', 'de', 'it', 'ru', 'uk', 'pl', 'nl', 'sv', 'tr',
  'ar', 'fa', 'he', 'hi', 'th', 'vi', 'id', 'ms', 'tl', 'el',
] as const;

export function logLanguage(log: Pick<ILog, 'language'>): string {
  return log.language || JAPANESE;
}

/** The name of a language in the language of the interface, such as "Chinese". */
export function languageName(code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code);
    if (name && name !== code) return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    // An old WebView can lack Intl.DisplayNames.
  }
  return code;
}
