import { useState } from 'react';
import { Check, ChevronDown, CircleHelp, Trash2, X } from 'lucide-react';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import Field from '../../components/ui/Field';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { FormRow, RowView } from '../logForm';
import type { TopicTree } from '../topicTree';
import DifficultyButtons from './DifficultyButtons';
import TopicChips from './TopicChips';
import TopicPicker from './TopicPicker';

interface ExerciseRowProps {
  view: RowView;
  tree: TopicTree;
  /** Without a resource, a text says where the exercise is. */
  hasNumbers: boolean;
  selected: boolean;
  error?: string;
  onSelect: (selected: boolean, range: boolean) => void;
  onChange: (change: Partial<FormRow>) => void;
  onRemove: () => void;
}

export default function ExerciseRow({
  view,
  tree,
  hasNumbers,
  selected,
  error,
  onSelect,
  onChange,
  onRemove,
}: ExerciseRowProps) {
  const { formatDateOnly } = useDateFormatting();
  const { row, label, before, samePlace, subjects, topics, group } = view;
  const [open, setOpen] = useState(false);
  const right = row.result === 'right';
  // A press belongs to the number that the user sees, so later rows must not change it.
  const change = (fields: Partial<FormRow>) =>
    onChange({ ...(view.number ? { number: label } : {}), ...fields });
  const changesOld = view.hasOtherTries && Boolean(row.difficulty || row.topics || row.shares);
  const hints = [
    before &&
      `${before.lastResult === 'right' ? 'Right' : 'Wrong'} on ${formatDateOnly(before.lastDate)}. Counts as a review.`,
    samePlace && row.saved?.source !== 'first' && 'Counts as a review.',
    changesOld && 'This also changes its earlier tries.',
  ].filter(Boolean);
  const hasOwnTopics = topics.join() !== group.topic;

  return (
    <li className={selected ? 'space-y-1 bg-primary/10 px-3 py-2' : 'space-y-1 px-3 py-2'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <input
          type="checkbox"
          className="checkbox checkbox-sm checkbox-primary"
          aria-label={`Select exercise ${label}`}
          checked={selected}
          onChange={() => undefined}
          onClick={(event) => onSelect(!selected, event.shiftKey)}
        />
        {hasNumbers ? (
          <input
            inputMode="numeric"
            aria-label={`Number of exercise ${label}`}
            aria-invalid={Boolean(error)}
            className="input input-sm w-18 text-center tabular-nums focus:input-primary"
            value={label}
            onChange={(event) => onChange({ number: event.target.value })}
          />
        ) : (
          <input
            aria-label={`Where exercise ${label} is`}
            aria-invalid={Boolean(error)}
            className="input input-sm min-w-40 flex-1 basis-56 focus:input-primary"
            placeholder="Fuvest 2024, second phase, question 4"
            maxLength={300}
            value={row.text}
            onChange={(event) => onChange({ text: event.target.value })}
          />
        )}
        <button
          type="button"
          aria-label={`Result of exercise ${label}: ${right ? 'right' : 'wrong'}`}
          className={
            right ? 'btn btn-sm btn-success btn-soft w-24' : 'btn btn-sm btn-error btn-soft w-24'
          }
          onClick={() => change({ result: right ? 'wrong' : 'right' })}
        >
          {right ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
          {right ? 'Right' : 'Wrong'}
        </button>
        <DifficultyButtons
          label={`Difficulty of exercise ${label}`}
          value={view.difficulty}
          onSelect={(difficulty) => change({ difficulty })}
        />
        <div className="ml-auto flex items-center gap-1">
          {view.unsure && (
            <span title="Unsure">
              <CircleHelp className="h-4 w-4 text-warning" aria-label="Unsure" />
            </span>
          )}
          <button
            type="button"
            className={BTN.icon}
            aria-label={`Details of exercise ${label}`}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            <ChevronDown
              className={
                open
                  ? 'h-4 w-4 rotate-180 transition-transform motion-reduce:transition-none'
                  : 'h-4 w-4 transition-transform motion-reduce:transition-none'
              }
            />
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
      {hints.length > 0 && <p className="text-xs text-base-content/70">{hints.join(' ')}</p>}
      {!open && hasOwnTopics && <TopicChips tree={tree} topics={topics} />}
      {!open && view.note && <p className="truncate text-xs text-base-content/70">{view.note}</p>}
      {subjects.length > 1 && (
        <SubjectRatio view={view} tree={tree} onChange={(shares) => change({ shares })} />
      )}

      {open && (
        <div className="surface-muted grid gap-x-4 p-3 sm:grid-cols-2">
          <Field label="Note" className="sm:col-span-2">
            {(id) => (
              <textarea
                id={id}
                rows={2}
                className="textarea w-full focus:textarea-primary"
                value={view.note}
                onChange={(event) => change({ note: event.target.value })}
              />
            )}
          </Field>
          <Field label="Topics">
            <TopicPicker
              topics={topics}
              onChange={(ids) => change({ topics: ids, shares: null })}
            />
          </Field>
          <Field label="Time">
            <div className="flex items-center gap-2 text-sm">
              <input
                inputMode="numeric"
                aria-label={`Minutes for exercise ${label}`}
                className="input input-sm w-16 focus:input-primary"
                value={row.timeMinutes}
                onChange={(event) => change({ timeMinutes: event.target.value })}
              />
              min
              <input
                inputMode="numeric"
                aria-label={`Seconds for exercise ${label}`}
                className="input input-sm w-16 focus:input-primary"
                value={row.timeSeconds}
                onChange={(event) => change({ timeSeconds: event.target.value })}
              />
              s
            </div>
          </Field>
          <label className="flex cursor-pointer items-center gap-2 py-2 text-sm">
            <input
              type="checkbox"
              className="checkbox checkbox-sm"
              checked={view.unsure}
              onChange={(event) => change({ unsure: event.target.checked })}
            />
            I was unsure
          </label>
          <div className="flex justify-end">
            <Button variant="error" appearance="ghost" size="sm" onClick={onRemove}>
              <Trash2 className="h-4 w-4" />
              Remove
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** The part of each subject in an exercise of two or more subjects. */
function SubjectRatio({
  view: { subjects, shares, label },
  tree,
  onChange,
}: {
  view: RowView;
  tree: TopicTree;
  onChange: (shares: Record<string, number>) => void;
}) {
  const name = (id: string) => tree.get(id)?.name ?? '';
  const total = Object.values(shares ?? {}).reduce((sum, part) => sum + part, 0);
  const percent = (id: string) =>
    shares && total ? Math.round((shares[id] / total) * 100) : 100 / subjects.length;
  if (subjects.length === 2) {
    const [first, second] = subjects;
    const part = percent(first);
    return (
      <div className="flex max-w-md flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="tabular-nums">
          {name(first)} {part}%
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          className="range range-xs range-primary min-w-24 flex-1"
          aria-label={`Part of ${name(first)} in exercise ${label}`}
          value={part}
          onChange={(event) => {
            const value = Number(event.target.value);
            onChange({ [first]: value, [second]: 100 - value });
          }}
        />
        <span className="tabular-nums">
          {name(second)} {100 - part}%
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      {subjects.map((id) => (
        <label key={id} className="flex items-center gap-1.5">
          {name(id)}
          <input
            type="number"
            min={0}
            className="input input-xs w-16 focus:input-primary"
            value={shares?.[id] ?? 1}
            onChange={(event) =>
              onChange({
                ...Object.fromEntries(subjects.map((other) => [other, shares?.[other] ?? 1])),
                [id]: Math.max(0, Number(event.target.value) || 0),
              })
            }
          />
        </label>
      ))}
      <span className="text-base-content/70">Parts of each subject</span>
    </div>
  );
}
