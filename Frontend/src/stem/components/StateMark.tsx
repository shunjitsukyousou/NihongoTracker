import { Check, CircleDashed, History, type LucideIcon } from 'lucide-react';
import { isKnown, STATE_LABELS } from '../skillState';
import type { SkillState, StemSkill } from '../types';

const MARKS: Record<Exclude<SkillState, 'not-started'>, { icon: LucideIcon; color: string }> = {
  learning: { icon: CircleDashed, color: 'text-info' },
  solid: { icon: Check, color: 'text-success' },
  fading: { icon: History, color: 'text-warning' },
};

/** The sign of the state of a skill. A skill that is not started has none. */
export default function StateMark({ skill }: { skill?: StemSkill }) {
  if (!skill || skill.state === 'not-started') return null;
  const { icon: Icon, color } = MARKS[skill.state];
  const label = isKnown(skill) ? 'Known' : STATE_LABELS[skill.state];
  return (
    <span className="shrink-0" title={label}>
      <Icon className={`h-4 w-4 ${color}`} role="img" aria-label={label} />
    </span>
  );
}
