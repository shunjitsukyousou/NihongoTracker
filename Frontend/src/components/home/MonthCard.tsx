import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getDashboardHoursFn } from '../../api/trackerApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useStudy } from '../../hooks/useStudy';
import { useStatsLanguage } from '../../store/statsLanguage';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { parseDateValue } from '../../utils/dateInput';
import { periodRange, previousRange, sharedMinutes, sideMinutes } from '../../utils/period';
import { hoursText } from '../../utils/statsText';
import { getLocale } from '../../utils/timezone';
import QueryError from '../ui/QueryError';
import HomeSection from './HomeSection';

interface Row {
  name: string;
  now: number;
  before: number;
  color: 'bg-primary' | 'bg-accent';
}

function Change({ now, before }: Pick<Row, 'now' | 'before'>) {
  if (!before) return <span className="text-base-content/70">{now ? 'New' : ''}</span>;
  const change = Math.round((now / before - 1) * 100);
  if (!change) return <span className="text-base-content/70">0%</span>;
  return <span className={change > 0 ? 'text-success' : 'text-error'}>{`${change > 0 ? '+' : '−'}${Math.abs(change)}%`}</span>;
}

/** The time of this month, compared with the same days of the last month. */
export default function MonthCard() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const language = useStatsLanguage();
  const study = useStudy();
  const hours = useQuery({
    queryKey: ['logsHero', username, language],
    queryFn: () => getDashboardHoursFn(username, language),
    // Logs can arrive from the other computers through the sync, so read again after a minute.
    staleTime: 60_000,
    enabled: scope !== 'stem',
  });
  const failed = [study, hours].find((query) => query.isError && !query.data);
  const today = study.data?.today;
  const title = today ? parseDateValue(today)!.toLocaleDateString(getLocale(), { month: 'long' }) : 'This month';

  const content = () => {
    if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
    if (!study.data || (scope !== 'stem' && !hours.data)) return <div className="skeleton h-52 rounded-box" />;
    const month = periodRange('month', study.data.today, 1);
    const rows: Row[] = [];
    let total = 0;
    if (scope !== 'stem' && hours.data) {
      const { currentMonth, previousMonth } = hours.data;
      total += currentMonth.totalTime;
      rows.push(
        { name: 'Reading', now: currentMonth.readingTime, before: previousMonth.readingTime, color: 'bg-primary' },
        { name: 'Listening', now: currentMonth.listeningTime, before: previousMonth.listeningTime, color: 'bg-primary' }
      );
      const { anki, quiz, other } = MEDIA_TYPE_LABELS;
      const more: Row[] = [
        { name: anki, now: currentMonth.ankiTime, before: previousMonth.ankiTime, color: 'bg-primary' },
        { name: quiz, now: currentMonth.quizTime, before: previousMonth.quizTime, color: 'bg-primary' },
        { name: other, now: currentMonth.otherTime, before: previousMonth.otherTime, color: 'bg-primary' },
      ];
      rows.push(...more.filter(({ now, before }) => now || before));
    }
    if (scope === 'languages') {
      const [now, before] = [month, previousRange('month', month)!].map((range) => sharedMinutes(study.data.days, range, language));
      total += now;
      if (now || before) rows.push({ name: 'STEM', now, before, color: 'bg-accent' });
    } else {
      const now = sideMinutes(study.data.days, month).stem;
      total += now;
      rows.push({ name: 'STEM', now, before: sideMinutes(study.data.days, previousRange('month', month)!).stem, color: 'bg-accent' });
    }
    const most = Math.max(1, ...rows.map(({ now }) => now));
    return (
      <div className="surface space-y-4 p-4 sm:p-5">
        <p className="text-2xl font-bold tabular-nums">{hoursText(total)}</p>
        <ul className="space-y-3">
          {rows.map(({ name, now, before, color }) => (
            <li key={name} className="grid grid-cols-[1fr_auto_4rem] gap-x-3 gap-y-1.5 text-sm tabular-nums">
              <span>{name}</span>
              <span className="font-semibold">{hoursText(now)}</span>
              <span className="text-right">
                <Change now={now} before={before} />
              </span>
              <div className="col-span-3 h-1.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${(now / most) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-base-content/70">Compared with the same days of last month</p>
      </div>
    );
  };

  return (
    <HomeSection
      title={title}
      action={
        <Link to={scope === 'stem' ? '/stem/stats' : `/user/${username}/stats`} className="link-hover text-sm text-base-content/70">
          Statistics
        </Link>
      }
    >
      {content()}
    </HomeSection>
  );
}
