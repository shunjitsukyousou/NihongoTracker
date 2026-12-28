import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { useWeek } from '../../hooks/useWeek';
import { addDays } from '../../stem/studyDays';
import { rangeText } from '../../utils/period';
import Button from '../ui/Button';

/** Goes from week to week. */
export default function WeekPicker({ today, from, to, isCurrent, setWeek }: ReturnType<typeof useWeek>) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Week">
      <Button size="sm" appearance="ghost" shape="square" aria-label="Previous week" onClick={() => setWeek(addDays(from, -7))}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </Button>
      <h2 className="text-lg font-semibold tabular-nums">{rangeText({ from, to }, today)}</h2>
      <Button
        size="sm"
        appearance="ghost"
        shape="square"
        aria-label="Next week"
        disabled={isCurrent}
        onClick={() => setWeek(addDays(from, 7))}
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
      {!isCurrent && (
        <Button size="sm" onClick={() => setWeek(today)}>
          This week
        </Button>
      )}
    </div>
  );
}
