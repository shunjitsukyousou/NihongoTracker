import {
  BigNumber,
  ActivityChart,
  ChangePanel,
  Panel,
  StatPill,
  TimeBreakdown,
  WrappedFrame,
  PeriodPills,
  type WrappedOwner,
} from '../../components/wrapped/WrappedParts';
import { numberText } from '../../utils/numberText';
import { periodBars, periodText, periodTitle, periodUnit } from '../../utils/wrappedPeriod';
import { hours } from '../../utils/yearText';
import { accuracyText, exerciseName, exercisePlace } from '../labels';
import type { StemWrapped } from '../types';
import { useYearSubjects } from '../useYearSubjects';
import { EmptyPeriod, TopResources, TopTopics } from './WrappedLists';

const partText = (right: number, tried: number) => accuracyText({ right, tried }) ?? '-';

/** The year or the month of STEM. */
export default function StemWrappedCard({ stats, owner }: { stats: StemWrapped; owner: WrappedOwner }) {
  const { totals, hardest, finished } = stats;
  const unit = periodUnit(stats);
  const hoursText = numberText(Math.round(hours(totals.minutes)));
  const subjects = useYearSubjects(stats);

  return (
    <WrappedFrame
      owner={owner}
      title={`STEM ${periodTitle(stats)}`}
      summary={`${hoursText} hours of study in ${periodText(stats)}`}
      pills={
        <>
          <PeriodPills {...stats} mostActiveDay={stats.mostActiveDay?.day ?? null} />
          <StatPill label="Logs" value={numberText(totals.logs)} />
          <StatPill label="Reviews" value={numberText(totals.reviews)} />
          <StatPill label="Right in reviews" value={partText(totals.reviewsRight, totals.reviews)} />
          <StatPill label="Sections done" value={numberText(stats.sectionsDone)} />
          <StatPill label="Resources finished" value={numberText(finished.length)} />
        </>
      }
    >
      <Panel title="Study" className="@3xl:col-span-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 *:min-w-0">
          <BigNumber size="main" label="Hours" value={hoursText} />
          <BigNumber size="large" label="XP" value={numberText(Math.round(totals.xp))} />
          <BigNumber size="small" label="New exercises" value={numberText(totals.exercises)} />
          <BigNumber size="small" label="Right first try" value={partText(totals.right, totals.exercises)} />
        </div>
      </Panel>
      <ChangePanel unit={unit} minutes={totals.minutes} previous={stats.previousMinutes} label="Change in study hours" />

      <Panel title="Top topics">
        <TopTopics topics={stats.topics} unit={unit} />
      </Panel>
      <Panel title="Top resources">
        <TopResources resources={stats.resources} unit={unit} />
      </Panel>
      <Panel title="Hardest exercise" className="@3xl:col-span-2 @5xl:col-span-1">
        {hardest ? (
          <div>
            <p className="text-xl font-bold break-words">{exerciseName(hardest.exercise.where)}</p>
            <p className="text-sm break-words text-base-content/80">{exercisePlace(hardest.exercise)}</p>
            <p className="mt-1 text-xs text-base-content/70">Wrong {hardest.wrong} times</p>
          </div>
        ) : (
          <EmptyPeriod>No exercise was wrong twice.</EmptyPeriod>
        )}
      </Panel>

      <Panel title={unit === 'year' ? 'Monthly activity by subject' : 'Daily activity by subject'} className="@3xl:col-span-2">
        <ActivityChart
          bars={periodBars(
            stats,
            stats.monthly.map((month) => month.subjects),
            stats.daily.map((day) => day.subjects),
          )}
          parts={subjects}
        />
      </Panel>
      <Panel title="Subjects" className="@3xl:col-span-2 @5xl:col-span-1">
        {totals.minutes > 0 ? <TimeBreakdown rows={subjects} /> : <EmptyPeriod>{`No time this ${unit}.`}</EmptyPeriod>}
      </Panel>
      {finished.length > 0 && (
        <Panel title="Finished" className="@3xl:col-span-2 @5xl:col-span-3">
          <ul className="flex flex-wrap gap-2">
            {finished.map(({ _id: id, title }) => (
              <li key={id} className="rounded-field bg-base-300/60 px-3 py-1 text-sm">
                {title}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </WrappedFrame>
  );
}
