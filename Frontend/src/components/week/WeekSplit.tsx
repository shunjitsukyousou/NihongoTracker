import { useState } from 'react';
import { useLanguageColor } from '../../hooks/useLanguageColor';
import { useStudy } from '../../hooks/useStudy';
import { minutesText } from '../../stem/labels';
import { useUserDataStore } from '../../store/userData';
import { languageName } from '../../utils/immersionLanguages';
import { STEM_PART, weekParts, type WeekPart } from '../../utils/weekSplit';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import PartDot from './PartDot';
import WeekSplitModal from './WeekSplitModal';

const partName = (id: string) => (id === STEM_PART ? 'STEM' : languageName(id));

/** Less than this is no difference for the owner. */
const CLOSE_MINUTES = 5;

function difference({ over }: WeekPart): string {
  if (Math.abs(over) < CLOSE_MINUTES) return 'On target';
  return `${minutesText(Math.abs(over))} ${over > 0 ? 'more' : 'less'}`;
}

/** The parts of a week beside the ones that the owner wants. */
export default function WeekSplit({ week }: { week: { from: string; to: string } }) {
  const split = useUserDataStore((state) => state.user?.settings?.weekSplit) ?? {};
  const { data, isError, error, isFetching, refetch } = useStudy();
  const [isEditing, setIsEditing] = useState(false);
  const hasSplit = Object.keys(split).length > 0;

  const content = () => {
    if (!hasSplit)
      return <p className="surface px-4 py-6 text-center text-base-content/70">Choose the part of the week for each language and for STEM</p>;
    if (!data)
      return isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <div className="skeleton h-48 rounded-box" />
      );
    const { total, parts } = weekParts(data.days, week, split);
    return (
      <div className="surface space-y-5 p-4 sm:p-5">
        <div className="space-y-3">
          <Bar label="Wanted" parts={parts} size={({ wanted }) => wanted} />
          <Bar label={total ? minutesText(total) : 'No study'} parts={parts} size={({ real }) => real} />
        </div>
        <ul className="divide-y divide-base-300">
          {parts.map((part) => (
            <li key={part.id} aria-label={partName(part.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm tabular-nums">
              <span className="flex min-w-28 flex-1 items-center gap-2 font-medium">
                <PartDot id={part.id} />
                {partName(part.id)}
              </span>
              <span className="w-20 text-right">{minutesText(part.minutes)}</span>
              <span className="w-24 text-right">
                <span className="font-semibold">{Math.round(part.real)}%</span>
                <span className="text-base-content/70"> of {part.wanted}%</span>
              </span>
              {total > 0 && <span className="w-28 text-right text-base-content/70">{difference(part)}</span>}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <section className="space-y-3" aria-label="Split of the week">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">Split of the week</h3>
        <Button size="sm" onClick={() => setIsEditing(true)}>
          {hasSplit ? 'Edit' : 'Set the parts'}
        </Button>
      </div>
      {content()}
      {isEditing && <WeekSplitModal split={split} onClose={() => setIsEditing(false)} />}
    </section>
  );
}

function Bar({ label, parts, size }: { label: string; parts: WeekPart[]; size: (part: WeekPart) => number }) {
  const colorOf = useLanguageColor();
  return (
    <div className="grid grid-cols-[5rem_1fr] items-center gap-3 text-sm">
      <span className="text-base-content/70 tabular-nums">{label}</span>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
        {parts
          .filter((part) => size(part) > 0)
          .map((part) => (
            <div
              key={part.id}
              className={part.id === STEM_PART ? 'bg-accent' : ''}
              style={{ flexGrow: size(part), backgroundColor: part.id === STEM_PART ? undefined : colorOf(part.id) }}
            />
          ))}
      </div>
    </div>
  );
}
