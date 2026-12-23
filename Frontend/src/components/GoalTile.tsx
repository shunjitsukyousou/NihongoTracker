import type { ReactNode } from 'react';
import { CircleCheck, Pencil, Trash2 } from 'lucide-react';
import { confirmDialog } from '../utils/confirmDialog';
import ActionMenu from './ui/ActionMenu';

interface GoalTileProps {
  /** Names the goal for screen readers and in the question before a delete. */
  name: string;
  title: ReactNode;
  period: string;
  progress: number;
  target: number;
  progressText: string;
  targetText: string;
  boxClass: 'surface' | 'surface-muted';
  onEdit: () => void;
  onDelete: () => void;
  children?: ReactNode;
}

/** A goal in a list, with its progress and its menu. */
export default function GoalTile({
  name,
  title,
  period,
  progress,
  target,
  progressText,
  targetText,
  boxClass,
  onEdit,
  onDelete,
  children,
}: GoalTileProps) {
  const isDone = progress >= target;
  const askDelete = async () => {
    if (await confirmDialog(name, { title: 'Delete this goal?', confirmLabel: 'Delete', destructive: true })) onDelete();
  };
  return (
    <li className={`${boxClass} min-w-0 p-4`} aria-label={name}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium">{title}</p>
          <p className="text-xs text-base-content/70">{period}</p>
        </div>
        {isDone && <CircleCheck className="mt-1 h-5 w-5 shrink-0 text-success" role="img" aria-label="Done" />}
        <ActionMenu
          label={`Options for the goal ${name}`}
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: onEdit },
            { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void askDelete() },
          ]}
        />
      </div>
      <p className="mt-1 text-sm text-base-content/80 tabular-nums">
        <span className="text-xl font-bold text-base-content">{progressText}</span> of {targetText}
      </p>
      <progress
        className={isDone ? 'progress progress-success mt-2 w-full' : 'progress progress-primary mt-2 w-full'}
        value={Math.min(progress, target)}
        max={target}
        aria-label="Progress"
      />
      {children}
    </li>
  );
}
