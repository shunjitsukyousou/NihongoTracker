import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import { plural } from '../../utils/plural';
import {
  changeGroup,
  changeRow,
  defaultSection,
  inheritedTopics,
  removeRow,
  setCount,
  type FormData,
  type FormErrors,
  type FormGroup,
  type LogForm,
  type RowView,
} from '../logForm';
import DifficultyButtons from './DifficultyButtons';
import ExerciseLineInput from './ExerciseLineInput';
import ExerciseRow from './ExerciseRow';
import TopicDot from './TopicDot';

/** The groups that show without a press on "More topics". */
const SHOWN_GROUPS = 4;

interface ExerciseEditorProps {
  form: LogForm;
  views: RowView[];
  data: FormData;
  errors: FormErrors;
  onChange: (change: (form: LogForm) => LogForm) => void;
}

/** One group for each topic of the log. The number of a group makes its rows. */
export default function ExerciseEditor({
  form,
  views,
  data,
  errors,
  onChange,
}: ExerciseEditorProps) {
  const { resource } = data;
  const [selected, setSelected] = useState<string[]>([]);
  const [lastSelected, setLastSelected] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const topics = [...new Set([...form.topics, ...inheritedTopics(form, resource)])];
  const groups: FormGroup[] = topics.flatMap((topic) => {
    const own = form.groups.filter((group) => group.topic === topic);
    if (own.length) return own;
    const sectionId = defaultSection(topic, form.sections, resource);
    return [{ id: `${topic}/${sectionId ?? ''}`, topic, sectionId, from: '' }];
  });
  groups.push(...form.groups.filter((group) => !topics.includes(group.topic)));
  const isUsed = (group: FormGroup) => form.groups.some((other) => other.id === group.id);
  const shown = groups.filter((group, index) => showAll || index < SHOWN_GROUPS || isUsed(group));

  // The rows in the order of the screen, for a range with Shift.
  const visible = shown.flatMap((group) => views.filter((view) => view.group.id === group.id));
  const chosen = visible.filter((view) => selected.includes(view.row.key));
  const select = (key: string, on: boolean, range: boolean) => {
    const place = (wanted: string | null) => visible.findIndex((view) => view.row.key === wanted);
    const [from, to] = [place(lastSelected), place(key)].sort((a, b) => a - b);
    const keys =
      range && from >= 0 ? visible.slice(from, to + 1).map((view) => view.row.key) : [key];
    setSelected((old) =>
      on ? [...new Set([...old, ...keys])] : old.filter((other) => !keys.includes(other)),
    );
    setLastSelected(key);
  };

  const line = <ExerciseLineInput form={form} data={data} onChange={onChange} />;
  if (!topics.length && !form.rows.length)
    return form.resourceId ? line : <p className="text-sm text-base-content/70">Select a topic or a resource first.</p>;

  return (
    <div className="space-y-4">
      {form.resourceId && line}
      {shown.map((group) => (
        <ExerciseGroup
          key={group.id}
          group={group}
          views={views.filter((view) => view.group.id === group.id)}
          form={form}
          data={data}
          errors={errors}
          selected={selected}
          onSelect={select}
          onSelectAll={(keys, on) =>
            setSelected((old) => [...old.filter((key) => !keys.includes(key)), ...(on ? keys : [])])
          }
          onChange={onChange}
        />
      ))}
      {!showAll && shown.length < groups.length && (
        <Button appearance="ghost" size="sm" onClick={() => setShowAll(true)}>
          More topics ({groups.length - shown.length})
        </Button>
      )}
      {chosen.length > 0 && (
        <div
          role="toolbar"
          aria-label="Selected exercises"
          className="surface-raised sticky bottom-24 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
        >
          <span className="text-sm font-medium">
            {chosen.length} {plural(chosen.length, 'exercise', 'exercises')}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-square order-last ml-auto sm:ml-0"
            aria-label="Clear the selection"
            onClick={() => setSelected([])}
          >
            <X className="h-4 w-4" />
          </button>
          <DifficultyButtons
            label="Difficulty of the selected exercises"
            value={null}
            onSelect={(difficulty) => {
              // Keep the saved ratings, unless only old exercises are selected.
              const fresh = chosen.filter((view) => !view.exercise);
              const keys = (fresh.length ? fresh : chosen).map((view) => view.row.key);
              onChange((current) => keys.reduce((form, key) => changeRow(form, key, { difficulty }), current));
              setSelected([]);
            }}
          />
        </div>
      )}
    </div>
  );
}

