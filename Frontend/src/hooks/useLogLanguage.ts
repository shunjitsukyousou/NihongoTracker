import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getUserLogsFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import { JAPANESE, logLanguage } from '../utils/immersionLanguages';

/** The languages that the user learns. The first one is the default of new logs. */
export function useImmersionLanguages(): string[] {
  const languages = useUserDataStore((state) => state.user?.settings?.immersionLanguages);
  return languages?.length ? languages : [JAPANESE];
}

/**
 * The language of a log form. It suggests the language of the newest log of the title, or else
 * the default language. A choice belongs to one title, so a new title gets its own suggestion.
 * `submitted` is undefined until the form knows the language, and the server then chooses it
 * with the same rule.
 */
export function useLogLanguage(mediaId: string | undefined, preset?: string) {
  const languages = useImmersionLanguages();
  const username = useUserDataStore((state) => state.user?.username);
  const [choice, setChoice] = useState<{ mediaId?: string; code: string } | null>(null);
  const { data: titleLanguage, isFetched } = useQuery({
    queryKey: ['titleLanguage', username, mediaId],
    queryFn: async () => {
      const logs = await getUserLogsFn(username!, { mediaId, limit: 1, sortBy: 'date' });
      return logs[0] ? logLanguage(logs[0]) : null;
    },
    enabled: Boolean(username && mediaId),
    staleTime: 60_000,
  });
  const chosen = choice && choice.mediaId === mediaId ? choice.code : undefined;
  const isKnown = !mediaId || isFetched;
  const suggested = titleLanguage ?? languages[0];
  return {
    value: chosen ?? preset ?? suggested,
    /** The language that the user picked, for logs of other titles in the same save. */
    chosen,
    submitted: chosen ?? preset ?? (isKnown ? suggested : undefined),
    setValue: (code: string) => setChoice({ mediaId, code }),
  };
}
