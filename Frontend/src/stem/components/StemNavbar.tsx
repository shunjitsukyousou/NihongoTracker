import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isMobileApp } from '../../utils/nativeRuntime';
import { useDueReviews } from '../useDueReviews';

const TABS = [
  { path: '/stem', label: 'Overview' },
  { path: '/stem/reviews', label: 'Reviews' },
  { path: '/stem/resources', label: 'Resources' },
  { path: '/stem/topics', label: 'Topics' },
  { path: '/stem/logs', label: 'Logs' },
  { path: '/stem/stats', label: 'Statistics' },
];

/** The second bar of the STEM screens, like `ProfileNavbar`. */
export default function StemNavbar() {
  const { pathname } = useLocation();
  const { count } = useDueReviews();
  const barRef = useRef<HTMLElement>(null);
  // The tabs are wider than the phone, so the open one can be outside.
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
    pathname === path || (path !== '/stem' && pathname.startsWith(`${path}/`));

  if (isMobileApp())
    return (
      <nav ref={barRef} className="tabs tabs-border flex-nowrap overflow-x-auto bg-base-100 px-1" aria-label="STEM">
        {TABS.map(({ path, label }) => (
          <Link
            key={path}
            to={path}
            aria-current={isActive(path) ? 'page' : undefined}
            className={isActive(path) ? 'tab tab-active shrink-0 grow gap-1 px-2' : 'tab shrink-0 grow gap-1 px-2'}
          >
            {label}
            {badge(path)}
          </Link>
        ))}
      </nav>
    );
  return (
    <nav className="navbar min-h-12 w-full min-w-0 overflow-x-auto bg-base-100" aria-label="STEM">
      <ul className="menu menu-horizontal mx-auto flex-nowrap gap-2 px-2 md:gap-5">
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
