import { useDateFormatting } from '../../hooks/useDateFormatting';
import { zonedDayTimeToUtc } from '../../utils/timezone';
import { addDays } from '../studyDays';

/** The day of the next reviews after today. */
export default function NextReviews({ next, today }: { next: { day: string; count: number } | null; today: string }) {
  const { formatDateOnly, timezone } = useDateFormatting();
  // A saved answer of the phone can name a day that is over.
  if (!next || next.day <= today) return null;
  const day =
    next.day === addDays(today, 1) ? 'tomorrow' : `on ${formatDateOnly(zonedDayTimeToUtc(next.day, '12:00', timezone))}`;
  return (
    <p className="text-sm text-base-content/70">
      Next: {next.count} {day}
    </p>
  );
}
