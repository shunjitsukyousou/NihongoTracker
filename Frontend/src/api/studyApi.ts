import type { StemLog } from '../stem/types';
import type { ILog } from '../types';
import api from './axiosConfig';
import type { NextTitle } from './upNextApi';

export interface Streak {
  current: number;
  longest: number;
}

export interface LanguageSum {
  minutes: number;
  episodes: number;
  pages: number;
  chars: number;
  xp: number;
}

/** `minutes` has the time of the reviews too. */
export interface StemSum {
  minutes: number;
  reviewMinutes: number;
  /** The tries on the review screen. */
  reviews: number;
  reviewsRight: number;
  /** All tries, in the logs and on the review screen. */
  exercises: number;
  right: number;
  pages: number;
  videos: number;
  lectures: number;
}

/** One day with study. A side without study on that day is missing. */
export interface StudyDay {
  day: string;
  languages?: LanguageSum;
  /** The parts of `languages`. */
  byLanguage?: Record<string, LanguageSum>;
  /**
   * The minutes of STEM study in a language, such as a Chinese textbook, by the language. They are a part
   * of `stem` and not of `languages`, so the sum of both sides has them once.
   */
  shared?: Record<string, number>;
  stem?: StemSum;
}

/** Both sides of the app together. Keep the fields equal to Server/src/study.rs. */
export interface Study {
  today: string;
  /** Oldest first. */
  days: StudyDay[];
  totals: Record<'languages' | 'stem', { minutes: number; xp: number }> & { byLanguage: Record<string, LanguageSum>; shared: Record<string, number> };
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

type Sides = Record<'languages' | 'stem', number>;

/** What both sides have together in a year or a month. Keep the fields equal to `both` in Server/src/wrapped.rs. */
export interface StudyWrapped {
  year: number;
  availableYears: number[];
  /** From 1 to 12. Null for a whole year. */
  month: number | null;
  daysInPeriod: number;
  minutes: Sides;
  xp: Sides;
  /** Null when the period before had no study. */
  previousMinutes: number | null;
  daysActive: number;
  daysWithBoth: number;
  monthsActive: number;
  /** The longest row of days with study on both sides. */
  longestStreak: number;
  mostActiveDay: { date: string; minutes: number } | null;
  level: { start: number; end: number };
  /** The minutes of the twelve months. */
  monthly: Sides[];
  /** The minutes of each day of the month. Empty for a whole year. */
  daily: Sides[];
}

export async function getStudyWrappedFn(year?: number, month?: number) {
  return (await api.get<StudyWrapped>('study/wrapped', { params: { year, month } })).data;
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

/**
 * A log or a review session of a day. Only a log of a timer, a tracked program, or the texthooker
 * has a start and an end. `savedAt` is the moment of the save of the others, when it says something.
 */
export interface DayItem {
  side: 'languages' | 'stem';
  minutes: number;
  startedAt: string | null;
  endedAt: string | null;
  savedAt: string | null;
  log?: ILog | StemLog;
  /** The answers of a review session, which has no log. */
  reviews?: number;
  right?: number;
}

/** One day with its moments. Keep the fields equal to Server/src/study_day.rs. */
export interface DayStudy {
  day: string;
  today: string;
  /** The moments at which the day starts and ends. */
  from: string;
  to: string;
  items: DayItem[];
}

export async function getDayStudyFn(day?: string) {
  return (await api.get<DayStudy>('study/day', { params: { day } })).data;
}

/**
 * What the owner plans for some days of the week. The names of the other fields are the ones of a
 * log. An item without them counts all languages. Keep it equal to Server/src/timetable.rs.
 */
export interface PlanItem {
  id?: string;
  /** 0 for Sunday. */
  days: number[];
  minutes: number;
  language?: string;
  type?: ILog['type'];
  mediaId?: string;
  /** Counts STEM in place of the languages. */
  stem?: boolean;
  topic?: string;
  resource?: string;
}

export interface PlannedItem extends PlanItem {
  id: string;
  /** The topic or the resource. */
  name?: string;
  /** Null for a title that the app does not know anymore. */
  media?: NextTitle | null;
}

export interface TimetableDay {
  day: string;
  items: (PlannedItem & { done: number; isKept: boolean })[];
}

/** Seven days, each with the plan that it had, and the plan of today. */
export interface Timetable {
  days: TimetableDay[];
  plan: PlannedItem[];
}

export async function getTimetableFn(from: string) {
  return (await api.get<Timetable>('study/timetable', { params: { from } })).data;
}

/** Saves the plan from today on. */
export async function saveTimetableFn(items: PlanItem[]) {
  await api.put('study/timetable', { items });
}

/** A small goal of this week. Keep it equal to Server/src/challenges.rs. */
export interface Challenge {
  /** Such as `listening` or `language:zh`. */
  id: string;
  metric: 'minutes' | 'chars' | 'exercises' | 'days';
  target: number;
  progress: number;
  /** The average of the last four weeks. */
  usual: number;
  isRefused: boolean;
}

export interface WeekChallenges {
  /** The first and the last day of the week. */
  week: string;
  lastDay: string;
  challenges: Challenge[];
}

export async function getChallengesFn() {
  return (await api.get<WeekChallenges>('study/challenges')).data;
}

export async function refuseChallengeFn(challenge: Pick<Challenge, 'id' | 'isRefused'>) {
  return (await api.put<WeekChallenges>('study/challenges', challenge)).data;
}
