import type { StudyWrapped } from '../../api/studyApi';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { useThemeColors } from '../../hooks/useThemeColors';
import { TopResources, TopTopics } from '../../stem/components/WrappedLists';
import type { StemWrapped } from '../../stem/types';
import { useYearSubjects } from '../../stem/useYearSubjects';
import type { IWrappedStats } from '../../types';
import { getLogTypeLabel } from '../../utils/logTypes';
import { numberText } from '../../utils/numberText';
import { periodBars, periodText, periodTitle, periodUnit } from '../../utils/wrappedPeriod';
import { hours } from '../../utils/yearText';
import { TopMedia } from './TopMedia';
import {
  BigNumber,
  ActivityChart,
  ChangePanel,
  Panel,
  SplitBar,
  StatPill,
  TimeBreakdown,
  WrappedFrame,
  PeriodPills,
  type WrappedOwner,
} from './WrappedParts';

const TOP = 3;

/** The year or the month of both sides together. */
export default function BothWrappedCard({
  stats,
  languages,
  stem,
  owner,
  blurAdult,
}: {
  stats: StudyWrapped;
  languages: IWrappedStats;
  stem: StemWrapped;
  owner: WrappedOwner;
  blurAdult: boolean;
}) {
  const { primary, secondary } = useThemeColors(1);
  const subjects = useYearSubjects(stem);
  const minutes = stats.minutes.languages + stats.minutes.stem;
  const unit = periodUnit(stats);
  const hoursText = numberText(Math.round(hours(minutes)));
  const titles = [...languages.topWatched, ...languages.topRead].sort((a, b) => b.time - a.time).slice(0, TOP);
  const types = languages.byType.map(({ type, time }) => ({
    key: `type:${type}`,
    label: getLogTypeLabel(type) ?? type,
    color: getMediaTypeColor(type),
    minutes: time,
  }));
  const parts = [...types, ...subjects].sort((a, b) => b.minutes - a.minutes);

  return (
    <WrappedFrame
      owner={owner}
      title={periodTitle(stats)}
      summary={`${hoursText} hours of study in ${periodText(stats)}`}
      pills={
        <>
          <PeriodPills {...stats} mostActiveDay={stats.mostActiveDay?.date ?? null} streakLabel="Longest streak of both" />
          <StatPill label="Days with both" value={numberText(stats.daysWithBoth)} />
          <StatPill label="Logs" value={numberText(languages.totals.logs + stem.totals.logs)} />
          <StatPill label="Titles completed" value={numberText(languages.completed.total)} />
          <StatPill label="Resources finished" value={numberText(stem.finished.length)} />
          {languages.achievementsUnlocked !== null && (
            <StatPill label="Achievements" value={numberText(languages.achievementsUnlocked)} />
          )}
        </>
      }
    >
      <Panel title="All study" className="@3xl:col-span-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 *:min-w-0">
          <BigNumber size="main" label="Hours" value={hoursText} />
          <BigNumber size="large" label="XP" value={numberText(stats.xp.languages + stats.xp.stem)} />
          <BigNumber size="small" label="Characters" value={numberText(languages.totals.chars)} />
          <BigNumber size="small" label="New exercises" value={numberText(stem.totals.exercises)} />
        </div>
        <SplitBar
          left={{ label: 'Languages', minutes: stats.minutes.languages }}
          right={{ label: 'STEM', minutes: stats.minutes.stem }}
        />
      </Panel>
      <ChangePanel unit={unit} minutes={minutes} previous={stats.previousMinutes} label="Change in study hours" />

      <TopMedia title="Top titles" items={titles} blurAdult={blurAdult} empty={`No titles this ${unit}.`} />
      <Panel title="Top resources">
        <TopResources resources={stem.resources.slice(0, TOP)} unit={unit} />
      </Panel>
      <Panel title="Top topics" className="@3xl:col-span-2 @5xl:col-span-1">
        <TopTopics topics={stem.topics.slice(0, TOP)} unit={unit} />
      </Panel>

      <Panel title={unit === 'year' ? 'Monthly activity' : 'Daily activity'} className="@3xl:col-span-2">
        <ActivityChart
          bars={periodBars(
            stats,
            stats.monthly.map((sides) => ({ ...sides })),
            stats.daily.map((sides) => ({ ...sides })),
          )}
          parts={[
            { key: 'languages', label: 'Languages', color: primary },
            { key: 'stem', label: 'STEM', color: secondary },
          ]}
        />
      </Panel>
      <Panel title="Most time" className="@3xl:col-span-2 @5xl:col-span-1">
        <TimeBreakdown rows={parts} />
      </Panel>
    </WrappedFrame>
  );
}
