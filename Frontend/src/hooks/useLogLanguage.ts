import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getTitleLanguageFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import type { ILog } from '../types';
import { JAPANESE } from '../utils/immersionLanguages';

/** The languages that the user learns. The first one is the default of new logs. */
export function useImmersionLanguages(): string[] {
  const languages = useUserDataStore((state) => state.user?.settings?.immersionLanguages);
  return languages?.length ? languages : [JAPANESE];
}

/**
 * The language of a log form. The server suggests it for a title, because it also knows the
 * original language: see `for_new_log` in `Server/src/languages.rs`. A log without a title starts
 * in the default language. A choice belongs to one title, so a new title gets its own suggestion.
 * `submitted` is undefined until the form knows the language, and the server then chooses it.
 */
export function useLogLanguage(mediaId: string | undefined, type: ILog['type'] | null, preset?: string) {
  const languages = useImmersionLanguages();
  const [choice, setChoice] = useState<{ mediaId?: string; code: string } | null>(null);
  const { data: titleLanguage } = useQuery({
    queryKey: ['titleLanguage', type, mediaId, languages],
    queryFn: () => getTitleLanguageFn(type!, mediaId!),
    enabled: Boolean(type && mediaId),
    staleTime: 60_000,
  });
  const chosen = choice && choice.mediaId === mediaId ? choice.code : undefined;
  const suggested = mediaId ? titleLanguage : languages[0];
  return {
    value: chosen ?? preset ?? suggested ?? languages[0],
    /** The language that the user picked, for logs of other titles in the same save. */
    chosen,
    submitted: chosen ?? preset ?? suggested,
    setValue: (code: string) => setChoice({ mediaId, code }),
  };
}
