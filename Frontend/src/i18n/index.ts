import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

/**
 * Await this before `createRoot`, so no component renders without its text.
 * The catalog stays in its own chunk.
 */
export async function initI18n() {
  const { default: en } = await import('./locales/en');

  await i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    defaultNS: 'common',
    ns: Object.keys(en),
    resources: { en },
    returnEmptyString: false,
    interpolation: {
      // React already escapes interpolated values
      escapeValue: false,
    },
    react: {
      // Everything is bundled, so there is nothing to suspend on
      useSuspense: false,
    },
  });

  return i18n;
}

export default i18n;
