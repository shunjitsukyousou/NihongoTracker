import QueryError from './ui/QueryError';
import Spinner from './ui/Spinner';
import React from 'react';
import { toast } from 'react-toastify';
import type { StudyDay } from '../api/studyApi';
import { useLanguageStudy } from '../hooks/useStudy';
import { minutesText } from '../stem/labels';
import { addDays } from '../stem/studyDays';
import { useStudyScope, type StudyScope } from '../store/studyScope';
import { parseDateValue } from '../utils/dateInput';
import { getLocale } from '../utils/timezone';
import { getHeatmapCellColor } from '../utils/customization';
import type { IUserCustomization } from '../types';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { isMobileApp } from '../utils/nativeRuntime';

interface HeatmapCell {
  day: StudyDay;
  value: number;
  level: number;
}

interface ImmersionHeatmapProps {
  /** Profile owner's accent. Falls back to the visitor's theme color. */
  accent?: Pick<IUserCustomization, 'profileAccent' | 'accentColor'>;
}

const minutesOf = ({ languages, stem }: StudyDay) => (languages?.minutes ?? 0) + (stem?.minutes ?? 0);

/** The color of a day: the XP of languages, or the time when STEM counts. */
const VALUES: Record<StudyScope, (day: StudyDay) => number> = {
  languages: ({ languages }) => languages?.xp ?? 0,
  stem: ({ stem }) => stem?.minutes ?? 0,
  both: minutesOf,
};

const WEEKS = 24;
const DAYS = WEEKS * 7; // 168

export default function ImmersionHeatmap({ accent }: ImmersionHeatmapProps) {
  const { formatNumber } = useDateFormatting();
  const scope = useStudyScope();
  const { data, isLoading, isError, error, isFetching, refetch, chosenName } = useLanguageStudy();
  const todayKey = data?.today ?? '';

  const weeks = React.useMemo(() => {
    if (!data) return [];
    const valueOf = VALUES[scope];
    const todayKey = data.today;
    const firstKey = addDays(todayKey, -(DAYS - 1));
    const daily = new Map(
      data.days.filter(({ day }) => day >= firstKey && day <= todayKey).map((day) => [day.day, day]),
    );
    const highest = Math.max(0, ...Array.from(daily.values(), valueOf));

    const levelFor = (value: number): number => {
      if (value <= 0) return 0;
      const r = value / highest;
      if (r >= 0.8) return 4;
      if (r >= 0.55) return 3;
      if (r >= 0.3) return 2;
      return 1;
    };

    // ── Build columns (weeks), each column = 7 rows (Sun→Sat) ────────────
    // Today falls on dayOfWeek(todayKey) row. The last column ends on today's
    // row. Rows after today in that column are empty padding cells.
    const todayDow = parseDateValue(todayKey)!.getDay(); // 0–6
    // Total cells in the grid = WEEKS * 7, last cell = todayKey, aligned so
    // today sits at row `todayDow` of the last column.
    // Cell index of today = WEEKS*7 - 1 - (6 - todayDow) = WEEKS*7 - 7 + todayDow
    const todayCellIndex = DAYS - 7 + todayDow;

    const columns: (HeatmapCell | null)[][] = [];

    for (let col = 0; col < WEEKS; col++) {
      const column: (HeatmapCell | null)[] = [];
      for (let row = 0; row < 7; row++) {
        const cellIndex = col * 7 + row;
        // Days relative to today: negative = past, positive = future
        const daysOffset = cellIndex - todayCellIndex;
        if (daysOffset > 0) {
          // Future cells in the last column: render as empty padding
          column.push(null);
          continue;
        }
        const key = addDays(todayKey, daysOffset);
        const day = daily.get(key) ?? { day: key };
        const value = valueOf(day);
        column.push({ day, value, level: levelFor(value) });
      }
      columns.push(column);
    }

    return columns;
  }, [data, scope]);

  // Colors are inline rather than utility classes: the accent is chosen at
  // runtime by the profile owner, so Tailwind cannot know the class names.
  const cellStyle = (level: number) => ({
    backgroundColor: getHeatmapCellColor(accent, level),
  });

  const tooltip = ({ day }: HeatmapCell) => {
    const label = parseDateValue(day.day)!.toLocaleDateString(getLocale(), {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const languages = minutesText(day.languages?.minutes ?? 0);
    const stem = minutesText(day.stem?.minutes ?? 0);
    const chars = `${formatNumber(day.languages?.chars ?? 0)} characters`;
    const text = {
      languages: `${chosenName ? `${chosenName}, ` : ''}${formatNumber(day.languages?.xp ?? 0)} XP, ${languages}, ${chars}`,
      stem,
      both: `${minutesText(minutesOf(day))}: ${chosenName ?? 'languages'} ${languages}, STEM ${stem}, ${chars}`,
    }[scope];
    return `${day.day === todayKey ? `${label} (today)` : label}: ${text}`;
  };

  // Native CSS hides tooltips, so a tap on a day shows its totals in a toast.
  const showCellHint = (hint: string) => {
    if (!isMobileApp()) return;
    toast.info(hint, { toastId: `hint:${hint}`, autoClose: 3000 });
  };

  if (!data && isError) return <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />;
  if (isLoading) {
    return (
      <div className="w-full flex justify-center items-center h-20">
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex justify-between">
        {weeks.map((column, ci) => (
          <div key={ci} className="flex flex-col gap-1">
            {column.map((cell, ri) => {
              if (!cell) {
                return <div key={ri} className="w-3 h-3" />;
              }
              const isToday = cell.day.day === todayKey;
              const hint = tooltip(cell);
              return (
                <div
                  key={ri}
                  className={`w-3 h-3 rounded-sm tooltip tooltip-left md:tooltip-top ${isToday ? 'ring-1 ring-primary ring-offset-1 ring-offset-base-100' : ''}`}
                  style={cellStyle(cell.level)}
                  data-tip={hint}
                  onClick={() => showCellHint(hint)}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between mt-3 text-xs text-base-content/70">
        <span>Less</span>
        <div className="flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((level) => (
            <div
              key={level}
              className="w-3 h-3 rounded-sm"
              style={cellStyle(level)}
            />
          ))}
        </div>
        <span>More</span>
      </div>
    </div>
  );
}
