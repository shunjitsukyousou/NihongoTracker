import { Link, useLocation } from 'react-router-dom';
import { isMobileApp } from '../../utils/nativeRuntime';

const TABS = [
  { path: '/stem', label: 'Overview' },
  { path: '/stem/resources', label: 'Resources' },
  { path: '/stem/topics', label: 'Topics' },
  { path: '/stem/logs', label: 'Logs' },
];

/** The second bar of the STEM screens, like `ProfileNavbar`. */
export default function StemNavbar() {
  const { pathname } = useLocation();
  const isActive = (path: string) =>
    pathname === path || (path !== '/stem' && pathname.startsWith(`${path}/`));

  if (isMobileApp())
    return (
      <nav className="tabs tabs-border flex-nowrap bg-base-100 px-2" aria-label="STEM">
        {TABS.map(({ path, label }) => (
          <Link
            key={path}
            to={path}
            aria-current={isActive(path) ? 'page' : undefined}
            className={isActive(path) ? 'tab tab-active flex-1 px-2' : 'tab flex-1 px-2'}
          >
            {label}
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
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
