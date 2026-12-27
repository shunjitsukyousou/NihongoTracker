import { useMemo, useState, type ReactNode } from "react";
import { Scale } from "lucide-react";
import { useTimezone } from "../../hooks/useTimezone";
import {
  PRESET_LABELS,
  PRESETS,
  presetPeriods,
  toUtc,
  type PeriodPair,
  type PresetId,
} from "../../utils/comparePeriods";
import {
  getDayKeyInTimezone,
  getLocale,
  shiftByDayStart,
} from "../../utils/timezone";
import { hoursText } from "../../utils/yearText";
import DatePickerInput from "../ui/DatePickerInput";
import DropdownSelect from "../ui/DropdownSelect";
import ChangeBadge from "./ChangeBadge";
import PictureButton from "../PictureButton";

/** Chooses two periods. `children` shows their numbers. */
export default function ComparePeriods({
  children,
}: {
  children: (periods: PeriodPair) => ReactNode;
}) {
  const { timezone, dayStartHour } = useTimezone();
  const today = useMemo(
    () =>
      getDayKeyInTimezone(shiftByDayStart(new Date(), dayStartHour), timezone),
    [timezone, dayStartHour],
  );
  const [preset, setPreset] = useState<PresetId>("monthVsLastYear");
  const [custom, setCustom] = useState<PeriodPair>(() =>
    presetPeriods("monthVsLastMonth", today),
  );
  const periods = preset === "custom" ? custom : presetPeriods(preset, today);
  const valid =
    Boolean(periods.aStart && periods.aEnd && periods.bStart && periods.bEnd) &&
    periods.aStart <= periods.aEnd &&
    periods.bStart <= periods.bEnd;

  return (
    <section className="card surface">
      <div className="card-body gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="card-title sm:mr-auto">
            <Scale className="h-5 w-5" />
            Compare periods
          </h2>
          <div data-no-picture>
            <DropdownSelect
              className="btn btn-outline btn-sm w-full sm:w-80"
              value={preset}
              onChange={(event) => setPreset(event.target.value as PresetId)}
              aria-label="Comparison"
            >
              {PRESETS.map((id) => (
                <option key={id} value={id}>
                  {PRESET_LABELS[id]}
                </option>
              ))}
            </DropdownSelect>
          </div>
          {valid && <PictureButton title="Compare periods" />}
        </div>

        {preset === "custom" && (
          <div className="grid gap-3 sm:grid-cols-2" data-no-picture>
            {(["a", "b"] as const).map((side) => (
              <div
                key={side}
                className="surface-muted space-y-2 rounded-box p-3"
              >
                <div className="text-sm font-semibold">
                  {side === "a" ? "Period A" : "Period B"}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <DatePickerInput
                    size="sm"
                    ariaLabel="Start date"
                    value={custom[`${side}Start`]}
                    max={today}
                    onChange={(value) =>
                      setCustom((previous) => ({
                        ...previous,
                        [`${side}Start`]: value,
                      }))
                    }
                  />
                  <DatePickerInput
                    size="sm"
                    ariaLabel="End date"
                    value={custom[`${side}End`]}
                    max={today}
                    onChange={(value) =>
                      setCustom((previous) => ({
                        ...previous,
                        [`${side}End`]: value,
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {valid ? (
          children(periods)
        ) : (
          <p className="text-sm text-error">Each period needs a start date on or before its end date.</p>
        )}
      </div>
    </section>
  );
}

export interface CompareRow {
  key: string;
  label: string;
  a: string;
  b: string;
  /** Undefined shows no change, and null shows that it is not known. */
  change?: number | null;
  unit?: string;
}

export function CompareTable({
  periods,
  rows,
}: {
  periods: PeriodPair;
  rows: CompareRow[];
}) {
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(getLocale(), {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    [],
  );
  const range = (start: string, end: string) =>
    `${dateFormatter.format(toUtc(start))} - ${dateFormatter.format(toUtc(end))}`;
  return (
    <div className="overflow-x-auto">
      <table className="table table-sm">
        <thead>
          <tr>
            <th />
            <th>
              <div>Period A</div>
              <div className="font-normal text-base-content/70">
                {range(periods.aStart, periods.aEnd)}
              </div>
            </th>
            <th>
              <div>Period B</div>
              <div className="font-normal text-base-content/70">
                {range(periods.bStart, periods.bEnd)}
              </div>
            </th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="text-base-content/70">{row.label}</td>
              <td className="font-semibold tabular-nums">{row.a}</td>
              <td className="tabular-nums">{row.b}</td>
              <td>
                {row.change !== undefined ? (
                  <ChangeBadge value={row.change} unit={row.unit} />
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The time of each part in both periods, in minutes. Nothing shows without parts. */
export function CompareBars({
  title,
  rows,
}: {
  title: string;
  rows: { key: string; label: string; a: number; b: number }[];
}) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-base-content/70">
        {title}
      </h3>
      {rows.map((row) => {
        const max = Math.max(row.a, row.b, 1);
        return (
          <div
            key={row.key}
            className="grid grid-cols-[6rem_1fr] items-center gap-3 text-sm"
          >
            <span className="truncate">{row.label}</span>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <progress
                  className="progress progress-primary h-2 flex-1"
                  value={row.a}
                  max={max}
                />
                <span className="w-16 text-right tabular-nums">
                  {hoursText(row.a)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <progress
                  className="progress h-2 flex-1 opacity-60"
                  value={row.b}
                  max={max}
                />
                <span className="w-16 text-right tabular-nums text-base-content/70">
                  {hoursText(row.b)}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
