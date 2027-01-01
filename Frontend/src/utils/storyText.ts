import type { StoryMoment } from '../types';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { languageName } from './immersionLanguages';
import { numberWithCommas } from './utils';

/** The words of a moment that the app finds. The title or the text of the owner comes below them. */
export function momentText(moment: Exclude<StoryMoment, { kind: 'own' }>): string {
  if (moment.kind === 'firstLog') return 'First log';
  if (moment.kind === 'firstFinished') return `First ${mediaTypeConfig(moment.type).label} finished`;
  if (moment.kind === 'level') return `Level ${moment.level}`;
  const amount = numberWithCommas(moment.amount);
  switch (moment.total) {
    case 'hours':
      return `${amount} hours of immersion`;
    case 'streak':
      return `${amount} days in a row`;
    case 'chars':
      return `${amount} characters read in ${languageName(moment.language)}`;
    case 'finished':
      return `${amount} titles finished`;
    case 'title':
      return `${amount} hours in one title`;
  }
}
