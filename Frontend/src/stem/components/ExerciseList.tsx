import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleHelp } from 'lucide-react';
import Button from '../../components/ui/Button';
import MathText from '../../components/ui/MathText';
import { exerciseName, exercisePlace } from '../labels';
import type { StemExercise } from '../types';
import ResultMark from './ResultMark';

/** The exercises that show before a press on "Show all". */
const SHOWN = 10;

interface ExerciseListProps {
  exercises: StemExercise[];
  /** Such as "Show all: Chain rule", when the page has more than one list. */
  allLabel?: string;
  /** A second line below the place of an exercise. */
  detail?: (exercise: StemExercise) => string;
}

/** Exercises with their last result. A press opens the page of one. */
export default function ExerciseList({ exercises, allLabel, detail }: ExerciseListProps) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? exercises : exercises.slice(0, SHOWN);
  return (
    <>
      <ul className="surface divide-y divide-base-300">
        {shown.map((exercise) => (
          <li key={exercise._id} className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-base-200/60">
            <ResultMark result={exercise.lastResult} />
            <div className="min-w-0 flex-1">
              <Link
                to={`/stem/exercises/${exercise._id}`}
                className="text-sm font-medium break-words after:absolute after:inset-0"
              >
                <MathText text={exerciseName(exercise.where)} />
              </Link>
              <p className="truncate text-xs text-base-content/70">{exercisePlace(exercise)}</p>
              {detail && <p className="text-xs text-base-content/70">{detail(exercise)}</p>}
            </div>
            {exercise.unsure && (
              <CircleHelp className="h-4 w-4 shrink-0 text-warning" role="img" aria-label="Unsure" />
            )}
            {exercise.difficulty && (
              <span className="shrink-0 text-xs text-base-content/70">Difficulty {exercise.difficulty}</span>
            )}
          </li>
        ))}
      </ul>
      {shown.length < exercises.length && (
        <Button size="sm" aria-label={allLabel} onClick={() => setShowAll(true)}>
          Show all ({exercises.length})
        </Button>
      )}
    </>
  );
}
