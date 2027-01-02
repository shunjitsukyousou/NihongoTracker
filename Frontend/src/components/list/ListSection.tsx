import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';

interface ListSectionProps {
  label: string;
  icon: LucideIcon;
  iconClass: string;
  /** The number of titles, and what belongs to it. */
  count: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A part of a list of titles. Its heading folds it. */
export default function ListSection({ label, icon: Icon, iconClass, count, isOpen, onToggle, children }: ListSectionProps) {
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <section aria-label={label}>
      <h2 className="mb-3">
        <button
          type="button"
          className="flex cursor-pointer items-center gap-2 py-1 text-lg font-bold"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          <Icon className={`h-5 w-5 ${iconClass}`} aria-hidden="true" />
          {label}
          <span className="text-sm font-normal tabular-nums text-base-content/70">{count}</span>
          <Chevron className="h-4 w-4 text-base-content/70" aria-hidden="true" />
        </button>
      </h2>
      {isOpen && children}
    </section>
  );
}
