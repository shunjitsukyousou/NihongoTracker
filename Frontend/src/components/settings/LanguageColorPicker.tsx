import { useMutation } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { toast } from 'react-toastify';
import { setLanguageColorFn } from '../../api/trackerApi';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { languageName } from '../../utils/immersionLanguages';
import { LANGUAGE_COLORS, languageColors, type LanguageColor } from '../../utils/languageColors';

/** The colors that a language can have in the charts and labels. */
export default function LanguageColorPicker({ code }: { code: string }) {
  const languages = useImmersionLanguages();
  const chosen = useUserDataStore((state) => state.user?.settings?.languageColors);
  const current = languageColors(languages, chosen)[code];
  const { mutate, isPending } = useMutation({
    mutationFn: (color: LanguageColor) => setLanguageColorFn(code, color),
    onSuccess: (saved) => {
      const { user, setUser } = useUserDataStore.getState();
      if (user?.settings) setUser({ ...user, settings: { ...user.settings, languageColors: saved } });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <div className="flex w-full flex-wrap gap-2 pb-1" role="group" aria-label={`Colors for ${languageName(code)}`}>
      {(Object.keys(LANGUAGE_COLORS) as LanguageColor[]).map((name) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          aria-pressed={current === name}
          disabled={isPending}
          onClick={() => mutate(name)}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          style={{ backgroundColor: LANGUAGE_COLORS[name] }}
        >
          {current === name && <Check className="h-4 w-4" aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}
