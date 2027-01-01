import type { StoryMoment } from '../types';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { languageName } from './immersionLanguages';
import { numberText } from './numberText';
import { getLocale } from './timezone';

type Total = Extract<StoryMoment, { kind: 'total' }>;

/** The words after the number of a total. */
function unitOf(moment: Total): string {
  switch (moment.total) {
    case 'hours':
      return 'hours of immersion';
    case 'streak':
      return 'days in a row';
    case 'chars':
      return `characters read in ${languageName(moment.language)}`;
    case 'finished':
      return 'titles finished';
    case 'title':
      return 'hours in one title';
  }
}

/** Such as "5M" for characters. */
export const shortNumber = (value: number) =>
  value.toLocaleString(getLocale(), { notation: 'compact', maximumFractionDigits: 1 });

/** A total as a large number with its words. */
export const totalParts = (moment: Total) => ({
  amount: moment.total === 'chars' ? shortNumber(moment.amount) : numberText(moment.amount),
  unit: unitOf(moment),
});

/** The heading of a moment with a title. */
export function momentText(moment: Exclude<StoryMoment, { kind: 'own' | 'level' }>): string {
  if (moment.kind === 'firstLog') return moment.year ? `First log of ${moment.year}` : 'First log';
  if (moment.kind === 'firstFinished') {
    const text = `First ${mediaTypeConfig(moment.type).label} finished`;
    return moment.year ? `${text} in ${moment.year}` : text;
  }
  return `${numberText(moment.amount)} ${unitOf(moment)}`;
}
