import DropdownSelect from './ui/DropdownSelect';
import Field from './ui/Field';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { languageName } from '../utils/immersionLanguages';

interface GoalLanguageSelectProps {
  /** Null counts all languages. */
  value: string | null | undefined;
  onChange: (language: string | null) => void;
  compact?: boolean;
}

/** The language that a goal counts. It is hidden while the user learns one language. */
export default function GoalLanguageSelect({ value, onChange, compact }: GoalLanguageSelectProps) {
  const languages = useImmersionLanguages();
  if (languages.length < 2 && !value) return null;
  const choices = value && !languages.includes(value) ? [...languages, value] : languages;
  const select = (
    <DropdownSelect
      aria-label="Language"
      className={compact ? 'select select-sm w-full' : 'select w-full'}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">All languages</option>
      {choices.map((code) => (
        <option key={code} value={code}>
          {languageName(code)}
        </option>
      ))}
    </DropdownSelect>
  );
  return compact ? select : <Field label="Language">{select}</Field>;
}
