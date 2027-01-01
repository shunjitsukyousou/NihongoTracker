import { useState } from 'react';
import { toast } from 'react-toastify';
import { addStemResourceFn, addStemSectionsFn, updateStemResourceFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { languageName } from '../../utils/immersionLanguages';
import { numberText } from '../../utils/numberText';
import { KIND_LABELS, LEVEL_LABELS, LEVELS, STATUS_LABELS, UNIT_LABELS } from '../labels';
import { useStemChange, useStemResources } from '../queries';
import {
  LENGTH_UNITS,
  RESOURCE_KINDS,
  RESOURCE_STATUSES,
  type LengthUnit,
  type Rating,
  type ResourceKind,
  type ResourceStatus,
  type StemResource,
} from '../types';
import BookSearch from './BookSearch';
import OutlineField from './OutlineField';
import TopicPicker from './TopicPicker';

interface Values {
  title: string;
  kind: ResourceKind;
  level: Rating | null;
  /** The code of a language, or an empty text. */
  language: string;
  topics: string[];
  authors: string;
  total: string;
  unit: LengthUnit;
  status: ResourceStatus;
  link: string;
  image: string;
  outline: string;
}

function startValues(resource?: StemResource): Values {
  return {
    title: resource?.title ?? '',
    kind: resource?.kind ?? 'textbook',
    level: resource?.level ?? null,
    language: resource?.language ?? '',
    topics: resource?.topics ?? [],
    authors: resource?.authors.join(', ') ?? '',
    total: resource?.length ? String(resource.length.total) : '',
    unit: resource?.length?.unit ?? 'pages',
    status: resource?.status ?? 'active',
    link: resource?.link ?? '',
    image: resource?.image ?? '',
    outline: '',
  };
}

type Errors = Partial<Record<keyof Values, string>>;

function check(values: Values): Errors {
  const errors: Errors = {};
  const isLink = (text: string) => !text.trim() || /^https?:\/\//.test(text.trim());
  const linkError = 'A link must start with https:// or http://.';
  if (!values.title.trim()) errors.title = 'Enter a title for the resource.';
  if (!values.level) errors.level = 'Select a level.';
  if (values.total.trim() && !/^[1-9]\d{0,5}$/.test(values.total.trim())) errors.total = 'Enter a whole number above 0.';
  if (!isLink(values.link)) errors.link = linkError;
  if (!isLink(values.image)) errors.image = linkError;
  return errors;
}

interface ResourceFormModalProps {
  /** The resource to edit. Without it, the form adds a new one. */
  resource?: StemResource;
  onClose: () => void;
  /** `outline` is a table of contents that the server did not save. */
  onSaved: (id: string, outline?: string) => void;
}

export default function ResourceFormModal({ resource: saved, onClose, onSaved }: ResourceFormModalProps) {
  // The form sends only the fields that differ from this copy.
  const [resource] = useState(saved);
  const [start] = useState(() => startValues(resource));
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Errors>({});
  const { data: resources = [] } = useStemResources();
  const learned = useImmersionLanguages();
  const languages = !start.language || learned.includes(start.language) ? learned : [...learned, start.language];
  const set = (change: Partial<Values>) => {
    setValues((current) => ({ ...current, ...change }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(change)) delete next[key as keyof Values];
      return next;
    });
  };

  const save = useStemChange(
    async () => {
      const { title, kind, topics, status, unit, outline } = values;
      const fields = {
        title,
        kind,
        topics,
        status,
        level: values.level!,
        language: values.language || null,
        authors: values.authors.split(/[,、，;]/).map((name) => name.trim()).filter(Boolean),
        length: values.total.trim() ? { unit, total: Number(values.total) } : null,
        link: values.link.trim() || null,
        image: values.image.trim() || null,
      };
      if (resource) {
        await updateStemResourceFn(resource, fields);
        return { id: resource._id };
      }
      const { _id: id } = await addStemResourceFn(fields);
      if (!outline.trim()) return { id };
      try {
        await addStemSectionsFn(id, outline);
        return { id };
      } catch (error) {
        // The resource exists now, so its page shows the text again.
        toast.error(getApiErrorMessage(error));
        return { id, outline };
      }
    },
    { showsError: true, onSuccess: ({ id, outline }) => onSaved(id, outline) },
  );

  const close = async () => {
    const changed = JSON.stringify(values) !== JSON.stringify(start);
    if (save.isPending) return;
    if (changed && !(await confirmDialog('Your changes are not saved.', { title: 'Close the form?', confirmLabel: 'Discard', destructive: true })))
      return;
    onClose();
  };

  return (
    <Modal
      open
      onClose={() => void close()}
      size="lg"
      title={resource ? 'Edit resource' : 'New resource'}
      actions={
        <>
          <Button appearance="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          <Button type="submit" form="stem-resource-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="stem-resource-form"
        noValidate
        className="space-y-1"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const found = check(values);
          setErrors(found);
          if (!Object.keys(found).length) {
            save.mutate(undefined);
            return;
          }
          requestAnimationFrame(() => {
            const field = form.querySelector('[role="alert"]')?.closest('fieldset');
            field?.scrollIntoView({ block: 'center' });
            field?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
          });
        }}
      >
        {!resource && (
          <BookSearch
            onSelect={(book) =>
              set({
                title: book.title.contentTitleNative,
                authors: book.authors?.join(', ') ?? '',
                image: book.coverImage ?? book.contentImage ?? '',
                kind: 'textbook',
                ...(book.pageCount ? { total: String(book.pageCount), unit: 'pages' as const } : {}),
              })
            }
          />
        )}
        <Field label="Title" required error={errors.title}>
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              maxLength={300}
              value={values.title}
              onChange={(event) => set({ title: event.target.value })}
            />
          )}
        </Field>
        <Field label="Authors" aside="Separate with commas">
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={values.authors}
              onChange={(event) => set({ authors: event.target.value })}
            />
          )}
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Kind">
            {(id) => (
              <DropdownSelect
                id={id}
                className="w-full min-w-0"
                value={values.kind}
                onChange={(event) => set({ kind: event.target.value as ResourceKind })}
              >
                {RESOURCE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_LABELS[kind]}
                  </option>
                ))}
              </DropdownSelect>
            )}
          </Field>
          <Field label="Status">
            {(id) => (
              <DropdownSelect
                id={id}
                className="w-full min-w-0"
                value={values.status}
                onChange={(event) => set({ status: event.target.value as ResourceStatus })}
              >
                {RESOURCE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </DropdownSelect>
            )}
          </Field>
        </div>
        <Field label="Level" required error={errors.level}>
          <LevelChoice
            value={values.level}
            onChange={(level) => set({ level })}
            resource={resource}
            others={resources.filter((other) => other._id !== resource?._id)}
          />
        </Field>
        <Field
          label="Study in a language"
          hint={values.language ? `Its time also counts for the streak, the goals, and the XP of ${languageName(values.language)}.` : undefined}
        >
          {(id) => (
            <DropdownSelect
              id={id}
              className="w-full min-w-0"
              value={values.language}
              onChange={(event) => set({ language: event.target.value })}
            >
              <option value="">None</option>
              {languages.map((code) => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ))}
            </DropdownSelect>
          )}
        </Field>
        <Field label="Topics" hint="All logs of the resource count for them.">
          <TopicPicker topics={values.topics} onChange={(topics) => set({ topics })} />
        </Field>
        <Field label="Length" aside="Optional" error={errors.total}>
          {(id) => (
            <div className="flex gap-2">
              <input
                id={id}
                inputMode="numeric"
                className="input w-28 focus:input-primary"
                value={values.total}
                onChange={(event) => set({ total: event.target.value })}
              />
              <DropdownSelect
                aria-label="Unit of the length"
                value={values.unit}
                onChange={(event) => set({ unit: event.target.value as LengthUnit })}
              >
                {LENGTH_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {UNIT_LABELS[unit]}
                  </option>
                ))}
              </DropdownSelect>
            </div>
          )}
        </Field>
        <Field label="Link" aside="Optional" error={errors.link}>
          {(id) => (
            <input
              id={id}
              type="url"
              className="input w-full focus:input-primary"
              placeholder="https://"
              value={values.link}
              onChange={(event) => set({ link: event.target.value })}
            />
          )}
        </Field>
        <Field label="Address of the cover" aside="Optional" error={errors.image}>
          {(id) => (
            <input
              id={id}
              type="url"
              className="input w-full focus:input-primary"
              placeholder="https://"
              value={values.image}
              onChange={(event) => set({ image: event.target.value })}
            />
          )}
        </Field>
        {!resource && (
          <OutlineField
            label="Table of contents"
            optional
            value={values.outline}
            onChange={(outline) => set({ outline })}
          />
        )}
        {save.error && (
          <p role="alert" className="text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** The five levels, each beside the resources that have it, so the user can compare. */
function LevelChoice({
  value,
  onChange,
  others,
  resource,
}: {
  value: Rating | null;
  onChange: (level: Rating) => void;
  others: StemResource[];
  /** The saved resource. Another level changes the XP of its past exercises too. */
  resource?: StemResource;
}) {
  const change = resource && value ? Math.round(resource.xpAtLevels[value - 1] - resource.xpAtLevels[resource.level - 1]) : 0;
  return (
    <div role="radiogroup" aria-label="Level" className="min-w-0 space-y-1">
      {LEVELS.map((level) => {
        const titles = others.filter((other) => other.level === level).map((other) => other.title);
        return (
          <label
            key={level}
            className={
              value === level
                ? 'flex min-h-10 min-w-0 cursor-pointer items-center gap-3 rounded-field border border-primary bg-primary/10 px-3'
                : 'flex min-h-10 min-w-0 cursor-pointer items-center gap-3 rounded-field border border-base-300 px-3 hover:bg-base-200'
            }
          >
            <input
              type="radio"
              name="stem-level"
              className="radio radio-sm radio-primary"
              checked={value === level}
              onChange={() => onChange(level)}
            />
            <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">{LEVEL_LABELS[level]}</span>
            <span className="min-w-0 truncate text-xs text-base-content/70">{titles.join(', ')}</span>
          </label>
        );
      })}
      {resource && value && change !== 0 && (
        <p role="status" className="pt-1 text-sm">
          {LEVEL_LABELS[resource.level]} to {LEVEL_LABELS[value]}: {numberText(Math.abs(change))} XP {change > 0 ? 'more' : 'less'}
        </p>
      )}
    </div>
  );
}
