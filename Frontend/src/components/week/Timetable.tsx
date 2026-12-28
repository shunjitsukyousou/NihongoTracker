import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import type { TimetableDay } from '../../api/studyApi';
import { useTimetable } from '../../hooks/useStudy';
import { minutesText } from '../../stem/labels';
import { titleLang } from '../../utils/mediaTitle';
import { parseDateValue } from '../../utils/dateInput';
import { itemName, keptSoFar, weekdayName } from '../../utils/timetable';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import ItemDot from './ItemDot';
import TimetableModal from './TimetableModal';

/** The plan of each day of a week beside what the owner did. */
export default function Timetable({ week }: { week: { today: string; from: string } }) {
  const { data, isError, error, isFetching, refetch } = useTimetable(week.from);
  const [isEditing, setIsEditing] = useState(false);
  const { kept, planned } = keptSoFar(data?.days ?? [], week.today);
  const isPlanned = data?.days.some(({ items }) => items.length);

  return (
    <section className="space-y-3" aria-label="Timetable">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">Timetable</h3>
        <div className="flex items-center gap-3">
          {planned > 0 && (
            <span className="text-sm text-base-content/70 tabular-nums">
              Kept {kept} of {planned}
            </span>
          )}
          {data && (
            <Button size="sm" onClick={() => setIsEditing(true)}>
              {data.plan.length ? 'Edit' : 'Plan the days'}
            </Button>
          )}
        </div>
      </div>
      {!data ? (
        isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <div className="skeleton h-40 rounded-box" />
        )
      ) : isPlanned ? (
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          {data.days.map((day) => (
            <Day key={day.day} day={day} today={week.today} />
          ))}
        </ol>
      ) : (
        <p className="surface px-4 py-6 text-center text-base-content/70">
          {data.plan.length ? 'This week had no plan' : 'Choose what to study on each day of the week'}
        </p>
      )}
      {isEditing && data && <TimetableModal plan={data.plan} onClose={() => setIsEditing(false)} />}
    </section>
  );
}

function Day({ day: { day, items }, today }: { day: TimetableDay; today: string }) {
  const date = parseDateValue(day)!;
  return (
    <li
      aria-label={weekdayName(date.getDay(), 'long')}
      aria-current={day === today ? 'date' : undefined}
      className={day === today ? 'surface min-w-0 p-3 outline-2 outline-primary' : 'surface min-w-0 p-3'}
    >
      <h4 className="text-sm font-semibold">
        {weekdayName(date.getDay())} <span className="font-normal text-base-content/70 tabular-nums">{date.getDate()}</span>
      </h4>
      {items.length ? (
        <ul className="mt-2 space-y-2.5">
          {items.map((item) => (
            <li key={item.id} className="text-sm">
              <span className="flex items-start gap-1.5">
                <span className="flex h-5 items-center empty:hidden">
                  <ItemDot item={item} />
                </span>
                <span className="line-clamp-2 min-w-0 font-medium break-words" lang={titleLang(item.media)} title={itemName(item)}>
                  {itemName(item)}
                </span>
              </span>
              <span className={item.isKept ? 'mt-0.5 flex items-center gap-1 text-xs text-success tabular-nums' : 'mt-0.5 flex items-center gap-1 text-xs text-base-content/70 tabular-nums'}>
                {item.isKept && <Check className="h-3.5 w-3.5 shrink-0" aria-label="Kept" />}
                {!item.isKept && day < today && <Minus className="h-3.5 w-3.5 shrink-0" aria-label="Not kept" />}
                {item.done > 0 || day < today ? `${minutesText(item.done)} of ${minutesText(item.minutes)}` : minutesText(item.minutes)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-base-content/70">No plan</p>
      )}
    </li>
  );
}
