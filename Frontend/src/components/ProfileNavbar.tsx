import { Link, useLocation } from 'react-router-dom';

function ProfileNavbar({ username }: { username: string | undefined }) {
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === `/user/${username}/`) {
      // For overview, match exact path or path ending with username
      return (
        location.pathname === path || location.pathname === `/user/${username}`
      );
    }
    return location.pathname === path;
  };
  const tabClass = (path: string) =>
    isActive(path)
      ? 'active bg-primary text-primary-content flex min-h-11 items-center justify-center whitespace-nowrap'
      : 'flex min-h-11 items-center justify-center whitespace-nowrap';

  return (
    <div className="navbar min-h-12 w-full min-w-0 bg-base-100">
      <div className="mx-auto min-w-0">
        <ul className="menu menu-horizontal justify-center gap-1 px-0 md:gap-5 md:px-2">
          <li>
            <Link
              to={`/user/${username}/`}
              className={tabClass(`/user/${username}/`)}
            >
              Overview
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/stats`}
              className={tabClass(`/user/${username}/stats`)}
            >
              Stats
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/wrapped`}
              className={tabClass(`/user/${username}/wrapped`)}
            >
              Wrapped
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/story`}
              className={tabClass(`/user/${username}/story`)}
            >
              Story
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/list`}
              className={tabClass(`/user/${username}/list`)}
            >
              Immersion List
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/lists`}
              className={tabClass(`/user/${username}/lists`)}
            >
              Lists
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/goals`}
              className={tabClass(`/user/${username}/goals`)}
            >
              Goals
            </Link>
          </li>
          <li>
            <Link
              to={`/user/${username}/achievements`}
              className={tabClass(`/user/${username}/achievements`)}
            >
              Achievements
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default ProfileNavbar;
