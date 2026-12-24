import type { StoryMoment } from '../types';

/** Groups the moments by year. The order stays. */
export function storyYears(moments: StoryMoment[]): { year: string; moments: StoryMoment[] }[] {
  const years = new Map<string, StoryMoment[]>();
  for (const moment of moments) {
    const year = moment.day.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), moment]);
  }
  return [...years].map(([year, own]) => ({ year, moments: own }));
}
