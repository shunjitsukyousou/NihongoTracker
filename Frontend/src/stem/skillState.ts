import { plural } from '../utils/plural';
import { SOLID, type SkillState, type StemSkill } from './types';

export const STATE_LABELS: Record<SkillState, string> = {
  'not-started': 'Not started',
  learning: 'Learning',
  solid: 'Solid',
  fading: 'Fading',
};

type Evidence = Omit<StemSkill, '_id' | 'needs'>;

/** Whether the mark of the user counts. Wrong exercises after the mark end it. */
export function isKnown(skill?: Pick<StemSkill, 'known' | 'doubts'>) {
  return Boolean(skill?.known && !skill.doubts);
}

/** Why a skill has its state. Null when the state or the mark already says it. */
export function stateReason(skill: Evidence): string | null {
  if (isKnown(skill)) return null;
  const { state, exercises, rightDays, score, idleDays, doubts } = skill;
  if (state === 'fading') return `Last practice ${idleDays} ${plural(idleDays ?? 0, 'day', 'days')} ago`;
  if (state === 'solid') return `Score ${score}%`;
  if (state === 'not-started') return null;
  if (doubts) return `${doubts} wrong ${plural(doubts, 'exercise', 'exercises')} since you marked it as known`;
  if (!exercises) return 'No exercises yet';
  const missing = [
    exercises < SOLID.exercises && `${exercises} of ${SOLID.exercises} exercises`,
    rightDays < SOLID.rightDays && `right answers on ${rightDays} of ${SOLID.rightDays} days`,
    (score ?? 0) < SOLID.score && `score ${score}% of ${SOLID.score}%`,
  ].filter((part) => part !== false);
  const text = missing.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
