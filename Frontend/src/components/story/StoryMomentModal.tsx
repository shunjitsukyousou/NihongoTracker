import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { addStoryMomentFn, updateStoryMomentFn } from '../../api/storyApi';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useToday } from '../../hooks/useToday';
import { useStatsLanguage } from '../../store/statsLanguage';
import type { OwnMoment } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { parseDateValue } from '../../utils/dateInput';
import { languageName } from '../../utils/immersionLanguages';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { ChooseTitle } from '../title/ChooseTitles';
import Button from '../ui/Button';
import DatePickerInput from '../ui/DatePickerInput';
import DropdownSelect from '../ui/DropdownSelect';
import Field from '../ui/Field';
import Modal from '../ui/Modal';

interface StoryMomentModalProps {
  /** The moment to edit. Without it, the modal adds one. */
  moment?: OwnMoment;
  onClose: () => void;
}

/** Adds or edits a moment of the owner. It is mounted only while it is open. */
export default function StoryMomentModal({ moment, onClose }: StoryMomentModalProps) {
  const queryClient = useQueryClient();
  const { today } = useToday();
  const languages = useImmersionLanguages();
  const shownLanguage = useStatsLanguage();
  const [text, setText] = useState(moment?.text ?? '');
  const [day, setDay] = useState(moment?.day ?? today);
  const [language, setLanguage] = useState(moment ? moment.language : (shownLanguage ?? null));
  const [title, setTitle] = useState(
    moment?.media ? { type: moment.media.type, contentId: moment.media.mediaId, title: moment.media.title } : null
  );
  const [isChoosing, setIsChoosing] = useState(false);
  const [isEdited, setIsEdited] = useState(false);
  const [errors, setErrors] = useState<{ text?: string; day?: string; save?: string }>({});

  const save = useMutation({
    mutationFn: () => {
      const values = { text, day, language, type: title?.type ?? null, mediaId: title?.contentId ?? null };
      return moment ? updateStoryMomentFn(moment.id, values) : addStoryMomentFn(values);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user'] });
      onClose();
    },
    onError: (error) => setErrors({ save: getApiErrorMessage(error) }),
  });
  const submit = () => {
    const found = {
      text: text.trim() ? undefined : 'Write what happened',
      day: parseDateValue(day) && day <= today ? undefined : 'Choose a day up to today',
    };
    setErrors(found);
    if (!found.text && !found.day) save.mutate();
  };
  const choices = language && !languages.includes(language) ? [...languages, language] : languages;

  return (
    <>
      <Modal
        open
        onClose={onClose}
        dismissable={!isEdited}
        title={moment ? 'Edit moment' : 'Add a moment'}
        actions={
          <>
            <Button appearance="ghost" disabled={save.isPending} onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>Save</Button>
          </>
        }
      >
        <div className="space-y-2">
          <Field label="What happened" required error={errors.text}>
            {(id) => (
              <textarea
                id={id}
                rows={3}
                maxLength={500}
                className="textarea w-full focus:textarea-primary"
                placeholder="Passed the N1"
                lang={textLang(text, language)}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setIsEdited(true);
                }}
              />
            )}
          </Field>
          <Field label="Day" required error={errors.day}>
            {(id) => (
              <DatePickerInput
                id={id}
                value={day}
                max={today}
                onChange={(value) => {
                  setDay(value);
                  setIsEdited(true);
                }}
              />
            )}
          </Field>
          {choices.length > 1 && (
            <Field label="Language">
              <DropdownSelect
                className="select w-full"
                aria-label="Language"
                value={language ?? ''}
                onChange={(event) => {
                  setLanguage(event.target.value || null);
                  setIsEdited(true);
                }}
              >
                <option value="">All languages</option>
                {choices.map((code) => (
                  <option key={code} value={code}>{languageName(code)}</option>
                ))}
              </DropdownSelect>
            </Field>
          )}
          <Field label="Title" aside="optional">
            <div className="flex items-center gap-2">
              {title && (
                <span className="min-w-0 flex-1 truncate" lang={titleLang(title)}>{getMediaDisplayTitle(title, title.contentId)}</span>
              )}
              <Button size="sm" appearance="outline" onClick={() => setIsChoosing(true)}>
                {title ? 'Change' : 'Choose a title'}
              </Button>
              {title && (
                <Button
                  size="sm"
                  appearance="ghost"
                  shape="square"
                  aria-label="Remove the title"
                  onClick={() => {
                    setTitle(null);
                    setIsEdited(true);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </Field>
          {errors.save && <p role="alert" className="text-sm text-error">{errors.save}</p>}
        </div>
      </Modal>
      {isChoosing && (
        <ChooseTitle
          onClose={() => setIsChoosing(false)}
          onPick={(picked) => {
            setTitle(picked);
            setIsEdited(true);
            setIsChoosing(false);
          }}
        />
      )}
    </>
  );
}
