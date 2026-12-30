import { BookCheck, BookOpen, Clock5, FileText, Play, type LucideIcon } from 'lucide-react';
import type { GoalType } from '../types';

/** The label, the icon, and the color of each type of a goal, in the order of the forms. */
export const GOAL_TYPE_CONFIG: Record<GoalType, { label: string; icon: LucideIcon; color: string }> = {
  time: { label: 'Time', icon: Clock5, color: 'text-primary' },
  chars: { label: 'Characters', icon: BookOpen, color: 'text-secondary' },
  episodes: { label: 'Episodes', icon: Play, color: 'text-accent' },
  pages: { label: 'Pages', icon: FileText, color: 'text-info' },
  titles: { label: 'Finished titles', icon: BookCheck, color: 'text-primary' },
};

/** The choices of a form. The target of a goal for time is in minutes. */
export const GOAL_TYPE_OPTIONS = Object.entries(GOAL_TYPE_CONFIG).map(([value, { label }]) => ({
  value,
  label: value === 'time' ? 'Time (minutes)' : label,
}));
