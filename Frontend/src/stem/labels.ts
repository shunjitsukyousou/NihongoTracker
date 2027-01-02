import type {
  AttemptSource,
  ExercisePlace,
  LengthUnit,
  Rating,
  ResourceKind,
  ResourceStatus,
  SectionStatus,
  WrongCause,
} from './types';

export const KIND_LABELS: Record<ResourceKind, string> = {
  textbook: 'Textbook',
  course: 'Course',
  'lecture-series': 'Lecture series',
  'problem-set': 'Problem set',
  'past-exam': 'Past exam',
  video: 'Video',
  paper: 'Paper',
  quiz: 'Quiz',
  other: 'Other',
};

export const STATUS_LABELS: Record<ResourceStatus, string> = {
  planned: 'Planned',
  active: 'Active',
  paused: 'Paused',
  finished: 'Finished',
  dropped: 'Dropped',
};

export const SECTION_STATUS_LABELS: Record<SectionStatus, string> = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  done: 'Done',
};

export const UNIT_LABELS: Record<LengthUnit, string> = {
  pages: 'pages',
  lectures: 'lectures',
  videos: 'videos',
  problems: 'problems',
};

/** The XP multiplier of each level of a resource. */
export const LEVEL_LABELS: Record<Rating, string> = {
  1: '×0.5',
  2: '×0.75',
  3: '×1',
  4: '×1.5',
  5: '×2',
};

export const LEVELS: Rating[] = [1, 2, 3, 4, 5];

/** Such as "1 h 25 min". */
export function minutesText(minutes: number): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** The part of the exercises that were right on the first try. Null without exercises. */
export function accuracyText(counts: { tried: number; right: number }): string | null {
  return counts.tried ? `${Math.round((counts.right / counts.tried) * 100)}%` : null;
}

/** The part of a total, such as "75%", or a dash without a total. */
export const partText = (part: number, all: number) => accuracyText({ tried: all, right: part }) ?? '-';

/** Such as "4 min" or "1 min 15 s". */
export function secondsText(seconds: number): string {
  const [minutes, rest] = [Math.floor(seconds / 60), seconds % 60];
  if (!minutes) return `${rest} s`;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

/** The XP of one try. A multiplier can give a part of a point. */
export const xpText = (xp: number) => `${Number(xp.toFixed(2))} XP`;

export const CAUSE_LABELS: Record<WrongCause, string> = {
  concept: 'Concept',
  calculation: 'Calculation',
  misread: 'Misread',
};

export const SOURCE_LABELS: Record<AttemptSource, string> = {
  first: 'First try',
  redo: 'Done again',
  review: 'Review',
};

/** The number of an exercise, or its text. */
export function exerciseName({ number, text }: ExercisePlace): string {
  return number === null ? text || 'Exercise without a place' : `Exercise ${number}`;
}

/** The resource and the section of an exercise. Empty for an exercise without a resource. */
export function exercisePlace(exercise: { resourceTitle: string | null; sectionName: string | null }): string {
  return [exercise.resourceTitle, exercise.sectionName].filter(Boolean).join(' › ');
}

