import type { IStory, StoryMoment, StoryYear } from '../types';

export type ListedMoment = Exclude<StoryMoment, { kind: 'level' }>;

/** The label of one level, or of levels that are too close for two labels. */
export interface LevelLabel {
  levels: number[];
  /** The middle of its levels in the year, in percent. */
  at: number;
}

export interface Chapter extends StoryYear {
  /** The place of each new level in the year, in percent. */
  dots: { level: number; day: string; at: number }[];
  labels: LevelLabel[];
  /** The months with a moment. `month` is YYYY-MM. */
  groups: { month: string; moments: ListedMoment[] }[];
}

/** The line of a narrow phone in pixels, and the width of a digit there. */
const LINE = 300;
const DIGIT = 8;
const GAP = 8;

/** The part of the year before a day, in percent. */
export function placeInYear(day: string): number {
  const year = Number(day.slice(0, 4));
  const [start, end] = [Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)];
  return ((Date.parse(`${day}T12:00:00Z`) - start) / (end - start)) * 100;
}

const widthOf = (levels: number[]) => levels.join(', ').length * DIGIT;

/** Joins the labels that would cover each other on a narrow phone. */
export function levelLabels(dots: { level: number; at: number }[]): LevelLabel[] {
  const labels: (LevelLabel & { first: number })[] = [];
  for (const { level, at } of dots) {
    let label = { levels: [level], at, first: at };
    while (labels.length > 0) {
      const last = labels[labels.length - 1];
      const needed = (widthOf(last.levels) + widthOf(label.levels)) / 2 + GAP;
      if (((label.at - last.at) / 100) * LINE >= needed) break;
      labels.pop();
      label = { levels: [...last.levels, ...label.levels], at: (last.first + at) / 2, first: last.first };
    }
    labels.push(label);
  }
  return labels.map(({ levels, at }) => ({ levels, at }));
}

/** One chapter for each year, from the oldest. The levels are on the line of the year and not in its moments. */
export function storyChapters({ moments, years }: IStory): Chapter[] {
  return years.map((numbers) => {
    const own = moments.filter(({ day }) => Number(day.slice(0, 4)) === numbers.year);
    const dots = own.flatMap((moment) =>
      moment.kind === 'level' ? [{ level: moment.level, day: moment.day, at: placeInYear(moment.day) }] : [],
    );
    const groups = new Map<string, ListedMoment[]>();
    for (const moment of own) {
      if (moment.kind === 'level') continue;
      const month = moment.day.slice(0, 7);
      groups.set(month, [...(groups.get(month) ?? []), moment]);
    }
    return {
      ...numbers,
      dots,
      labels: levelLabels(dots),
      groups: [...groups].map(([month, listed]) => ({ month, moments: listed })),
    };
  });
}
