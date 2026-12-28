import { useState } from 'react';
import { X } from 'lucide-react';
import type { PlanItem, PlannedItem } from '../../api/studyApi';
import type { NextTitle } from '../../api/upNextApi';
import { whole } from '../../stem/logForm';
import { useStemResources, useStemTopics } from '../../stem/queries';
import TopicFilter from '../../stem/components/TopicFilter';
import type { ILog } from '../../types';
import { goalMediaTypes } from '../../utils/goalMediaTypes';
import { getLogTypeLabel, typeOptions } from '../../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { weekdayName, weekdays } from '../../utils/timetable';
import GoalLanguageSelect from '../GoalLanguageSelect';
import { ChooseTitle } from '../title/ChooseTitles';
import { BTN } from '../ui/buttons';
import DropdownSelect from '../ui/DropdownSelect';
import Field from '../ui/Field';

const MAX_MINUTES = 24 * 60;

interface PlanItemFormProps {
  item: Partial<PlannedItem>;
  weekStartsOn: 0 | 1;
  onSave: (item: PlanItem) => void;
}

/** A title that the app does not know anymore stays in the plan. */
const unknownTitle = ({ mediaId, type }: Partial<PlannedItem>) =>
  mediaId && type ? ({ type, contentId: mediaId, title: { contentTitleNative: getLogTypeLabel(type) } } as NextTitle) : null;

/** What to study, on which days, and for how long. The dialog around it has the button that saves it. */
export default function PlanItemForm({ item, weekStartsOn, onSave }: PlanItemFormProps) {
  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const [isStem, setIsStem] = useState(Boolean(item.stem));
  const [language, setLanguage] = useState(item.language ?? null);
  const [type, setType] = useState(item.type ?? '');
  const [title, setTitle] = useState(item.media ?? unknownTitle(item));
  const [topic, setTopic] = useState(item.topic ?? null);
  const [resource, setResource] = useState(item.resource ?? '');
  const [days, setDays] = useState(item.days ?? []);
  const [minutes, setMinutes] = useState(item.minutes ? String(item.minutes) : '');
  const [errors, setErrors] = useState<{ days?: string; minutes?: string }>({});
  const [isChoosing, setIsChoosing] = useState(false);
  const isDeleted = Boolean(item.resource) && !resources.some(({ _id }) => _id === item.resource);

  const submit = () => {
    const time = whole(minutes, MAX_MINUTES);
    const found = {
      days: days.length ? undefined : 'Select a day.',
      minutes: time ? undefined : `Enter a whole number from 1 to ${MAX_MINUTES}.`,
    };
    setErrors(found);
    if (!time || found.days) return;
    const plan = { days, minutes: time };
    if (isStem) onSave({ ...plan, stem: true, ...(resource ? { resource } : { topic: topic ?? undefined }) });
    else if (title) onSave({ ...plan, type: title.type, mediaId: title.contentId });
    else onSave({ ...plan, language: language ?? undefined, type: (type || undefined) as ILog['type'] | undefined });
  };

  return (
    <>
      <form
        id="plan-item-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="join" role="group" aria-label="Side">
          {[false, true].map((side) => (
            <button
              key={String(side)}
              type="button"
              className={side === isStem ? BTN.segmentActive : BTN.segment}
              aria-pressed={side === isStem}
              onClick={() => setIsStem(side)}
            >
              {side ? 'STEM' : 'Languages'}
            </button>
          ))}
        </div>
        {isStem ? (
          <>
            <Field label="Resource">
              <DropdownSelect
                aria-label="Resource"
                className="w-full min-w-0"
                value={resource}
                onChange={(event) => setResource(event.target.value)}
              >
                <option value="">None</option>
                {isDeleted && <option value={item.resource!}>{item.name} (deleted)</option>}
                {resources.map((other) => (
                  <option key={other._id} value={other._id}>
                    {other.title}
                  </option>
                ))}
              </DropdownSelect>
            </Field>
            {!resource && (
              <Field label="Topic">
                <TopicFilter topic={topic} tree={tree} onChange={setTopic} />
              </Field>
            )}
          </>
        ) : (
          <>
            {!title && (
              <>
                <GoalLanguageSelect value={language} onChange={setLanguage} />
                <Field label="Type">
                  <DropdownSelect aria-label="Type" className="w-full min-w-0" value={type} onChange={(event) => setType(event.target.value)}>
                    <option value="">All types</option>
                    {typeOptions(goalMediaTypes).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </DropdownSelect>
                </Field>
              </>
            )}
            <Field label="Title">
              <div className="join w-full">
                <button type="button" className="join-item btn btn-outline min-w-0 flex-1" onClick={() => setIsChoosing(true)}>
                  <span className="truncate" lang={titleLang(title)}>
                    {title ? getMediaDisplayTitle(title) : 'All titles'}
                  </span>
                </button>
                {title && (
                  <button type="button" className="join-item btn btn-outline btn-square" aria-label="Clear the title" onClick={() => setTitle(null)}>
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </Field>
          </>
        )}
        <Field label="Days" required error={errors.days}>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Days">
            {weekdays(weekStartsOn).map((day) => {
              const isOn = days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  className={isOn ? 'btn btn-primary btn-sm min-w-0 px-0' : 'btn btn-outline btn-sm min-w-0 px-0'}
                  aria-label={weekdayName(day, 'long')}
                  aria-pressed={isOn}
                  onClick={() => {
                    setDays(isOn ? days.filter((other) => other !== day) : [...days, day]);
                    setErrors({ ...errors, days: undefined });
                  }}
                >
                  {weekdayName(day)}
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Minutes on each of these days" required error={errors.minutes}>
          {(id) => (
            <input
              id={id}
              inputMode="numeric"
              className="input w-full focus:input-primary"
              value={minutes}
              onChange={(event) => {
                setMinutes(event.target.value);
                setErrors({ ...errors, minutes: undefined });
              }}
            />
          )}
        </Field>
      </form>
      {isChoosing && (
        <ChooseTitle
          onClose={() => setIsChoosing(false)}
          onPick={(picked) => {
            setTitle(picked);
            setIsChoosing(false);
          }}
        />
      )}
    </>
  );
}
