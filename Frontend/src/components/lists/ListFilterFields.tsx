import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getListGenresFn } from '../../api/listsApi';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import type { MediaListMediaType } from '../../types';
import { languageName } from '../../utils/immersionLanguages';
import { STATUS_FILTERS } from '../../utils/immersionList';
import { FILTER_STATUS_LABELS, type ListFilterDraft } from '../../utils/listFilter';
import { typeOptions } from '../../utils/logTypes';
import Button from '../ui/Button';
import Field from '../ui/Field';

const TYPES = typeOptions<MediaListMediaType>(['vn', 'game', 'anime', 'manga', 'light-novel', 'book', 'movie', 'tv show', 'video']);
const FIRST_GENRES = 16;

interface ChoicesProps<Value extends string> {
  label: string;
  options: { value: Value; label: string }[];
  chosen: Value[];
  onChange: (chosen: Value[]) => void;
}

function Choices<Value extends string>({ label, options, chosen, onChange }: ChoicesProps<Value>) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => {
        const isChosen = chosen.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isChosen}
            className={isChosen ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => onChange(isChosen ? chosen.filter((value) => value !== option.value) : [...chosen, option.value])}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface ListFilterFieldsProps {
  draft: ListFilterDraft;
  error?: string;
  onChange: (draft: ListFilterDraft) => void;
}

/** The filter of a list that fills itself. A part without a choice allows all. */
export default function ListFilterFields({ draft, error, onChange }: ListFilterFieldsProps) {
  const [showsAll, setShowsAll] = useState(false);
  const change = (fields: Partial<ListFilterDraft>) => onChange({ ...draft, ...fields });
  const learned = useImmersionLanguages();
  const genresQuery = useQuery({ queryKey: ['listGenres'], queryFn: getListGenresFn });
  // A saved choice stays in the form when no title has it now.
  const languages = [...new Set([...learned, ...draft.languages])];
  const genres = [...new Set([...draft.genres, ...(genresQuery.data ?? [])])];
  const shownGenres = showsAll ? genres : genres.slice(0, Math.max(FIRST_GENRES, draft.genres.length));

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-base-content/70">The list shows your titles that match. A part without a choice allows all.</p>
      <Field label="Type">
        <Choices label="Type" options={TYPES} chosen={draft.types} onChange={(types) => change({ types })} />
      </Field>
      <Field label="Status">
        <Choices
          label="Status"
          options={STATUS_FILTERS.map((value) => ({ value, label: FILTER_STATUS_LABELS[value] }))}
          chosen={draft.statuses}
          onChange={(statuses) => change({ statuses })}
        />
      </Field>
      <Field label="Length in hours" error={error} hint="From your reading speed, or the length of the episodes.">
        <div className="flex items-center gap-2">
          <input
            className="input w-24 focus:input-primary"
            inputMode="decimal"
            aria-label="At least"
            placeholder="0"
            value={draft.minHours}
            onChange={(event) => change({ minHours: event.target.value })}
          />
          <span>to</span>
          <input
            className="input w-24 focus:input-primary"
            inputMode="decimal"
            aria-label="At most"
            placeholder="Any"
            value={draft.maxHours}
            onChange={(event) => change({ maxHours: event.target.value })}
          />
        </div>
      </Field>
      {genres.length > 0 && (
        <Field label="Genre">
          <Choices
            label="Genre"
            options={shownGenres.map((genre) => ({ value: genre, label: genre }))}
            chosen={draft.genres}
            onChange={(chosen) => change({ genres: chosen })}
          />
          {genres.length > shownGenres.length && (
            <Button size="sm" appearance="ghost" className="self-start" onClick={() => setShowsAll(true)}>
              Show {genres.length - shownGenres.length} more
            </Button>
          )}
        </Field>
      )}
      {languages.length > 1 && (
        <Field label="Language">
          <Choices
            label="Language"
            options={languages.map((value) => ({ value, label: languageName(value) }))}
            chosen={draft.languages}
            onChange={(chosen) => change({ languages: chosen })}
          />
        </Field>
      )}
      <Field label="Name contains">
        {(id) => (
          <input
            id={id}
            className="input w-full focus:input-primary"
            maxLength={100}
            value={draft.search}
            onChange={(event) => change({ search: event.target.value })}
          />
        )}
      </Field>
    </div>
  );
}
