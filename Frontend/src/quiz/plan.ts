import type { ExamPlan, ExamPlanAnswer, QuizReview } from '../api/quizApi';
import { countDays } from '../utils/period';

export type PlanPart = 'new' | 'review' | 'exam';

/** The days of the recent pace. */
const PACE_DAYS = 14;

/** The plan that the CSCA app had. */
export const FIRST_PLAN: ExamPlan = { newUntil: '2027-03-31', reviewUntil: '2027-05-31', examOn: '2027-06-26', reviewMocks: 1, examMocks: 2 };

/** The quizzes whose first practice is not over, in the same order. */
export function nextNew(quizzes: string[], reviews: QuizReview[]): string[] {
  const known = new Set(reviews.filter(({ knownOn }) => knownOn !== null).map(({ deckId }) => deckId));
  return quizzes.filter((quiz) => !known.has(quiz));
}

export const partsOf = ({ newUntil, reviewUntil, examOn }: ExamPlan): { part: PlanPart; until: string }[] => [
  { part: 'new', until: newUntil },
  { part: 'review', until: reviewUntil },
  { part: 'exam', until: examOn },
];

/** The part of the plan on a day, or null after the exam. */
export const partOn = (plan: ExamPlan, today: string) => partsOf(plan).find(({ until }) => today <= until) ?? null;

/** What is wrong with the days of a plan, by the field. */
export function planErrors({ newUntil, reviewUntil, examOn }: ExamPlan): Partial<Record<keyof ExamPlan, string>> {
  const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day);
  return {
    ...(!isDay(newUntil) && { newUntil: 'Enter a day.' }),
    ...(!(isDay(reviewUntil) && reviewUntil > newUntil) && { reviewUntil: 'Enter a day after the new quizzes.' }),
    ...(!(isDay(examOn) && examOn > reviewUntil) && { examOn: 'Enter a day after the reviews.' }),
  };
}

export interface PlanStatus {
  part: PlanPart;
  /** The days until the exam, without today. */
  daysToExam: number;
  /** The new quizzes that are left, and how many a day they need until the end of the first part. */
  left: number;
  neededPerDay: number;
  /** The new quizzes of each day lately. */
  pace: number;
  mocks: { done: number; goal: number };
  /** Null when there is no pace to judge yet. */
  isOnTrack: boolean | null;
}

/** Where the owner is with the plan, or null after the exam. `quizzes` has the ones of all subjects of the exam. */
export function planStatus({ mocks, weekStart }: ExamPlanAnswer, plan: ExamPlan, quizzes: string[], reviews: QuizReview[], today: string): PlanStatus | null {
  const now = partOn(plan, today);
  if (!now) return null;
  const left = nextNew(quizzes, reviews).length;
  const ofExam = new Set(quizzes);
  const known = reviews.flatMap(({ deckId, knownOn }) => (knownOn !== null && ofExam.has(deckId) ? [knownOn] : [])).sort();
  // In the first days, the pace counts only the days since the first quiz.
  const paceDays = known.length ? Math.min(PACE_DAYS, countDays(known[0], today)) : PACE_DAYS;
  const pace = known.filter((day) => countDays(day, today) <= paceDays).length / paceDays;
  const daysLeft = countDays(today, now.until);
  const neededPerDay = left / daysLeft;
  const goal = now.part === 'new' ? 0 : now.part === 'review' ? plan.reviewMocks : plan.examMocks;
  const done = mocks.filter(({ day }) => day >= weekStart).length;
  const daysOfWeek = Math.min(daysLeft, 8 - countDays(weekStart, today));
  const isNewOnTrack = !left ? true : pace ? pace >= neededPerDay : null;
  const isLate = goal - done > daysOfWeek || (now.part === 'review' && left > 0);
  return {
    part: now.part,
    daysToExam: countDays(today, plan.examOn) - 1,
    left,
    neededPerDay,
    pace,
    mocks: { done, goal },
    isOnTrack: now.part === 'new' ? isNewOnTrack : !isLate,
  };
}

/** The subject whose last mock exam is the longest ago. */
export function nextMock(channels: string[], mocks: ExamPlanAnswer['mocks']): string | undefined {
  const last = (channel: string) => mocks.find((mock) => mock.channel === channel)?.day ?? '';
  return [...channels].sort((a, b) => last(a).localeCompare(last(b)))[0];
}
