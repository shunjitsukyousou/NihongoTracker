import type { TopicTree } from '../topicTree';

/** The part of each subject in an exercise of two or more subjects. */
export default function SubjectRatio({
  label,
  subjects,
  shares,
  tree,
  onChange,
}: {
  /** Names the exercise for screen readers. */
  label: string;
  subjects: string[];
  /** Null for even parts. */
  shares: Record<string, number> | null;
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
