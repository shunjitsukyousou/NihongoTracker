import type { ReactNode } from 'react';

interface NumberTileProps {
  label: string;
  value: ReactNode;
  /** A complete color class, such as "text-primary". */
  color?: string;
  /** Percent. Without it, the tile has no bar. */
  progress?: number;
  /** The unit, or a detail of the value. */
  children?: ReactNode;
}

/** One number of a title, in the row above its activity. */
export default function NumberTile({ label, value, color = '', progress, children }: NumberTileProps) {
  return (
    <div className="surface-muted min-w-0 space-y-1 p-3">
      <h3 className="text-xs font-medium text-base-content/70">{label}</h3>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
      {progress !== undefined && <progress className="progress progress-accent block w-full" value={progress} max="100" />}
      {children && <div className="text-xs text-base-content/70">{children}</div>}
    </div>
  );
}
