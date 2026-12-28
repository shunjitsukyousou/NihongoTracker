import type { Challenge } from '../api/studyApi';
import { minutesText } from '../stem/labels';
import type { StudyScope } from '../store/studyScope';
import { languageName } from './immersionLanguages';
import { numberText } from './numberText';
import { plural } from './plural';

const LANGUAGE = 'language:';

export function amountText(metric: Challenge['metric'], amount: number): string {
  switch (metric) {
    case 'minutes':
      return minutesText(amount);
    case 'chars':
      return `${numberText(Math.round(amount))} characters`;
    case 'exercises':
      return `${numberText(Math.round(amount))} ${plural(Math.round(amount), 'exercise', 'exercises')}`;
    case 'days':
      return `${numberText(Math.round(amount))} ${plural(Math.round(amount), 'day', 'days')}`;
  }
}

/** What the owner must do, such as "Listen for 3 h". */
export function challengeName({ id, metric, target }: Pick<Challenge, 'id' | 'metric' | 'target'>): string {
  const amount = amountText(metric, target);
  if (id.startsWith(LANGUAGE)) return `${amount} of ${languageName(id.slice(LANGUAGE.length))}`;
  if (id === 'listening') return `Listen for ${amount}`;
  if (id === 'reading') return `Read for ${amount}`;
  if (id === 'chars') return `Read ${amount}`;
  if (id === 'stem') return `Study STEM for ${amount}`;
  if (id === 'exercises') return `Solve ${amount}`;
  return `Study on ${amount}`;
}

/** Whether a challenge belongs to the kind of study that a page shows. The days count both kinds. */
export function isInScope({ id }: Pick<Challenge, 'id'>, scope: StudyScope): boolean {
  if (scope === 'both' || id === 'days') return true;
  return (id === 'stem' || id === 'exercises') === (scope === 'stem');
}
