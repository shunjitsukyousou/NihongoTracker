import { Link, useLocation } from 'react-router-dom';
import { useUserDataStore } from '../store/userData';
import { useState } from 'react';
import { Ellipsis, Settings } from 'lucide-react';
import { isMobileApp } from '../utils/nativeRuntime';
import Button from './ui/Button';
import Modal from './ui/Modal';
import { useFeatureFlags } from '../hooks/useFeatureFlags';

const TAB_LABELS = {
  stats: 'Stats',
  overview: 'Overview',
  goals: 'Goals',
  lists: 'Lists',
  achievements: 'Achievements',
  wrapped: 'Wrapped',
};

function ProfileNavbar({ username }: { username: string | undefined }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const loggedUser = useUserDataStore((state) => state.user);
  const isAdmin = loggedUser?.roles?.includes('admin');
  const viewedUsername = username?.toLowerCase();
  const loggedUsername = loggedUser?.username?.toLowerCase();
  const isOwnProfile =
    Boolean(viewedUsername) &&
    Boolean(loggedUsername) &&
    viewedUsername === loggedUsername;
  const featureFlags = useFeatureFlags();
  // Admins see Wrapped before it is turned on, so they can check it.
  const showWrappedTab = featureFlags.wrapped || Boolean(isAdmin);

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

  if (isMobileApp()) return <>
    <nav className="flex items-center bg-base-100 px-2" aria-label="Profile">
      <div className="tabs tabs-border min-w-0 flex-1 flex-nowrap">
        {(['overview', 'stats'] as const).map((tab) => {
          const path = `/user/${username}/${tab === 'overview' ? '' : tab}`;
          return <Link key={tab} to={path} className={isActive(path) ? 'tab tab-active flex-1 px-2' : 'tab flex-1 px-2'}>{TAB_LABELS[tab]}</Link>;
        })}
      </div>
      <Button appearance="ghost" shape="square" aria-label="More" onClick={() => setMoreOpen(true)}><Ellipsis className="h-5 w-5" /></Button>
    </nav>
    <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
      <nav className="flex flex-col gap-2">
        {(['list', 'lists', 'goals', 'achievements', 'wrapped'] as const).filter((tab) => tab !== 'wrapped' || showWrappedTab).map((tab) => <Link key={tab} to={`/user/${username}/${tab}`} className="btn btn-ghost justify-start" onClick={() => setMoreOpen(false)}>{tab === 'list' ? 'Immersion List' : TAB_LABELS[tab]}</Link>)}
        {isOwnProfile && <Link to="/settings" className="btn btn-ghost justify-start" onClick={() => setMoreOpen(false)}><Settings className="h-5 w-5" />Settings</Link>}
      </nav>
    </Modal>
  </>;
  return (
    <div className="navbar min-h-12 w-full min-w-0 overflow-x-auto bg-base-100">
      <div className="mx-auto min-w-max md:min-w-0">
        <ul className="menu menu-horizontal flex-nowrap gap-2 px-2 md:gap-5">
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
          {showWrappedTab && (
            <li>
              <Link
                to={`/user/${username}/wrapped`}
                className={tabClass(`/user/${username}/wrapped`)}
              >
                Wrapped
              </Link>
            </li>
          )}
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
