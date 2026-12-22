import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

const INDENT = ['pl-3', 'pl-9', 'pl-15'];

/** A line of a dialog that selects from a tree. */
export default function SelectRow({
  name,
  path,
  leading,
  depth,
  checked,
  disabled = false,
  onPress,
}: {
  name: string;
  path?: string;
  /** Such as the color of a topic. */
  leading?: ReactNode;
  depth: number;
  checked?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      disabled={disabled}
      onClick={onPress}
      className={`flex min-h-10 w-full items-center gap-2.5 rounded-field py-1.5 pr-3 text-left text-sm transition-colors enabled:cursor-pointer enabled:hover:bg-base-200 focus-visible:bg-base-200 disabled:opacity-40 ${INDENT[depth] ?? INDENT[2]} ${checked ? 'bg-primary/10 font-medium' : ''}`}
    >
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{name}</span>
        {path && (
          <span className="block truncate text-xs font-normal text-base-content/70">{path}</span>
        )}
      </span>
      {checked && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
    </button>
  );
}
