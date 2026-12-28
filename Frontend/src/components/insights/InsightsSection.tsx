import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ChartData, Point } from "chart.js";
import { Gauge, Info, Mountain } from "lucide-react";
import { compareInsightPeriodsFn, getInsightsFn } from "../../api/insightsApi";
import type {
  IInsightsComfortTimeline,
  IInsightsComparisonResponse,
  IInsightsResponse,
  IInsightsSpeedComparison,
  IInsightsSpeedPoint,
} from "../../types";
import { getMediaTypeColor } from "../../constants/mediaColors";
import { useMonthLabels } from "../../hooks/useMonthLabels";
import { useThemeColors } from "../../hooks/useThemeColors";
import { useStatsLanguage } from "../../store/statsLanguage";
import type { PeriodPair } from "../../utils/comparePeriods";
import { getLogTypeLabel } from "../../utils/logTypes";
import { plural } from "../../utils/plural";
import { numberWithCommas } from "../../utils/utils";
import { hoursText } from "../../utils/yearText";
import LineChart from "../LineChart";
import { Skeleton } from "../ui/Skeleton";
import ChangeBadge from "./ChangeBadge";
import ComparePeriods, {
  CompareBars,
  CompareTable,
  type CompareRow,
} from "./ComparePeriods";
import DigestCard from "./DigestCard";
import SlowDownCard from "./SlowDownCard";
import PictureButton from "../PictureButton";

const COMPARE_MONTHS = [3, 6, 12] as const;
const BAND_COLORS = ["success", "info", "primary", "warning", "error"] as const;

// ─── Small display pieces ────────────────────────────────────────────────────

function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: ReactNode;
}) {
  return (
    <div className="surface-muted rounded-box p-3">
      <div className="text-xs text-base-content/70">{label}</div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
      {hint ? (
        <div className="mt-1 text-xs text-base-content/70">{hint}</div>
      ) : null}
    </div>
  );
}

function speedSeries(points: IInsightsSpeedPoint[]) {
  return points.map((point) => point.charsPerHour);
}

// ─── Reading speed ───────────────────────────────────────────────────────────

function speedHeadline(
  comparison: IInsightsSpeedComparison,
): string {
  if (comparison.changePct === null) {
    return `To compare, you need at least 2 reading logs with characters and time, totaling 30 minutes, in both the last 30 days and around ${comparison.monthsAgo} months ago.`;
  }
  const change = Math.abs(Math.round(comparison.changePct));
  if (change < 3) {
    return `You read at about the same speed as ${comparison.monthsAgo} months ago`;
  }
  return `You read ${change}% ${comparison.changePct > 0 ? "faster" : "slower"} than ${comparison.monthsAgo} months ago`;
}

