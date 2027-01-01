import type { StudyGoal } from '../api/studyApi';
import { minutesText } from '../stem/labels';
import type { StemGoal } from '../stem/types';
import type { IDailyGoalsResponse, ILongTermGoal } from '../types';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { daysPerTitle, goalTimeframePace } from './goalPace';
import { languageName } from './immersionLanguages';
import { numberText } from './numberText';
import { plural } from './plural';

export interface HomeGoal {
  id: string;
  side: 'both' | 'languages' | 'stem';
  name: string;
  /** Such as "40 min of 1 h". */
  text: string;
  /** From 0 to 100. */
  percent: number;
}

export interface HomeGoalSources {
  study?: StudyGoal[];
  immersion?: IDailyGoalsResponse;
  longTerm?: ILongTermGoal[];
  stem?: StemGoal[];
  /** The chosen language. Undefined counts all of them. */
  language?: string;
  topicName: (id: string) => string | undefined;
}

type Unit = 'minutes' | 'exercises' | 'chars' | 'episodes' | 'pages' | 'titles';

function amounts(unit: Unit, progress: number, target: number): Pick<HomeGoal, 'text' | 'percent'> {
  const percent = Math.min(100, (progress / target) * 100);
  if (unit === 'minutes') return { text: `${minutesText(progress)} of ${minutesText(target)}`, percent };
  const names = {
    exercises: plural(target, 'exercise', 'exercises'),
    chars: plural(target, 'character', 'characters'),
    episodes: plural(target, 'episode', 'episodes'),
    pages: plural(target, 'page', 'pages'),
    titles: plural(target, 'title', 'titles'),
  };
  return { text: `${numberText(progress)} of ${numberText(target)} ${names[unit]}`, percent };
}

const immersionName = ({ type, mediaType, language }: Pick<ILongTermGoal, 'type' | 'mediaType' | 'language'>) =>
  [mediaType ? MEDIA_TYPE_LABELS[mediaType] : type === 'titles' ? 'Finished titles' : 'Immersion', language && languageName(language)].filter(Boolean).join(', ');

/** The goals of each day or of each week. */
export function goalsOf(period: 'daily' | 'weekly', { study = [], immersion, longTerm = [], stem = [], language, topicName }: HomeGoalSources): HomeGoal[] {
  const counts = (goal: { language?: string | null }) => !language || !goal.language || goal.language === language;
  const unitOf = (type: ILongTermGoal['type']): Unit => (type === 'time' ? 'minutes' : type);

  const shared = study
    .filter((goal) => goal.period === period)
    .map((goal): HomeGoal => ({ id: goal._id, side: 'both', name: 'All study', ...amounts('minutes', goal.progress, goal.target) }));

  const short = (immersion?.goals ?? [])
    .filter((goal) => goal.isActive && (goal.cadence || 'daily') === period && counts(goal))
    .map((goal): HomeGoal => ({
      id: goal._id ?? immersionName(goal),
      side: 'languages',
      name: immersionName(goal),
      ...amounts(unitOf(goal.type), immersion?.goalProgress[goal._id ?? ''] ?? 0, goal.target),
    }));

  const long = longTerm.flatMap((goal): HomeGoal[] => {
    const { progress } = goal;
    if (!goal.isActive || goal.displayTimeframe !== period || !progress || !counts(goal)) return [];
    // A goal such as 12 titles in a year asks for no title today.
    if (daysPerTitle(progress) !== null) return [];
    const done = (period === 'daily' ? progress.progressToday : progress.progressThisWeek) ?? 0;
    const pace = goalTimeframePace({ ...progress, totalTarget: goal.totalTarget, timeframeProgress: done });
    if (pace.completed || pace.requirement <= 0) return [];
    return [{
      id: goal._id ?? immersionName(goal),
      side: 'languages',
      name: immersionName(goal),
      ...amounts(unitOf(goal.type), done, Math.ceil(pace.requirement)),
    }];
  });

  const stemGoals = stem.flatMap((goal): HomeGoal[] => {
    const { _id: id, metric, dates, progress, target } = goal;
    const name = goal.resourceTitle ?? (goal.topic && topicName(goal.topic)) ?? 'STEM';
    if (!dates) return goal.period === period ? [{ id, side: 'stem', name, ...amounts(metric, progress, target) }] : [];
    // A goal with a date gives an amount for each day only.
    if (period !== 'daily' || !dates.hasStarted || !dates.daysLeft || !dates.perDay || progress >= target) return [];
    return [{ id, side: 'stem', name, ...amounts(metric, dates.today, dates.perDay) }];
  });

  return [...shared, ...short, ...long, ...stemGoals];
}

/** The goals of today. Without any, the goals of this week. */
export function homeGoals(sources: HomeGoalSources): { period: 'daily' | 'weekly'; goals: HomeGoal[] } {
  const daily = goalsOf('daily', sources);
  if (daily.length) return { period: 'daily', goals: daily };
  return { period: 'weekly', goals: goalsOf('weekly', sources) };
}
