import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { ArrowUp, Languages, X } from 'lucide-react';
import { setImmersionLanguagesFn } from '../../api/trackerApi';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { LANGUAGE_CHOICES, languageName } from '../../utils/immersionLanguages';
import LanguageDot from '../LanguageDot';
import DropdownSelect from '../ui/DropdownSelect';
import Spinner from '../ui/Spinner';
import LanguageColorPicker from './LanguageColorPicker';

const MAX_LANGUAGES = 12;

/** The languages that the user learns. The first one is the default of new logs. */
export default function ImmersionLanguagesSettings() {
  const setUser = useUserDataStore((state) => state.setUser);
  const languages = useImmersionLanguages();
  const choices = LANGUAGE_CHOICES.filter((code) => !languages.includes(code));
  const [added, setAdded] = useState('');
  /** The language with its colors open. */
  const [colorsOf, setColorsOf] = useState<string | null>(null);
  const name = (code: string) => languageName(code);

  const { mutate: save, isPending } = useMutation({
    mutationFn: setImmersionLanguagesFn,
    onSuccess: (user) => {
      setUser(user);
      setAdded('');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  return (
    <div className="card surface">
      <div className="card-body">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-accent/10 rounded-lg">
            <Languages className="h-6 w-6 text-accent" />
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              Languages
              {isPending && <Spinner size="sm" />}
            </h2>
            <p className="text-sm text-base-content/70">New logs get the default language, or the language of your last log of the same title.</p>
          </div>
        </div>

        <ul className="space-y-2">
          {languages.map((code, index) => (
            <li key={code} className="surface-muted flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="font-medium min-w-0 flex-1 truncate">{name(code)}</span>
              {languages.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={`Color of ${name(code)}`}
                  aria-expanded={colorsOf === code}
                  onClick={() => setColorsOf(colorsOf === code ? null : code)}
                >
                  <LanguageDot code={code} />
                  Color
                </button>
              )}
              {index === 0 ? (
                <span className="badge badge-primary badge-sm">Default</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={isPending}
                  onClick={() => save([code, ...languages.filter((other) => other !== code)])}
                >
                  <ArrowUp className="h-4 w-4" />
                  Make default
                </button>
              )}
              {languages.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-square"
                  aria-label={`Remove ${name(code)}`}
                  disabled={isPending}
                  onClick={() => save(languages.filter((other) => other !== code))}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {colorsOf === code && languages.length > 1 && <LanguageColorPicker code={code} />}
            </li>
          ))}
        </ul>

        {languages.length < MAX_LANGUAGES && (
          <div className="mt-3 flex gap-2">
            <DropdownSelect
              className="select flex-1"
              value={added}
              aria-label="Add"
              onChange={(event) => setAdded(event.target.value)}
            >
              <option value="" disabled>
                Choose a language
              </option>
              {choices.map((code) => (
                <option key={code} value={code}>
                  {name(code)}
                </option>
              ))}
            </DropdownSelect>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isPending}
              onClick={() => {
                if (!added) return void toast.error('Choose a language to add');
                save([...languages, added]);
              }}
            >
              Add
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