function ReadingSpeedCard({
  data,
  compareMonths,
  onCompareMonthsChange,
}: {
  data: IInsightsResponse;
  compareMonths: number;
  onCompareMonthsChange: (months: number) => void;
}) {
  const colors = useThemeColors(1);
  const labels = useMonthLabels(data.months);
  const { readingSpeed } = data;
  const typeLabel = (type: string) => {
    return getLogTypeLabel(type) ?? type;
  };
  const cph = (value: number | null | undefined) =>
    value === null || value === undefined
      ? "-"
      : `${numberWithCommas(value)} chars/h`;

  const typeChart: ChartData<"line", (number | Point | null)[]> = {
    labels,
    datasets: [
      {
        label: "All reading",
        data: speedSeries(readingSpeed.overall),
        borderColor: colors.baseContent,
        backgroundColor: colors.baseContent,
        borderDash: [6, 4],
        spanGaps: true,
      },
      ...readingSpeed.byType
        .filter((entry) =>
          entry.points.some((point) => point.charsPerHour !== null),
        )
        .slice(0, 5)
        .map((entry) => ({
          label: typeLabel(entry.type),
          data: speedSeries(entry.points),
          borderColor: getMediaTypeColor(entry.type),
          backgroundColor: getMediaTypeColor(entry.type),
          spanGaps: true,
        })),
    ],
  };

  const difficultyChart: ChartData<"line", (number | Point | null)[]> = {
    labels,
    datasets: readingSpeed.byDifficulty
      .filter((entry) =>
        entry.points.some((point) => point.charsPerHour !== null),
      )
      .map((entry) => ({
        label: `Jiten ${entry.band}-${entry.band + 1}`,
        data: speedSeries(entry.points),
        borderColor: colors[BAND_COLORS[entry.band] ?? "primary"],
        backgroundColor: colors[BAND_COLORS[entry.band] ?? "primary"],
        spanGaps: true,
      })),
  };

  const hasSpeedData = readingSpeed.overall.some(
    (point) => point.charsPerHour !== null,
  );

  return (
    <section className="card surface">
      <div className="card-body gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="card-title sm:mr-auto">
            <Gauge className="h-5 w-5" />
            Reading speed
          </h2>
          <div className="join">
            {COMPARE_MONTHS.map((months) => (
              <button
                key={months}
                type="button"
                className={
                  months === compareMonths
                    ? "join-item btn btn-primary btn-sm"
                    : "join-item btn btn-outline btn-sm"
                }
                onClick={() => onCompareMonthsChange(months)}
              >
                {`${months} ${plural(months, "month", "months")}`}
              </button>
            ))}
          </div>
          <PictureButton title="Reading speed" />
        </div>

        {readingSpeed.comparison.changePct === null ? (
          <div
            role="note"
            className="flex items-start gap-2 text-sm text-base-content/70"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <div>
              <p>{speedHeadline(readingSpeed.comparison)}</p>
              <p className="text-xs text-base-content/70">
                {`Last 30 days: ${readingSpeed.comparison.current ? cph(readingSpeed.comparison.current.charsPerHour) : "not enough data"}. Then: ${readingSpeed.comparison.previous ? cph(readingSpeed.comparison.previous.charsPerHour) : "not enough data"}.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="surface-muted rounded-box p-4">
            <p className="text-lg font-semibold">
              {speedHeadline(readingSpeed.comparison)}
            </p>
            <p className="mt-1 text-sm text-base-content/70">
              {`Last 30 days: ${readingSpeed.comparison.current ? cph(readingSpeed.comparison.current.charsPerHour) : "not enough data"}. Then: ${readingSpeed.comparison.previous ? cph(readingSpeed.comparison.previous.charsPerHour) : "not enough data"}.`}
            </p>
          </div>
        )}

        {readingSpeed.byType.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {readingSpeed.byType.map((entry) => (
              <StatTile
                key={entry.type}
                label={typeLabel(entry.type)}
                value={cph(
                  entry.comparison.current?.charsPerHour ?? entry.charsPerHour,
                )}
                hint={
                  entry.comparison.changePct !== null ? (
                    <span className="flex items-center gap-2">
                      <ChangeBadge value={entry.comparison.changePct} />
                      {`vs ${compareMonths} ${plural(compareMonths, "month", "months")} ago`}
                    </span>
                  ) : undefined
                }
              />
            ))}
          </div>
        )}

        {hasSpeedData ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-2 text-sm font-semibold text-base-content/70">
                By media type
              </h3>
              <LineChart data={typeChart} compact />
            </div>
            <div className="min-w-0">
              <h3 className="mb-2 text-sm font-semibold text-base-content/70">
                By Jiten difficulty
              </h3>
              {difficultyChart.datasets.length ? (
                <LineChart data={difficultyChart} compact />
              ) : (
                <p className="text-sm text-base-content/70">
                  Link logs to works with a Jiten difficulty to see this chart.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-base-content/70">
            Log reading sessions with both characters and time to see your speed.
          </p>
        )}
      </div>
    </section>
  );
}

// ─── Comfort difficulty ──────────────────────────────────────────────────────

function ComfortCard({ data }: { data: IInsightsResponse }) {
  const colors = useThemeColors(1);
  const labels = useMonthLabels(data.months);

  const chartFor = (
    timeline: IInsightsComfortTimeline,
  ): ChartData<"line", (number | Point | null)[]> => ({
    labels,
    datasets: [
      {
        label: "Comfort",
        data: timeline.points.map((point) => point.comfort),
        borderColor: colors.primary,
        backgroundColor: colors.primary,
      },
      {
        label: "Difficulty consumed",
        data: timeline.points.map((point) => point.monthDifficulty),
        borderColor: colors.secondary,
        backgroundColor: colors.secondary,
        borderDash: [6, 4],
        spanGaps: true,
      },
    ],
  });

  return (
    <section className="card surface">
      <div className="card-body gap-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="card-title">
            <Mountain className="h-5 w-5" />
            Comfortable difficulty
          </h2>
          <PictureButton title="Comfortable difficulty" />
        </div>
        <p className="text-sm text-base-content/70">
          The Jiten difficulty that the XP formula uses as your comfort point, at the end of each month.
        </p>
        <div className="grid gap-6 lg:grid-cols-2">
          {data.comfort.map((timeline) => (
            <div key={timeline.category} className="min-w-0 space-y-3">
              <StatTile
                label={timeline.category === "reading" ? "Reading" : "Listening"}
                value={
                  timeline.current
                    ? `Jiten ${timeline.current.comfort.toFixed(2)}`
                    : "-"
                }
                hint={
                  <span className="flex items-center gap-2">
                    <ChangeBadge value={timeline.change} unit="" />
                    {`since ${labels[0]}`}
                  </span>
                }
              />
              <LineChart data={chartFor(timeline)} compact />
            </div>
          ))}
        </div>
        <p className="text-xs text-base-content/70">
          This is a relative challenge estimate from your level and recent difficulty. It does not measure comprehension.
        </p>
      </div>
    </section>
  );
}

function LanguageComparison({ periods }: { periods: PeriodPair }) {
  const statsLanguage = useStatsLanguage();
  const query = useQuery({
    queryKey: ["insights", "compare", periods, statsLanguage],
    queryFn: () => compareInsightPeriodsFn({ ...periods, language: statsLanguage }),
    staleTime: 60_000,
  });

  const rows = (data: IInsightsComparisonResponse): CompareRow[] => [
    {
      key: "xp",
      label: "XP",
      a: numberWithCommas(data.a.xp),
      b: numberWithCommas(data.b.xp),
      change: data.change.xp,
    },
    {
      key: "time",
      label: "Immersion time",
      a: hoursText(data.a.time),
      b: hoursText(data.b.time),
      change: data.change.time,
    },
    {
      key: "reading",
      label: "Reading time",
      a: hoursText(data.a.readingTime),
      b: hoursText(data.b.readingTime),
      change: undefined,
    },
    {
      key: "listening",
      label: "Listening time",
      a: hoursText(data.a.listeningTime),
      b: hoursText(data.b.listeningTime),
      change: undefined,
    },
    {
      key: "chars",
      label: "Characters",
      a: numberWithCommas(data.a.chars),
      b: numberWithCommas(data.b.chars),
      change: data.change.chars,
    },
    {
      key: "days",
      label: "Active days",
      a: `${data.a.activeDays} / ${data.a.days}`,
      b: `${data.b.activeDays} / ${data.b.days}`,
      change: data.change.activeDays,
    },
    {
      key: "speed",
      label: "Reading speed (chars/h)",
      a: data.a.charsPerHour ? numberWithCommas(data.a.charsPerHour) : "-",
      b: data.b.charsPerHour ? numberWithCommas(data.b.charsPerHour) : "-",
      change: data.change.charsPerHour,
    },
    {
      key: "logs",
      label: "Logs",
      a: numberWithCommas(data.a.logs),
      b: numberWithCommas(data.b.logs),
      change: undefined,
    },
    ...(data.a.achievements === null
      ? []
      : [
          {
            key: "achievements",
            label: "Achievements",
            a: String(data.a.achievements),
            b: String(data.b.achievements),
            change: undefined,
          },
        ]),
  ];

  const typeRows = (data: IInsightsComparisonResponse) => {
    const types = Array.from(
      new Set([...data.a.byType, ...data.b.byType].map((entry) => entry.type)),
    );
    return types
      .map((type) => {
        const a = data.a.byType.find((entry) => entry.type === type)?.time ?? 0;
        const b = data.b.byType.find((entry) => entry.type === type)?.time ?? 0;
        const key = getLogTypeLabel(type);
        return { key: type, label: key ?? type, a, b };
      })
      .sort((first, second) => second.a + second.b - (first.a + first.b));
  };

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (query.isError || !query.data) {
    return <p className="text-sm text-error">The comparison could not be loaded. Each period can be at most two years long.</p>;
  }
  return (
    <>
      <CompareTable periods={periods} rows={rows(query.data)} />
      <CompareBars title="Time by media type" rows={typeRows(query.data)} />
    </>
  );
}

// ─── Section ─────────────────────────────────────────────────────────────────

export default function InsightsSection() {
  const [compareMonths, setCompareMonths] = useState<number>(6);
  const statsLanguage = useStatsLanguage();
  const query = useQuery({
    queryKey: ["insights", "overview", compareMonths, statsLanguage],
    queryFn: () => getInsightsFn(compareMonths, statsLanguage),
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
    retry: false,
  });

  return (
    <div className="space-y-6">
      {query.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : query.isError || !query.data ? (
        <div className="alert alert-error">Insights could not be loaded. Try again later.</div>
      ) : (
        <>
          <ReadingSpeedCard
            data={query.data}
            compareMonths={compareMonths}
            onCompareMonthsChange={setCompareMonths}
          />
          <SlowDownCard />
          <ComfortCard data={query.data} />
          <ComparePeriods>
            {(periods) => <LanguageComparison periods={periods} />}
          </ComparePeriods>
          <DigestCard digest={query.data.digest} />
        </>
      )}
    </div>
  );
}
