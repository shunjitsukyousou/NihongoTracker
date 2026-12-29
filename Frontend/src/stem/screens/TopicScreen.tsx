import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CircleHelp, ListChecks, Pencil } from 'lucide-react';
import { getStemExercisesFn, getStemTopicFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import LevelProgress from '../../components/LevelProgress';
import { useLevels } from '../../hooks/useLevels';
import KnownButton from '../components/KnownButton';
import NumberList from '../components/NumberList';
import ResourceCover from '../components/ResourceCover';
import ResultMark from '../components/ResultMark';
import SkillLinks from '../components/SkillLinks';
import StateMark from '../components/StateMark';
import StemLogList from '../components/StemLogList';
import TargetButton from '../components/TargetButton';
import TopicDot from '../components/TopicDot';
import { accuracyText, exerciseName, exercisePlace, KIND_LABELS, minutesText } from '../labels';
import { stemKeys } from '../queryKeys';
import { useStemSkills, useStemTopics } from '../queries';
import type { SkillMap } from '../skillMap';
import { STATE_LABELS, stateReason } from '../skillState';
import { pathText, type TopicTree } from '../topicTree';
import type { StemExercise, StemTopicDetail } from '../types';
import { useTopicActions } from '../useTopicActions';

/** The exercises that show before a press on "Show all". */
const SHOWN_EXERCISES = 10;

export default function TopicScreen() {
  const { id = '' } = useParams();
  const topics = useStemTopics();
  const detail = useQuery({ queryKey: stemKeys.topic(id), queryFn: () => getStemTopicFn(id) });
  const skills = useStemSkills();
  const failed = [detail, topics, skills].find((query) => query.isError && !query.data);
  if (failed)
    return (
      <QueryError
        error={failed.error}
        onRetry={() => void failed.refetch()}
        retrying={failed.isFetching}
      />
    );
  if (!detail.data || !topics.data || !skills.data) return <PageLoader />;
  return <Topic key={id} topic={detail.data} tree={topics.tree} map={skills.map} />;
}

function Topic({ topic, tree, map }: { topic: StemTopicDetail; tree: TopicTree; map: SkillMap }) {
  const navigate = useNavigate();
  const { actionsOf, dialogs } = useTopicActions({
    onMerged: (into) => navigate(`/stem/topics/${into}`, { replace: true }),
    onDeleted: ({ parents }) =>
      navigate(parents[0] ? `/stem/topics/${parents[0]}` : '/stem/topics', { replace: true }),
  });
  const below = tree.below(topic._id).filter((other) => !other.archived);
  const { _id: id, exercises } = topic;
  const skill = map.get(id);
  const hasSkills = below.some((other) => map.get(other._id));
  const reason = skill && stateReason(skill);
  const { data: levels } = useLevels();
  const level = levels?.stem.topics[id];
  return (
    <div className="space-y-6">
      <Link
        to="/stem/topics"
        className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
      >
        <ArrowLeft className="h-4 w-4" />
        Topics
      </Link>
      <header className="surface space-y-4 p-4 sm:p-6">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {topic.parents.length > 0 &&
              tree.paths(id).map((path) => (
                <p key={path.join('/')} className="text-sm break-words text-base-content/70">
                  {pathText(path.slice(0, -1))}
                </p>
              ))}
            <h1 className="flex items-center gap-2.5 text-xl font-bold sm:text-2xl">
              <TopicDot color={tree.color(id)} />
              <span className="min-w-0 break-words">{topic.name}</span>
              {topic.archived && <span className="badge badge-sm shrink-0">Archived</span>}
            </h1>
          </div>
          <Link to={`/stem/log?topic=${id}`} className={BTN.actionPrimary}>
            <Pencil className="h-4 w-4" />
            Log
          </Link>
          <ActionMenu label="Options for the topic" actions={actionsOf(topic)} />
        </div>
        {skill && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <StateMark skill={skill} />
            <span className="font-medium">{STATE_LABELS[skill.state]}</span>
            {reason && <span className="text-base-content/70">{reason}</span>}
          </p>
        )}
        {(skill || hasSkills) && (
          <div className="flex flex-wrap items-center gap-2">
            <TargetButton id={id} />
            {skill && <KnownButton id={id} tree={tree} map={map} />}
          </div>
        )}
        {level && <LevelProgress title="Progress" node={level} />}
        <NumberList
          numbers={[
            { label: 'Time', value: minutesText(topic.minutes) },
            { label: 'Exercises', value: String(exercises.tried) },
            { label: 'Right first try', value: accuracyText(exercises) ?? '-' },
            { label: 'Logs', value: String(topic.logs) },
          ]}
        />
      </header>

      {skill && <SkillLinks topic={topic} tree={tree} map={map} />}

      {below.length > 0 && (
        <section className="space-y-3" aria-labelledby="stem-below">
          <div className="flex items-center justify-between gap-2">
            <h2 id="stem-below" className="text-xl font-semibold">
              Topics below
            </h2>
            {hasSkills && (
              <Link to={`/stem/topics/${id}/known`} className={BTN.action}>
                <ListChecks className="h-4 w-4" />
                Mark what you know
              </Link>
            )}
          </div>
          <ul className="surface divide-y divide-base-300">
            {below.map((other) => (
              <li
                key={other._id}
                className="relative flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-base-200/60 sm:flex-nowrap"
              >
                <TopicDot color={tree.color(other._id)} />
                <Link
                  to={`/stem/topics/${other._id}`}
                  className="min-w-0 flex-1 text-sm font-medium break-words after:absolute after:inset-0"
                >
                  {other.name}
                </Link>
                <span className="w-full text-xs text-base-content/70 tabular-nums empty:hidden sm:w-auto sm:text-right">
                  {[
                    other.minutes ? minutesText(other.minutes) : null,
                    other.exercises.tried ? `${other.exercises.tried} exercises` : null,
                    other.exercises.tried ? `${accuracyText(other.exercises)} right` : null,
                    levels?.stem.topics[other._id] && `level ${levels.stem.topics[other._id].level}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <StateMark skill={map.get(other._id)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {topic.resources.length > 0 && (
        <section className="space-y-3" aria-labelledby="stem-topic-resources">
          <h2 id="stem-topic-resources" className="text-xl font-semibold">
            Resources
          </h2>
          <ul className="surface divide-y divide-base-300">
            {topic.resources.map(({ resource, whole, sections }) => (
              <li
                key={resource._id}
                className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-base-200/60"
              >
                <ResourceCover kind={resource.kind} image={resource.image} className="h-14 w-10" />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/stem/resources/${resource._id}`}
                    className="text-sm font-medium break-words after:absolute after:inset-0"
                  >
                    {resource.title}
                  </Link>
                  <p className="text-xs break-words text-base-content/70">
                    {sections.length && !whole
                      ? sections.map((section) => section.name).join(', ')
                      : KIND_LABELS[resource.kind]}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {exercises.tried > 0 && <TopicExercises id={id} />}

      <section className="space-y-3" aria-labelledby="stem-topic-logs">
        <h2 id="stem-topic-logs" className="text-xl font-semibold">
          Logs
        </h2>
        <StemLogList filter={{ topic: id }} />
      </section>
      {dialogs}
    </div>
  );
}

/** Wrong exercises first, then unsure ones, each with the newest try first. */
function sortByNeed(exercises: StemExercise[]) {
  const need = (exercise: StemExercise) =>
    exercise.lastResult === 'wrong' ? 0 : exercise.unsure ? 1 : 2;
  return [...exercises].sort((a, b) => need(a) - need(b) || b.lastDate.localeCompare(a.lastDate));
}

function TopicExercises({ id }: { id: string }) {
  const [showAll, setShowAll] = useState(false);
  const filter = { topic: id };
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: stemKeys.exercises(filter),
    queryFn: () => getStemExercisesFn(filter),
  });
  const sorted = sortByNeed(data ?? []);
  const shown = showAll ? sorted : sorted.slice(0, SHOWN_EXERCISES);
  return (
    <section className="space-y-3" aria-labelledby="stem-topic-exercises">
      <h2 id="stem-topic-exercises" className="text-xl font-semibold">
        Exercises
      </h2>
      {!data &&
        (isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <PageLoader />
        ))}
      {data && (
        <ul className="surface divide-y divide-base-300">
          {shown.map((exercise) => (
            <li
              key={exercise._id}
              className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-base-200/60"
            >
              <ResultMark result={exercise.lastResult} />
              <div className="min-w-0 flex-1">
                <Link
                  to={`/stem/exercises/${exercise._id}`}
                  className="text-sm font-medium break-words after:absolute after:inset-0"
                >
                  {exerciseName(exercise.where)}
                </Link>
                <p className="truncate text-xs text-base-content/70">{exercisePlace(exercise)}</p>
              </div>
              {exercise.unsure && (
                <CircleHelp
                  className="h-4 w-4 shrink-0 text-warning"
                  role="img"
                  aria-label="Unsure"
                />
              )}
              {exercise.difficulty && (
                <span className="shrink-0 text-xs text-base-content/70">
                  Difficulty {exercise.difficulty}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {shown.length < sorted.length && (
        <Button size="sm" onClick={() => setShowAll(true)}>
          Show all ({sorted.length})
        </Button>
      )}
    </section>
  );
}
