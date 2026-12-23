import {
  BigNumber,
  LastYearPanel,
  MonthlyChart,
  Panel,
  StatPill,
  TimeBreakdown,
  WrappedFrame,
  YearPills,
  type WrappedOwner,
} from '../../components/wrapped/WrappedParts';
import { useThemeColors } from '../../hooks/useThemeColors';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { hours } from '../../utils/yearText';
import { accuracyText, exerciseName, exercisePlace, minutesText } from '../labels';
import { useStemResources, useStemTopics } from '../queries';
import type { StemWrapped } from '../types';
import ResourceCover from './ResourceCover';
import TopicDot from './TopicDot';

const partText = (right: number, tried: number) => accuracyText({ right, tried }) ?? '-';
const exercisesText = (count: number) => `${numberText(count)} new ${plural(count, 'exercise', 'exercises')}`;

function Empty({ children }: { children: string }) {
  return <p className="py-6 text-center text-sm text-base-content/70">{children}</p>;
}

/** The year of STEM. */
export default function StemWrappedCard({ stats, owner }: { stats: StemWrapped; owner: WrappedOwner }) {
  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const { primary } = useThemeColors(1);
  const { totals, hardest, finished } = stats;
  const hoursText = numberText(Math.round(hours(totals.minutes)));
  const subjects = tree
    .below(null)
    .map(({ _id: key, name: label }) => ({
      key,
      label,
      color: tree.color(key) ?? primary,
      minutes: stats.monthly.reduce((sum, month) => sum + (month.subjects[key] ?? 0), 0),
    }))
    .sort((a, b) => b.minutes - a.minutes);

  return (
    <WrappedFrame
      owner={owner}
      title={`STEM Wrapped ${stats.year}`}
      summary={`${hoursText} hours of study in ${stats.year}`}
      pills={
        <>
          <YearPills {...stats} mostActiveDay={stats.mostActiveDay?.day ?? null} />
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
      <LastYearPanel minutes={totals.minutes} previous={stats.previousMinutes} label="Change in study hours" />

      <Panel title="Top topics">
        {stats.topics.length ? (
          <ol className="grid gap-3 text-sm">
            {stats.topics.map((topic) => (
              <li key={topic._id} className="flex items-start gap-2">
                <span className="mt-1.5 flex">
                  <TopicDot color={tree.color(topic._id)} />
                </span>
                <span className="min-w-0">
                  <span className="block break-words font-medium">{tree.get(topic._id)?.name}</span>
                  <span className="block text-xs text-base-content/70">
                    {[topic.minutes > 0 && minutesText(topic.minutes), topic.exercises > 0 && exercisesText(topic.exercises)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>No topics this year.</Empty>
        )}
      </Panel>
      <Panel title="Top resources">
        {stats.resources.length ? (
          <ol className="grid gap-3 text-sm">
            {stats.resources.map(({ _id: id, title, minutes, exercises }) => {
              const resource = resources.find((other) => other._id === id);
              return (
                <li key={id} className="flex items-center gap-3">
                  <ResourceCover kind={resource?.kind ?? 'other'} image={resource?.image ?? null} className="h-12 w-9" />
                  <span className="min-w-0">
                    <span className="line-clamp-2 font-medium">{title}</span>
                    <span className="block text-xs text-base-content/70">
                      {[minutes > 0 && minutesText(minutes), exercises > 0 && exercisesText(exercises)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <Empty>No resources this year.</Empty>
        )}
      </Panel>
      <Panel title="Hardest exercise" className="@3xl:col-span-2 @5xl:col-span-1">
        {hardest ? (
          <div>
            <p className="text-xl font-bold break-words">{exerciseName(hardest.exercise.where)}</p>
            <p className="text-sm break-words text-base-content/80">{exercisePlace(hardest.exercise)}</p>
            <p className="mt-1 text-xs text-base-content/70">Wrong {hardest.wrong} times</p>
          </div>
        ) : (
          <Empty>No exercise was wrong twice.</Empty>
        )}
      </Panel>

      <Panel title="Monthly activity by subject" className="@3xl:col-span-2">
        <MonthlyChart months={stats.monthly.map((month) => month.subjects)} parts={subjects} />
      </Panel>
      <Panel title="Subjects" className="@3xl:col-span-2 @5xl:col-span-1">
        {totals.minutes > 0 ? <TimeBreakdown rows={subjects} /> : <Empty>No time this year.</Empty>}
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
