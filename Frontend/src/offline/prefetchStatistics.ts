import { isAxiosError } from 'axios';
import { getInsightsFn } from '../api/insightsApi';
import { getStemResourcesFn, getStemStatsFn, getStemTopicsFn } from '../api/stemApi';
import {
  getGanttDataFn, getImmersionListFn, getImmersionListStatsFn, getUserFn, getUserStatsFn, getUserTagsByUsernameFn,
} from '../api/trackerApi';
import { statsLanguageOf } from '../store/statsLanguage';
import { useUserDataStore } from '../store/userData';
import { dayOf } from '../stem/studyDays';
import type { IUserStats, ITag } from '../types';
import type { StemResource, StemStats, StemTopic } from '../stem/types';
import { wholePeriod } from '../utils/period';
import { timelineRange } from '../utils/timelineRange';
import { isComputerAway } from './connection';
import { cacheApiResponse, readCachedApiResponse } from './offlineStore';
import { languageFilters, stemFilters } from './statisticsFilters';

/*
 * The phone finds a saved answer by its address, so these requests must be equal to the ones of
 * `StemStats` and `StatsScreen`.
 */

const PERIODS = ['total', 'today', 'week', 'month', 'year'] as const;

/** The months that the insights compare at first. */
const INSIGHT_MONTHS = 6;

/** The requests at the same time. More of them would delay the screen that the user opens. */
const GROUP = 4;

/** The key of the text that tells if the saved filters are still correct. It is not an address. */
const FILTERS_KEY = 'statistics-filters';

type Request = () => Promise<unknown>;

export interface SavedStatistics {
  stem: StemStats;
  languages: IUserStats;
  resources: StemResource[];
  topics: StemTopic[];
  tags: ITag[];
  /** Changes when the answers without a filter change. */
  version: string;
}

function readAccount() {
  const { _id: userId, username, settings } = useUserDataStore.getState().user!;
  const timezone = settings?.timezone || 'UTC';
  const dayStartHour = settings?.dayStartHour ?? 0;
  const weekStartsOn = settings?.weekStartsOn ?? 1;
  const languages = settings?.immersionLanguages ?? [];
  const today = dayOf(new Date(), { timezone, dayStartHour, weekStartsOn });
  const language = statsLanguageOf(languages);
  return { userId, username, timezone, dayStartHour, weekStartsOn, languages, today, language };
}

type Account = ReturnType<typeof readAccount>;

const stemPeriods = ({ today, weekStartsOn }: Account, filter: object = {}) =>
  PERIODS.map((period) => () => getStemStatsFn({ ...wholePeriod(period, today, weekStartsOn), ...filter }));

const languagePeriods = ({ username, timezone, dayStartHour }: Account, language?: string, filter: object = {}) =>
  PERIODS.map((period) => () => getUserStatsFn(username, { language, timeRange: period, timezone, dayStartHour, ...filter }));

/** The other parts of the language page. They follow only the language and the period. */
const languageParts = ({ username, timezone }: Account, language?: string): Request[] => [
  () => getUserFn(username, language),
  ...(['all', 'week', 'month', 'year'] as const).map(
    (period) => () => getGanttDataFn(username, { language, timezone, ...timelineRange(period) }),
  ),
  () => getInsightsFn(INSIGHT_MONTHS, language),
  () => getImmersionListStatsFn(username, language),
];

/**
 * Returns the answers, with undefined for one that the server rejected. Null means that the computer
 * is away or that the account changed. Away from it, a request can still give an old saved answer.
 */
async function load(requests: Request[], sameAccount: () => boolean): Promise<unknown[] | null> {
  const answers: unknown[] = [];
  for (let index = 0; index < requests.length; index += GROUP) {
    if (!sameAccount()) return null;
    const group = await Promise.allSettled(requests.slice(index, index + GROUP).map((request) => request()));
    if (isComputerAway()) return null;
    for (const answer of group) {
      if (answer.status === 'rejected' && !(isAxiosError(answer.reason) && answer.reason.response)) return null;
      answers.push(answer.status === 'fulfilled' ? answer.value : undefined);
    }
  }
  return answers;
}

/** A short text that changes with the input. */
function digest(input: unknown) {
  const text = JSON.stringify(input);
  let [first, second] = [0x811c9dc5, 0x9e3779b9];
  for (let index = 0; index < text.length; index++) {
    first = Math.imul(first ^ text.charCodeAt(index), 0x01000193);
    second = Math.imul(second ^ text.charCodeAt(index), 0x85ebca6b);
  }
  return `${first >>> 0}-${second >>> 0}-${text.length}`;
}

/** Loads each period of the statistics pages without filters, in the language of the switcher. */
export async function prefetchStatistics(sameAccount: () => boolean): Promise<SavedStatistics | null> {
  const account = readAccount();
  const { username, language } = account;
  const stem = await load(stemPeriods(account), sameAccount);
  const languages = await load(languagePeriods(account, language), sameAccount);
  const parts = await load(
    [() => getImmersionListFn(username), ...languageParts(account, language)],
    sameAccount,
  );
  const lists = await load(
    [getStemResourcesFn, getStemTopicsFn, () => getUserTagsByUsernameFn(username), () => getUserStatsFn(username, {
      timeRange: 'total', timezone: account.timezone, dayStartHour: account.dayStartHour,
    })],
    sameAccount,
  );
  if (!stem?.[0] || !languages?.[0] || !parts || !lists?.every(Boolean)) return null;
  const [resources, topics, tags] = lists as [StemResource[], StemTopic[], ITag[]];
  return {
    stem: stem[0] as StemStats,
    languages: languages[0] as IUserStats,
    resources,
    topics,
    tags,
    version: digest([account, stem, languages, lists]),
  };
}

/**
 * Loads each period with one filter, and the other languages. These are many requests, so they
 * start again only when an answer without a filter changed.
 */
export async function prefetchFilters(saved: SavedStatistics, sameAccount: () => boolean) {
  const account = readAccount();
  const { userId, language, languages } = account;
  if ((await readCachedApiResponse(userId, FILTERS_KEY)) === saved.version) return;
  const others = languages.length > 1 ? [undefined, ...languages].filter((other) => other !== language) : [];
  const answers = await load(
    [
      ...stemFilters(saved).flatMap((filter) => stemPeriods(account, filter)),
      ...languageFilters(saved).flatMap((filter) => languagePeriods(account, language, filter)),
      ...others.flatMap((other) => [...languagePeriods(account, other), ...languageParts(account, other)]),
    ],
    sameAccount,
  );
  if (answers && sameAccount()) await cacheApiResponse(userId, FILTERS_KEY, saved.version);
}
