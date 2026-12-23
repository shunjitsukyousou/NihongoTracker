import type { LanguageSum, Study, StudyDay } from '../api/studyApi';
import { useUserDataStore } from '../store/userData';
import type { ICreateLog } from '../types';
import { dayOf, type DayRule } from '../stem/studyDays';
import { signedLogs, waitingSteps, type LogStep } from '../stem/waitingChanges';
import type { WaitingReview } from '../stem/waitingReviews';
import { logLanguage } from '../utils/immersionLanguages';
import { streaksOf } from '../utils/streaks';
import { getOfflineOperations } from './offlineStore';

const EPISODE_MINUTES = 24;

/** The same rule as `minutes` in `Server/src/stats.rs`. */
function minutesOf({ type, time, episodes }: ICreateLog): number {
  if (time && time > 0) return time;
  return type === 'anime' || type === 'tv show' ? Math.max(0, episodes ?? 0) * EPISODE_MINUTES : 0;
}

export interface WaitingStudy {
  logs: ICreateLog[];
  steps: LogStep[];
  reviews: WaitingReview['attempt'][];
}

/** Only the computer knows the XP of a language log, so that one adds its time and characters. */
const languageSum = (sum: LanguageSum | undefined, log: ICreateLog): LanguageSum => ({
  minutes: (sum?.minutes ?? 0) + minutesOf(log),
  chars: (sum?.chars ?? 0) + (log.chars ?? 0),
  xp: sum?.xp ?? 0,
});

/** Adds the study that waits on the phone. A deleted log takes its time away, but its day stays. */
export function addToStudy(study: Study, { logs, steps, reviews }: WaitingStudy, rule: DayRule, now: Date): Study {
  if (!logs.length && !steps.length && !reviews.length) return study;
  const days = new Map(study.days.map((day) => [day.day, day]));
  const totals = { ...study.totals, languages: { ...study.totals.languages }, stem: { ...study.totals.stem }, byLanguage: { ...study.totals.byLanguage } };
  const change = (date: Date | string, update: (day: StudyDay) => StudyDay) => {
    const day = dayOf(date, rule);
    days.set(day, update(days.get(day) ?? { day }));
  };
  const addStem = (date: string, minutes: number, review?: { isRight: boolean }) => {
    totals.stem.minutes = Math.max(0, totals.stem.minutes + minutes);
    change(date, (day) => {
      const stem = day.stem ?? { minutes: 0, reviewMinutes: 0, reviews: 0, reviewsRight: 0 };
      return {
        ...day,
        stem: {
          minutes: Math.max(0, stem.minutes + minutes),
          reviewMinutes: stem.reviewMinutes + (review ? minutes : 0),
          reviews: stem.reviews + (review ? 1 : 0),
          reviewsRight: stem.reviewsRight + (review?.isRight ? 1 : 0),
        },
      };
    });
  };

  for (const log of logs) {
    const language = logLanguage(log);
    totals.languages.minutes += minutesOf(log);
    totals.byLanguage[language] = languageSum(totals.byLanguage[language], log);
    if (log.unknownDate) continue;
    change(log.date, (day) => ({
      ...day,
      languages: languageSum(day.languages, log),
      byLanguage: { ...day.byLanguage, [language]: languageSum(day.byLanguage?.[language], log) },
    }));
  }
  let xp = 0;
  for (const [log, sign] of signedLogs(steps)) {
    addStem(log.date, sign * (log.minutes ?? 0));
    xp += sign * log.exercises.reduce((sum, row) => sum + row.xp, 0);
  }
  totals.stem.xp = Math.max(0, Math.round(totals.stem.xp + xp));
  for (const { date, seconds, result } of reviews) addStem(date ?? now.toISOString(), (seconds ?? 0) / 60, { isRight: result === 'right' });

  const list = [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  const phoneDay = dayOf(now, rule);
  const today = phoneDay > study.today ? phoneDay : study.today;
  const streak = (has: (day: StudyDay) => unknown) => streaksOf(list.filter(has).map(({ day }) => day), today);
  const codes = [...new Set(list.flatMap(({ byLanguage }) => Object.keys(byLanguage ?? {})))];
  const each = (has: (day: StudyDay, code: string) => unknown) =>
    Object.fromEntries(codes.map((code) => [code, streak((day) => has(day, code))]));
  return {
    today,
    days: list,
    totals,
    streaks: {
      // The days do not have their subjects, so only the computer can compute these.
      bySubject: study.streaks.bySubject,
      languages: streak((day) => day.languages),
      byLanguage: each((day, code) => day.byLanguage?.[code]),
      stem: streak((day) => day.stem),
      both: streak((day) => day.languages && day.stem),
      bothByLanguage: each((day, code) => day.byLanguage?.[code] && day.stem),
    },
  };
}

export async function withWaitingStudyDays(study: Study): Promise<Study> {
  const user = useUserDataStore.getState().user;
  if (!user) return study;
  const operations = (await getOfflineOperations(user._id)).filter(({ status }) => status === 'pending');
  const of = (type: string) => operations.filter((operation) => operation.type === type).map(({ payload }) => payload);
  const rule: DayRule = {
    timezone: user.settings?.timezone || 'UTC',
    dayStartHour: user.settings?.dayStartHour ?? 0,
    weekStartsOn: user.settings?.weekStartsOn ?? 1,
  };
  return addToStudy(study, {
    logs: of('log').map(({ log }) => log as ICreateLog),
    steps: await waitingSteps(),
    reviews: of('stemAttempt').filter(({ isUndone }) => !isUndone).map(({ attempt }) => attempt as WaitingReview['attempt']),
  }, rule, new Date());
}
