import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Dumbbell } from 'lucide-react';
import { getStemExercisesFn } from '../../api/stemApi';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { plural } from '../../utils/plural';
import ExerciseList from '../components/ExerciseList';
import StateMark from '../components/StateMark';
import TopicDot from '../components/TopicDot';
import TopicFilter from '../components/TopicFilter';
import { CAUSE_LABELS } from '../labels';
import { mistakeGroups } from '../mistakes';
import { useStemSkills, useStemTopics } from '../queries';
import { stemKeys } from '../queryKeys';
import { pathText } from '../topicTree';
import { WRONG_CAUSES, type StemExercise } from '../types';
import { useAddressFilters } from '../useAddressFilters';

const CAUSES = [
  { value: undefined, label: 'All' },
  ...WRONG_CAUSES.map((cause) => ({ value: cause, label: CAUSE_LABELS[cause] })),
  { value: 'none' as const, label: 'No reason' },
];

/** All exercises with a wrong try, by skill. The filters are the skill and the reason. */
export default function MistakesScreen() {
  const { params, set } = useAddressFilters();
  const { formatDateOnly } = useDateFormatting();
  const topics = useStemTopics();
  const { map } = useStemSkills();
  const topic = params.get('topic');
  const cause = CAUSES.find(({ value }) => value && value === params.get('cause'))?.value;
  const filter = { wrong: true, topic: topic ?? undefined, cause };
  const mistakes = useQuery({ queryKey: stemKeys.exercises(filter), queryFn: () => getStemExercisesFn(filter) });
  const { tree } = topics;

  const failed = [mistakes, topics].find((query) => query.isError && !query.data);
  const isShown = (id: string) => !topic || id === topic || tree.isBelow(id, topic);
  const groups = mistakeGroups(mistakes.data ?? [], isShown);
  const detail = ({ wrongTries, tries, causes, lastDate }: StemExercise) =>
    [
      `${wrongTries} of ${tries} ${plural(tries, 'try', 'tries')} wrong`,
      ...causes.map((other) => CAUSE_LABELS[other]),
      `last: ${formatDateOnly(lastDate)}`,
    ].join(' · ');
  return (
    <div className="space-y-4">
      <Link
        to="/stem/reviews"
        className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
      >
        <ArrowLeft className="h-4 w-4" />
        Reviews
      </Link>
      <h1 className="text-3xl font-bold">Mistakes</h1>
      <div className="flex flex-wrap items-center gap-3">
        <TopicFilter topic={topic} tree={tree} onChange={(id) => set('topic', id)} />
        <div role="group" aria-label="Why it went wrong" className="flex flex-wrap gap-1.5">
          {CAUSES.map(({ value, label }) => (
            <button
              key={label}
              type="button"
              aria-pressed={cause === value}
              className={cause === value ? BTN.actionPrimary : BTN.actionOutline}
              onClick={() => set('cause', value ?? null)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {failed ? (
        <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />
      ) : !mistakes.data || !topics.data ? (
        <PageLoader />
      ) : groups.length ? (
        <div className="space-y-6">
          {groups.map(({ topic: id, exercises, open }) => {
            const name = tree.get(id)?.name ?? '';
            return (
              <section key={id} className="space-y-3" aria-label={name}>
                <div className="flex items-center gap-3">
                  <TopicDot color={tree.color(id)} />
                  <div className="min-w-0 flex-1">
                    <h2 className="flex items-center gap-2 text-lg font-semibold">
                      <Link to={`/stem/topics/${id}`} className="link-hover min-w-0 break-words">
                        {name}
                      </Link>
                      <StateMark skill={map.get(id)} />
                    </h2>
                    <p className="text-xs break-words text-base-content/70">
                      {[...tree.paths(id).map((path) => pathText(path.slice(0, -1))), `${open} of ${exercises.length} still wrong`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <Link to={`/stem/practice?topics=${id}`} className={BTN.action} aria-label={`Practice ${name}`}>
                    <Dumbbell className="h-4 w-4" />
                    Practice
                  </Link>
                </div>
                <ExerciseList exercises={exercises} detail={detail} allLabel={`Show all of ${name} (${exercises.length})`} />
              </section>
            );
          })}
        </div>
      ) : (
        <p className="surface px-4 py-12 text-center text-base-content/70">No mistakes here</p>
      )}
    </div>
  );
}
