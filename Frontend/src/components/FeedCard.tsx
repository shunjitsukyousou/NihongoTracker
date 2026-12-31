import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface FeedCardProps {
  /** The cover of the title, in a left column. */
  cover?: { src: string; href: string; alt: string; blur?: boolean } | null;
  ariaLabel?: string;
  children: ReactNode;
}

/** The frame of a log card. */
export default function FeedCard({ cover, ariaLabel, children }: FeedCardProps) {
  return (
    <article
      aria-label={ariaLabel}
      className="group card card-sm surface relative overflow-visible shadow-sm transition-shadow duration-300 hover:shadow-lg"
    >
      <div
        className={
          cover
            ? 'relative grid min-h-36 grid-cols-[5.75rem_minmax(0,1fr)] sm:grid-cols-[6.5rem_minmax(0,1fr)]'
            : 'relative'
        }
      >
        {cover && (
          <Link
            to={cover.href}
            className="relative min-h-36 overflow-hidden rounded-l-box bg-base-300"
            aria-label={cover.alt}
          >
            <img
              src={cover.src}
              alt={cover.alt}
              loading="lazy"
              className={cover.blur ? 'h-full w-full object-cover blur-md' : 'h-full w-full object-cover'}
            />
          </Link>
        )}
        <div className="card-body min-w-0 gap-0 p-3 sm:p-4">{children}</div>
      </div>
    </article>
  );
}
