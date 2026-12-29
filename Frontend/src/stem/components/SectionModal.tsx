import { useState } from 'react';
import { addStemSectionFn, updateStemSectionFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { SECTION_STATUS_LABELS } from '../labels';
import { useStemChange, useStemTopics } from '../queries';
import { SECTION_STATUSES, type SectionStatus, type StemResourceDetail, type StemSection } from '../types';
import { MAX_NUMBER } from '../logForm';
import TopicPicker from './TopicPicker';

interface SectionModalProps {
  resource: StemResourceDetail;
  /** The section to edit. Without it, the form adds a new one. */
  section?: StemSection;
  /** The chapter of a new section. */
  chapter?: string;
  onClose: () => void;
}

const isWhole = (text: string) => /^[1-9]\d{0,5}$/.test(text);

export default function SectionModal({ resource, section, chapter, onClose }: SectionModalProps) {
  const [name, setName] = useState(section?.name ?? '');
  const [parent, setParent] = useState(section?.parent ?? chapter ?? '');
  const [topics, setTopics] = useState(section?.topics ?? []);
  const [from, setFrom] = useState(section?.pages ? String(section.pages.from) : '');
  const [to, setTo] = useState(section?.pages ? String(section.pages.to) : '');
  const [count, setCount] = useState(section?.exerciseCount != null ? String(section.exerciseCount) : '');
  const [status, setStatus] = useState<SectionStatus>(section?.status ?? 'not-started');
  const [errors, setErrors] = useState<{ name?: string; pages?: string; count?: string; ranges?: string }>({});
  const { tree } = useStemTopics();
  const [ranges, setRanges] = useState<Record<string, { from: string; to: string }>>(() =>
    Object.fromEntries(
      Object.entries(section?.ranges ?? {}).map(([topic, range]) => [topic, { from: String(range.from), to: String(range.to) }]),
    ),
  );
  const rangeOf = (topic: string) => ranges[topic] ?? { from: '', to: '' };
  // The server sorts them too, so an unchanged range is not sent.
  const usedRanges = topics.length > 1 ? [...topics].sort().filter((topic) => rangeOf(topic).from.trim() || rangeOf(topic).to.trim()) : [];

  const save = useStemChange(
    async () => {
      const [first, last] = [from.trim() || to.trim(), to.trim() || from.trim()];
      const fields = {
        name,
        parent: parent || null,
        topics,
        pages: first ? { from: Number(first), to: Number(last) } : null,
        exerciseCount: count.trim() ? Number(count) : null,
        ranges: Object.fromEntries(usedRanges.map((topic) => [topic, { from: Number(rangeOf(topic).from), to: Number(rangeOf(topic).to) }])),
        status,
      };
      if (section) await updateStemSectionFn(section, fields);
      else await addStemSectionFn(resource._id, fields);
    },
    { showsError: true, onSuccess: onClose },
  );

  const hasSections = resource.sections.some((other) => other.parent === section?._id);
  const chapters = resource.sections.filter((other) => !other.parent && other._id !== section?._id);

  const submit = () => {
    const pages = [from, to].map((text) => text.trim()).filter(Boolean);
    const found = {
      name: name.trim() ? undefined : 'Enter a name for the section.',
      pages:
        pages.every(isWhole) && Number(pages[0] ?? 0) <= Number(pages[1] ?? pages[0] ?? 0)
          ? undefined
          : 'Enter a page range from the first to the last page.',
      count: !count.trim() || count.trim() === '0' || isWhole(count.trim()) ? undefined : 'Enter a whole number.',
      ranges: usedRanges.every((topic) => {
        const [first, last] = [rangeOf(topic).from.trim(), rangeOf(topic).to.trim()];
        return isWhole(first) && isWhole(last) && Number(first) <= Number(last) && Number(last) <= MAX_NUMBER;
      })
        ? undefined
        : 'Enter the first and the last exercise.',
    };
    setErrors(found);
    if (!found.name && !found.pages && !found.count && !found.ranges) save.mutate(undefined);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={section ? 'Edit section' : 'New section'}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="stem-section-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="stem-section-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Name" required error={errors.name}>
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              maxLength={300}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        {chapters.length > 0 && !hasSections && (
          <Field label="Chapter">
            {(id) => (
              <DropdownSelect id={id} className="w-full min-w-0" value={parent} onChange={(event) => setParent(event.target.value)}>
                <option value="">None: it is a chapter itself</option>
                {chapters.map((other) => (
                  <option key={other._id} value={other._id}>
                    {other.name}
                  </option>
                ))}
              </DropdownSelect>
            )}
          </Field>
        )}
        <Field label="Topics">
          <TopicPicker topics={topics} onChange={setTopics} />
        </Field>
        {topics.length > 1 && (
          <Field label="Exercises of each topic" error={errors.ranges} hint="Empty: all exercises of the section.">
            <ul className="space-y-2">
              {topics.map((topic) => {
                const name = tree.get(topic)?.name ?? '';
                const change = (range: Partial<{ from: string; to: string }>) =>
                  setRanges((old) => ({ ...old, [topic]: { ...rangeOf(topic), ...range } }));
                return (
                  <li key={topic} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 text-sm break-words">{name}</span>
                    <input
                      aria-label={`First exercise of ${name}`}
                      inputMode="numeric"
                      className="input input-sm w-18 text-center focus:input-primary"
                      value={rangeOf(topic).from}
                      onChange={(event) => change({ from: event.target.value })}
                    />
                    <span className="text-base-content/70">to</span>
                    <input
                      aria-label={`Last exercise of ${name}`}
                      inputMode="numeric"
                      className="input input-sm w-18 text-center focus:input-primary"
                      value={rangeOf(topic).to}
                      onChange={(event) => change({ to: event.target.value })}
                    />
                  </li>
                );
              })}
            </ul>
          </Field>
        )}
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Pages" error={errors.pages}>
            <div className="flex items-center gap-2">
              <input
                aria-label="First page"
                inputMode="numeric"
                className="input min-w-0 flex-1 focus:input-primary"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
              <span className="text-base-content/70">to</span>
              <input
                aria-label="Last page"
                inputMode="numeric"
                className="input min-w-0 flex-1 focus:input-primary"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          </Field>
          <Field label="Exercises" error={errors.count} hint="Empty: the highest number that you logged.">
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                className="input w-full focus:input-primary"
                value={count}
                onChange={(event) => setCount(event.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Status">
          {(id) => (
            <DropdownSelect
              id={id}
              className="w-full min-w-0"
              value={status}
              onChange={(event) => setStatus(event.target.value as SectionStatus)}
            >
              {SECTION_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {SECTION_STATUS_LABELS[value]}
                </option>
              ))}
            </DropdownSelect>
          )}
        </Field>
        {save.error && (
          <p role="alert" className="mt-2 text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}
