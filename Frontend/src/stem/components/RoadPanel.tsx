import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router-dom';
import { Check, History, X } from 'lucide-react';
import { BTN } from '../../components/ui/buttons';
import { DONE_COLOR, LOOKS, type Look } from '../roadLooks';

export interface PanelRow {
  id: string;
  name: string;
  detail: string;
  look: Look;
  /** The number of the stop on the road. */
  number?: number;
  onPick: () => void;
}

export interface PanelList {
  title: string;
  rows: PanelRow[];
}

interface RoadPanelProps {
  title: string;
  detail: string;
  /** The page with the numbers of this topic. */
  to: string;
  actions?: ReactNode;
  lists: PanelList[];
  /** Only a panel over the road can close. */
  onClose?: () => void;
  ref?: Ref<HTMLElement>;
  /** The place of a panel over the road. */
  top?: number;
}

/** What the picked stop needs first, and where it leads. */
export default function RoadPanel({ title, detail, to, actions, lists, onClose, ref, top }: RoadPanelProps) {
  return (
    <aside
      ref={ref}
      aria-label={title}
      className={onClose ? 'surface-raised absolute inset-x-2 z-10' : 'surface follow-site-header min-w-0 flex-[1_1_18rem] lg:sticky lg:top-[calc(var(--site-header-offset)+1rem)] lg:max-h-[calc(100dvh-var(--site-header-offset)-2rem)] lg:overflow-y-auto'}
      style={onClose ? { top } : undefined}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h2 className="text-xl leading-tight font-semibold break-words">{title}</h2>
          <p className="mt-1 text-sm text-base-content/70 tabular-nums">{detail}</p>
        </div>
        {onClose && (
          <button type="button" className={BTN.close} aria-label="Close" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-5 pb-4">
        {actions}
        <Link to={to} className={BTN.action}>
          Open topic
        </Link>
      </div>
      {lists
        .filter(({ rows }) => rows.length > 0)
        .map(({ title: name, rows }) => (
          <section key={name} aria-label={name} className="border-t border-base-300 px-2 py-3">
            <h3 className="px-3 pb-1 text-sm font-semibold">{name}</h3>
            <ul>
              {rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={row.onPick}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-field px-3 py-1.5 text-left hover:bg-base-200/60"
                  >
                    <LookMark look={row.look} number={row.number} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-tight break-words">{row.name}</span>
                      <span className="block text-xs text-base-content/70 tabular-nums">{row.detail}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </aside>
  );
}

/** A small stop, as in the legend and the lists. */
export function LookMark({ look, number }: { look: Look; number?: number }) {
  const ring = look === 'progress' ? 'var(--color-accent)' : LOOKS[look].ring;
  return (
    <span
      aria-hidden="true"
      className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-3 text-[0.6875rem] font-bold tabular-nums"
      style={{ borderColor: ring, background: look === 'solid' ? DONE_COLOR : undefined, color: look === 'solid' ? 'white' : undefined }}
    >
      {look === 'solid' ? <Check className="h-3 w-3" strokeWidth={4} /> : look === 'fading' ? <History className="h-3 w-3" /> : number}
    </span>
  );
}
