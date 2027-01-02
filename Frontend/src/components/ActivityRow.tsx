import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { minutesText } from '../stem/labels';

interface ActivityRowProps {
  ariaLabel: string;
  cover: ReactNode;
  title: string;
  lang?: string;
  to?: string;
  /** The parts of the line below the title. */
  facts: ReactNode[];
  /** A literal class with the color of the kind of log. */
  dot: string;
  minutes?: number | null;
  xp?: ReactNode;
  menu?: ReactNode;
  /** What follows the facts, such as a note. */
  children?: ReactNode;
}

/** One entry of the activity. */
export default function ActivityRow({ ariaLabel, cover, title, lang, to, facts, dot, minutes, xp, menu, children }: ActivityRowProps) {
  return (
    <article aria-label={ariaLabel} className="flex items-center gap-3 rounded-field px-2 py-2 hover:bg-base-200/60 sm:px-3">
      {to ? (
        // The title is the same link, so the keyboard and screen readers skip this one.
        <Link to={to} tabIndex={-1} aria-hidden="true" className="shrink-0">
          {cover}
        </Link>
      ) : (
        cover
      )}
      <div className="min-w-0 flex-1">
        <h4 className="truncate font-semibold" lang={lang} title={title}>
          {to ? (
            <Link to={to} className="hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </h4>
        <div className="text-sm text-base-content/70 tabular-nums">
          <span aria-hidden="true" className={`mr-2 inline-block h-2 w-2 rounded-full ${dot}`} />
          {facts.filter(Boolean).map((fact, index) => (
            <span key={index}>
              {index > 0 && ' · '}
              {fact}
            </span>
          ))}
        </div>
        {children}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        {Boolean(minutes) && <p className="font-semibold">{minutesText(minutes!)}</p>}
        {xp && <div className="text-xs text-base-content/70">{xp}</div>}
      </div>
      {menu}
    </article>
  );
}
