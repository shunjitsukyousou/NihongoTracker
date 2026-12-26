import type { ReactNode } from 'react';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { plural } from '../../utils/plural';
import type { PeriodBar } from '../../utils/wrappedPeriod';
import { dayText, hours } from '../../utils/yearText';

/** The user as the card shows them. */
export interface WrappedOwner {
  username: string;
  avatar?: string;
  banner?: string;
}

export function Panel({
  title,
  children,
  className = '',
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`surface-muted flex flex-col gap-3 p-4 ${className}`}>
      {title && (
        <h3 className="text-xs font-semibold uppercase tracking-wide text-base-content/70">
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

export function StatPill({
  label,
  value,
  wrap = false,
}: {
  label: ReactNode;
  value: ReactNode;
  /** Let long values, such as month lists, break onto more lines. */
  wrap?: boolean;
}) {
  return (
    <div className="surface-muted flex shrink-0 items-center justify-between gap-3 px-4 py-3">
      <span className="min-w-0 text-sm text-base-content/70">{label}</span>
      <span
        className={
          wrap
            ? 'min-w-0 text-right font-bold text-primary'
            : 'shrink-0 text-right font-bold whitespace-nowrap text-primary'
        }
      >
        {value}
      </span>
    </div>
  );
}

/** The numbers of a period that both sides have. */
export function PeriodPills({
  level,
  daysActive,
  daysInPeriod,
  month,
  monthsActive,
  longestStreak,
  mostActiveDay,
  streakLabel = 'Longest streak',
}: {
  level: { start: number; end: number };
  daysActive: number;
  daysInPeriod: number;
  month: number | null;
  monthsActive: number;
  longestStreak: number;
  mostActiveDay: string | null;
  streakLabel?: string;
}) {
  return (
    <>
      <StatPill label="Level" value={level.start === level.end ? level.end : `${level.start} → ${level.end}`} />
      <StatPill label="Days active" value={`${daysActive}/${daysInPeriod}`} />
      {month === null && <StatPill label="Months active" value={`${monthsActive}/12`} />}
      <StatPill label={streakLabel} value={`${longestStreak} ${plural(longestStreak, 'day', 'days')}`} />
      <StatPill label="Most active day" value={mostActiveDay ? dayText(mostActiveDay) : '-'} />
    </>
  );
}

/** The frame of a card, with the user and the title at the top. */
export function WrappedFrame({
  owner: { username, avatar, banner },
  title,
  summary,
  pills,
  children,
}: {
  owner: WrappedOwner;
  title: string;
  summary: string;
  /** The column with the small numbers. Without it, the content has the whole width. */
  pills?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="@container card surface overflow-hidden" aria-label={title}>
      <header className="relative">
        {banner && (
          <div className="absolute inset-0">
            <img
              src={banner}
              alt=""
              className="h-full w-full object-cover opacity-60"
            />
            {/* Fade the banner into the card so the text stays readable. */}
            <div className="absolute inset-0 bg-gradient-to-b from-base-100/10 via-base-100/50 to-base-100" />
          </div>
        )}
        <div
          className={
            banner
              ? 'relative flex flex-col gap-4 p-5 pt-16 @3xl:flex-row @3xl:items-end @3xl:justify-between @3xl:p-8 @3xl:pt-24'
              : 'relative flex flex-col gap-4 p-5 @3xl:flex-row @3xl:items-end @3xl:justify-between @3xl:p-8 @3xl:pb-0'
          }
        >
          <div className="flex items-center gap-4">
            <div className="avatar">
              <div className="w-20 rounded-full ring-2 ring-primary ring-offset-2 ring-offset-base-100 @3xl:w-24">
                {avatar ? (
                  <img src={avatar} alt={username} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-base-300 text-2xl font-bold">
                    {username.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold @3xl:text-4xl">
                {username}
              </h2>
              <p className="text-sm text-base-content/70">
                {summary}
              </p>
            </div>
          </div>
          <div className="@3xl:text-right">
            <p className="text-xl font-bold text-primary @3xl:text-3xl">
              {title}
            </p>
            <p className="text-sm font-semibold text-base-content/70">
              nihongotracker.app
            </p>
          </div>
        </div>
      </header>
      {pills ? (
        <div className="grid gap-4 p-5 @3xl:grid-cols-12 @3xl:p-8">
          <div className="flex flex-col gap-2 @3xl:col-span-4 @5xl:col-span-3">{pills}</div>
          <div className="grid gap-4 @3xl:col-span-8 @3xl:grid-cols-2 @5xl:col-span-9 @5xl:grid-cols-3">{children}</div>
        </div>
      ) : (
        <div className="p-5 @3xl:p-8">{children}</div>
      )}
    </article>
  );
}

/** A large number with its name. */
export function BigNumber({ value, label, size }: { value: string; label: string; size: 'main' | 'large' | 'small' }) {
  const className =
    size === 'main'
      ? 'truncate text-3xl font-black text-primary @5xl:text-4xl'
      : size === 'large'
        ? 'truncate text-3xl font-black @5xl:text-4xl'
        : 'truncate text-2xl font-bold';
  return (
    <div>
      <p className={className}>{value}</p>
      <p className="text-xs text-base-content/70">{label}</p>
    </div>
  );
}

interface SplitSide {
  label: string;
  minutes: number;
}

/** A bar with the parts of two sides. */
export function SplitBar({ left, right }: { left: SplitSide; right: SplitSide }) {
  const { formatNumber } = useDateFormatting();
  const total = left.minutes + right.minutes;
  const text = ({ label, minutes }: SplitSide) => `${label} · ${formatNumber(hours(minutes), { maximumFractionDigits: 0 })}h`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-base-300">
        <span className="bg-primary" style={{ width: total ? `${(left.minutes / total) * 100}%` : 0 }} />
        <span className="bg-secondary" style={{ width: total ? `${(right.minutes / total) * 100}%` : 0 }} />
      </div>
      <div className="flex justify-between text-xs text-base-content/70">
        <span>{text(left)}</span>
        <span>{text(right)}</span>
      </div>
    </div>
  );
}

/** The change of the time since the period before. */
export function ChangePanel({
  minutes,
  previous,
  label,
  unit,
}: {
  minutes: number;
  previous: number | null;
  label: string;
  unit: 'year' | 'month';
}) {
  const change = previous ? Math.round(((minutes - previous) / previous) * 100) : null;
  return (
    <Panel title={`Vs. the ${unit} before`} className="@3xl:col-span-2 @5xl:col-span-1">
      <p className={change !== null && change < 0 ? 'text-2xl font-black text-error @3xl:text-3xl' : 'text-2xl font-black text-success @3xl:text-3xl'}>
        {change !== null ? `${change > 0 ? '+' : ''}${change}%` : unit === 'year' ? 'First year' : 'New'}
      </p>
      <p className="text-xs text-base-content/70">{label}</p>
    </Panel>
  );
}

/** A part of the time, such as a media type or a subject. */
export interface TimePart {
  key: string;
  label: string;
  color: string;
}

/** The time of each month of a year, or of each day of a month. */
export function ActivityChart({ bars, parts }: { bars: PeriodBar[]; parts: TimePart[] }) {
  const { formatNumber } = useDateFormatting();
  const width = 600;
  const height = 160;
  const slot = width / bars.length;
  const barWidth = slot * 0.6;
  const max = Math.max(1, ...bars.map((bar) => parts.reduce((sum, { key }) => sum + (bar.parts[key] ?? 0), 0)));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-xs text-base-content/70">
        <span>{formatNumber(hours(max), { maximumFractionDigits: max < 600 ? 1 : 0 })}h</span>
      </div>
      {/* Use color attributes, not classes. The PNG export does not copy class styles into SVG shapes. */}
      <svg viewBox={`0 0 ${width} ${height}`} className="h-36 w-full" preserveAspectRatio="none">
        {bars.map((bar, index) => {
          let top = height;
          return parts
            .filter(({ key }) => bar.parts[key])
            .map(({ key, color }) => {
              const barHeight = (bar.parts[key] / max) * height;
              top -= barHeight;
              return (
                <rect
                  key={`${index}:${key}`}
                  x={index * slot + (slot - barWidth) / 2}
                  y={top}
                  width={barWidth}
                  height={barHeight}
                  fill={color}
                />
              );
            });
        })}
      </svg>
      <div
        className="grid text-xs text-base-content/70"
        style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
      >
        {bars.map(({ label }, index) => (
          <span key={index} className="flex justify-center whitespace-nowrap">
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

const BREAKDOWN_ROWS = 6;

/** The parts with the most time, as one bar and a list. */
export function TimeBreakdown({ rows: all }: { rows: (TimePart & { minutes: number; detail?: string })[] }) {
  const { formatNumber } = useDateFormatting();
  const rows = all.filter((row) => row.minutes > 0).slice(0, BREAKDOWN_ROWS);
  const total = rows.reduce((sum, row) => sum + row.minutes, 0) || 1;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-base-300">
        {rows.map((row) => (
          <span key={row.key} style={{ width: `${(row.minutes / total) * 100}%`, backgroundColor: row.color }} />
        ))}
      </div>
      <ul className="grid gap-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.key} className="flex items-start gap-2">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
            <span className="min-w-0">
              <span className="block truncate">{row.label}</span>
              {row.detail && <span className="block text-xs text-base-content/70">{row.detail}</span>}
            </span>
            <span className="ml-auto text-base-content/70">
              {row.minutes < 60 ? '<1h' : `${formatNumber(hours(row.minutes), { maximumFractionDigits: 0 })}h`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
