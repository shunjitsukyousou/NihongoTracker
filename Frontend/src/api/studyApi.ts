import api from './axiosConfig';

export interface Streak {
  current: number;
  longest: number;
}

export interface LanguageSum {
  minutes: number;
  chars: number;
  xp: number;
}

/** One day with study. A side without study on that day is missing. */
export interface StudyDay {
  day: string;
  languages?: LanguageSum;
  /** The parts of `languages`. */
  byLanguage?: Record<string, LanguageSum>;
  /** `minutes` has the time of the reviews too. `reviews` counts the tries on the review screen. */
  stem?: { minutes: number; reviewMinutes: number; reviews: number; reviewsRight: number };
}

/** Both sides of the app together. Keep the fields equal to Server/src/study.rs. */
export interface Study {
  today: string;
  /** Oldest first. */
  days: StudyDay[];
  totals: Record<'languages' | 'stem', { minutes: number; xp: number }> & { byLanguage: Record<string, LanguageSum> };
  streaks: {
    languages: Streak;
    byLanguage: Record<string, Streak>;
    stem: Streak;
    bySubject: Record<string, Streak>;
    /** The days with study on both sides. */
    both: Streak;
    /** The days with study of one language and of STEM. */
    bothByLanguage: Record<string, Streak>;
  };
}

/** A goal for the time of both sides. Keep the fields equal to Server/src/study_goals.rs. */
export interface StudyGoal {
  _id: string;
  period: 'daily' | 'weekly';
  /** All times are in minutes. */
  target: number;
  languages: number;
  stem: number;
  progress: number;
}

export type StudyGoalChange = Pick<StudyGoal, 'period' | 'target'>;

export async function getStudyGoalsFn() {
  const { data } = await api.get<StudyGoal[]>('study/goals');
  return data;
}

export async function addStudyGoalFn(goal: StudyGoalChange) {
  await api.post('study/goals', goal);
}

export async function updateStudyGoalFn(id: string, goal: StudyGoalChange) {
  await api.patch(`study/goals/${id}`, goal);
}

export async function deleteStudyGoalFn(id: string) {
  await api.delete(`study/goals/${id}`);
}

export async function getStudyFn() {
  const { data } = await api.get<Study>('study');
  return data;
}
