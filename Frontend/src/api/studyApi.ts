import api from './axiosConfig';

export interface Streak {
  current: number;
  longest: number;
}

/** One day with study. A side without study on that day is missing. */
export interface StudyDay {
  day: string;
  languages?: { minutes: number; chars: number; xp: number };
  /** `minutes` has the time of the reviews too. `reviews` counts the tries on the review screen. */
  stem?: { minutes: number; reviewMinutes: number; reviews: number; reviewsRight: number };
}

/** Both sides of the app together. Keep the fields equal to Server/src/study.rs. */
export interface Study {
  today: string;
  /** Oldest first. */
  days: StudyDay[];
  totals: Record<'languages' | 'stem', { minutes: number; xp: number }>;
  streaks: {
    languages: Streak;
    byLanguage: Record<string, Streak>;
    stem: Streak;
    bySubject: Record<string, Streak>;
    /** The days with study on both sides. */
    both: Streak;
  };
}

export async function getStudyFn() {
  return (await api.get<Study>('study')).data;
}
