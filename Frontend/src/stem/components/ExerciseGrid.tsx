import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { getStemExercisesFn } from '../../api/stemApi';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { exerciseName } from '../labels';
import { stemKeys } from '../queryKeys';
import type { StemExercise, StemResourceDetail } from '../types';

/** A longer list shows only the numbers that have a try. */
const MAX_CELLS = 300;

/** The numbers of a resource, one grid for each section, in the color of the last result. */
export default function ExerciseGrid({ resource }: { resource: StemResourceDetail }) {
  const filter = { resource: resource._id };
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: stemKeys.exercises(filter),
    queryFn: () => getStemExercisesFn(filter),
  });
  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <PageLoader />
    );
  if (!data.length)
    return <p className="surface px-4 py-12 text-center text-base-content/70">No exercises yet</p>;

  const of = (section: string | null) =>
    data.filter((exercise) => exercise.where.sectionId === section);
  const known = resource.sections.map((section) => section._id);
  const deleted = [...new Set(data.map((exercise) => exercise.where.sectionId))].filter(
    (id): id is string => Boolean(id) && !known.includes(id!),
  );
  const groups = [
    ...resource.sections.map((section) => ({
      id: section._id,
      name: section.name,
      count: section.exercises.count ?? 0,
      exercises: of(section._id),
    })),
    ...deleted.map((id) => ({
      id,
      name: `${of(id)[0].sectionName ?? 'Section'} (deleted)`,
      count: 0,
      exercises: of(id),
    })),
    {
      id: 'none',
      name: known.length || deleted.length ? 'No section' : 'All exercises',
      count: 0,
      exercises: of(null),
    },
  ].filter((group) => group.exercises.length);

  return (
    <div className="space-y-4">
      {groups.map(({ id, name, count, exercises }) => {
        const tried = new Map(exercises.map((exercise) => [exercise.where.number, exercise]));
        const numbers = exercises.flatMap((exercise) => exercise.where.number ?? []);
        const last = Math.max(count, ...numbers);
        const cells =
          last <= MAX_CELLS
            ? Array.from({ length: last }, (_, index) => index + 1)
            : [...numbers].sort((a, b) => a - b);
        return (
          <section key={id} className="surface p-4" aria-label={name}>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 className="font-semibold break-words">{name}</h3>
              <span className="shrink-0 text-sm text-base-content/70 tabular-nums">
                {exercises.length} of {Math.max(last, exercises.length)}
              </span>
            </div>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5">
              {cells.map((number) => {
                const exercise = tried.get(number);
                return (
                  <li key={number}>
                    {exercise ? (
                      <Cell exercise={exercise} />
                    ) : (
                      <span
                        className="flex h-11 items-center justify-center rounded-field border border-dashed border-base-300 text-sm text-base-content/70 tabular-nums"
                        aria-label={`Exercise ${number}: no try`}
                        role="img"
                      >
                        {number}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Cell({ exercise }: { exercise: StemExercise }) {
  const right = exercise.lastResult === 'right';
  const label = [
    `${exerciseName(exercise.where)}: ${exercise.lastResult}`,
    exercise.unsure && 'unsure',
    exercise.retired && 'retired',
  ];
  return (
    <Link
      to={`/stem/exercises/${exercise._id}`}
      aria-label={label.filter(Boolean).join(', ')}
      className={
        right
          ? 'relative flex h-11 items-center justify-center rounded-field bg-success/20 text-sm font-medium tabular-nums hover:bg-success/35'
          : 'relative flex h-11 items-center justify-center rounded-field bg-error/20 text-sm font-medium tabular-nums hover:bg-error/35'
      }
    >
      {exercise.where.number}
      {!right && <X className="absolute top-0.5 right-0.5 h-3 w-3 text-error" aria-hidden="true" />}
      {exercise.unsure && (
        <span className="absolute top-0 left-1 text-xs font-bold" aria-hidden="true">
          ?
        </span>
      )}
      {exercise.retired && (
        <span
          className="absolute inset-x-2 bottom-1 h-0.5 rounded-full bg-base-content/60"
          aria-hidden="true"
        />
      )}
    </Link>
  );
}
