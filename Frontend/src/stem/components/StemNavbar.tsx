import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useDueReviews } from '../useDueReviews';

const TABS = [
  { path: '/stem', label: 'Overview' },
  { path: '/stem/map', label: 'Map' },
  { path: '/stem/reviews', label: 'Reviews' },
  { path: '/stem/resources', label: 'Resources' },
  { path: '/stem/topics', label: 'Topics' },
  { path: '/stem/notes', label: 'Notes' },
  { path: '/stem/logs', label: 'Logs' },
  { path: '/stem/stats', label: 'Statistics' },
];

/** The pages that belong to the reviews. */
const REVIEW_PAGES = ['/stem/practice', '/stem/mistakes', '/stem/cards'];

/** The second bar of the STEM screens, like `ProfileNavbar`. */
export default function StemNavbar() {
  const { pathname } = useLocation();
  const { count } = useDueReviews();
  const barRef = useRef<HTMLElement>(null);
  // The tabs are wider than a phone, so the open one can be outside.
  useEffect(() => {
    const bar = barRef.current;
    const tab = bar?.querySelector<HTMLElement>('[aria-current]');
    if (bar && tab) bar.scrollLeft = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);
  const badge = (path: string) =>
    path === '/stem/reviews' &&
    count > 0 && (
      <span className="badge badge-primary badge-sm" aria-label={`${count} due`}>
        {count}
      </span>
    );
  const isActive = (path: string) =>
    pathname === path || (path === '/stem/reviews' && REVIEW_PAGES.includes(pathname)) || (path !== '/stem' && pathname.startsWith(`${path}/`));

  return (
    <nav className="navbar min-h-12 w-full min-w-0 bg-base-100" aria-label="STEM">
      <ul className="menu menu-horizontal mx-auto justify-center gap-1 px-0 md:gap-5 md:px-2">
        {TABS.map(({ path, label }) => (
          <li key={path}>
            <Link
              to={path}
              aria-current={isActive(path) ? 'page' : undefined}
              className={
                isActive(path)
                  ? 'active bg-primary text-primary-content flex min-h-11 items-center justify-center whitespace-nowrap'
                  : 'flex min-h-11 items-center justify-center whitespace-nowrap'
              }
            >
              {label}
              {badge(path)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