function ExerciseGroup({
  group,
  views,
  form,
  data,
  errors,
  selected,
  onSelect,
  onSelectAll,
  onChange,
}: Omit<ExerciseEditorProps, 'views'> & {
  group: FormGroup;
  views: RowView[];
  selected: string[];
  onSelect: (key: string, on: boolean, range: boolean) => void;
  onSelectAll: (keys: string[], on: boolean) => void;
}) {
  const { resource, tree } = data;
  const [count, setCountText] = useState<string | null>(null);
  const hasNumbers = Boolean(form.resourceId);
  const topic = tree.get(group.topic);
  const own = group.bySection && resource?.sections.find((section) => section._id === group.sectionId);
  const name = (own ? own.name : topic?.name) ?? 'Other exercises';
  const keys = views.map((view) => view.row.key);
  const sections = (resource?.sections ?? []).filter(
    (section) => form.sections.includes(section._id) || section._id === group.sectionId,
  );
  const usedSections = form.groups
    .filter((other) => other.topic === group.topic)
    .map((other) => other.sectionId);
  const otherSection = sections.find((section) => !usedSections.includes(section._id));
  const first = views.find((view) => view.number)?.label ?? '';

  const commit = (value: number) => onChange((current) => setCount(current, group, value));
  // More rows show at once. Fewer rows wait for the end of the input, because "18" starts with "1".
  const typeCount = (value: string) => {
    if (!/^\d{0,3}$/.test(value)) return;
    setCountText(value);
    if (Number(value) > views.length) commit(Number(value));
  };
  const endCount = () => {
    if (count !== null && Number(count) !== views.length) commit(Number(count));
    setCountText(null);
  };

  return (
    <section aria-label={name} className="rounded-box border border-base-300">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
        <h3 className="flex min-w-32 flex-1 items-center gap-2 text-sm font-semibold">
          <TopicDot color={tree.color(group.topic)} />
          <span className="break-words">{name}</span>
        </h3>
        {(sections.length > 1 || (group.sectionId && !form.sections.includes(group.sectionId))) &&
          views.length > 0 && (
            <DropdownSelect
              aria-label={`Section of ${name}`}
              className="select-sm max-w-56"
              value={group.sectionId ?? ''}
              onChange={(event) =>
                onChange((current) =>
                  changeGroup(current, group, { sectionId: event.target.value || null, from: '' }),
                )
              }
            >
              {!group.sectionId && <option value="">No section</option>}
              {sections.map((section) => (
                <option key={section._id} value={section._id}>
                  {section.name}
                </option>
              ))}
            </DropdownSelect>
          )}
        {hasNumbers && views.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            from
            <input
              inputMode="numeric"
              aria-label={`First number of ${name}`}
              className="input input-sm w-18 text-center focus:input-primary"
              value={group.from || first}
              onChange={(event) =>
                onChange((current) => changeGroup(current, group, { from: event.target.value }))
              }
            />
          </label>
        )}
        <div className="join">
          <button
            type="button"
            className="join-item btn btn-outline btn-sm btn-square"
            aria-label={`One exercise less of ${name}`}
            disabled={!views.length}
            onClick={() => commit(views.length - 1)}
          >
            <Minus className="h-4 w-4" />
          </button>
          <input
            inputMode="numeric"
            aria-label={`Number of exercises of ${name}`}
            className="input input-sm join-item w-14 text-center tabular-nums"
            value={count ?? String(views.length)}
            onFocus={(event) => event.target.select()}
            onChange={(event) => typeCount(event.target.value)}
            onBlur={endCount}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              endCount();
            }}
          />
          <button
            type="button"
            className="join-item btn btn-outline btn-sm btn-square"
            aria-label={`One more exercise of ${name}`}
            onClick={() => commit(views.length + 1)}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
      {views.length > 0 && (
        <>
          {views.length > 1 && (
            <label className="flex cursor-pointer items-center gap-3 border-t border-base-300 px-3 py-2 text-xs text-base-content/70">
              <input
                type="checkbox"
                className="checkbox checkbox-sm checkbox-primary"
                checked={keys.every((key) => selected.includes(key))}
                onChange={(event) => onSelectAll(keys, event.target.checked)}
              />
              Select all
            </label>
          )}
          <ul className="divide-y divide-base-300 border-t border-base-300">
            {views.map((view) => (
              <ExerciseRow
                key={view.row.key}
                view={view}
                tree={tree}
                hasNumbers={hasNumbers && !(view.samePlace && !view.number)}
                selected={selected.includes(view.row.key)}
                error={errors.rows[view.row.key]}
                onSelect={(on, range) => onSelect(view.row.key, on, range)}
                onChange={(change) =>
                  onChange((current) => changeRow(current, view.row.key, change))
                }
                onRemove={() => onChange((current) => removeRow(current, view.row.key))}
              />
            ))}
          </ul>
          {otherSection && !group.bySection && (
            <div className="border-t border-base-300 px-2 py-1">
              <Button
                appearance="ghost"
                size="sm"
                onClick={() =>
                  onChange((current) =>
                    setCount(
                      current,
                      {
                        id: `${group.topic}/${otherSection._id}/new`,
                        topic: group.topic,
                        sectionId: otherSection._id,
                        from: '',
                      },
                      1,
                    ),
                  )
                }
              >
                <Plus className="h-4 w-4" />
                Exercises of another section
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
