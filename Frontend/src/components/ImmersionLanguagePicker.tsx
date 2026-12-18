import { useTranslation } from 'react-i18next';
import Field from './ui/Field';
import DropdownSelect from './ui/DropdownSelect';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { languageName } from '../utils/immersionLanguages';

interface ImmersionLanguagePickerProps {
  value: string;
  onChange: (code: string) => void;
  className?: string;
}

/** The language of a log. It is hidden while the user learns one language and the log has it. */
export default function ImmersionLanguagePicker({ value, onChange, className }: ImmersionLanguagePickerProps) {
  const { t, i18n } = useTranslation('common');
  const languages = useImmersionLanguages();
  if (languages.length === 1 && value === languages[0]) return null;
  const choices = languages.includes(value) ? languages : [...languages, value];
  return (
    <Field label={t('immersionLanguage.label')} className={className}>
      <DropdownSelect className="select w-full" value={value} onChange={(event) => onChange(event.target.value)}>
        {choices.map((code) => (
          <option key={code} value={code}>
            {languageName(code, i18n.language)}
          </option>
        ))}
      </DropdownSelect>
    </Field>
  );
}
