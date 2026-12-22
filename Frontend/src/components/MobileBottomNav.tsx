import { House, Plus, NotebookPen, UserRound } from 'lucide-react';
import { isMobileApp } from '../utils/nativeRuntime';
import { Link, useLocation } from 'react-router-dom';
import CreateLogButton from './CreateLogButton';
import { useUserDataStore } from '../store/userData';

function MobileBottomNav() {
  const user = useUserDataStore((state) => state.user);
  const { pathname } = useLocation();

  if (!user) return null;

  const profilePath = `/user/${user.username}`;
  const destinations = [
    {
      to: '/',
      label: 'Home',
      icon: House,
      active: pathname === '/',
    },
    {
      to: '/log',
      label: 'Log',
      icon: Plus,
      active: pathname === '/log' || pathname === '/stem/log',
    },
    {
      to: profilePath,
      label: 'Profile',
      icon: UserRound,
      active: pathname === profilePath || pathname.startsWith(`${profilePath}/`),
    },
  ];
  if (isMobileApp()) {
    destinations[1] = { to: '/records', label: 'Logs', icon: NotebookPen, active: pathname === '/records' };
  }

  return (
    <nav
      className={isMobileApp() ? 'mobile-bottom-dock dock dock-md' : 'mobile-bottom-dock dock dock-md md:hidden'}
      aria-label="Primary navigation"
    >
      {destinations.map(({ to, label, icon: Icon, active }) => to === '/log' ? (
        <CreateLogButton key={to} className={active ? 'dock-active text-primary' : ''} active={active}>
          <Icon className="h-5 w-5" aria-hidden="true" />
          <span className="dock-label">{label}</span>
        </CreateLogButton>
      ) : (
        <Link
          key={to}
          to={(() => {
            if (!isMobileApp() || to === '/') return to;
            const tab = to === profilePath ? 'profile' : to.slice(1);
            try { return sessionStorage.getItem(`nihongo:native:${user._id}:tab:${tab}`) || to; } catch { return to; }
          })()}
          className={active ? 'dock-active text-primary' : ''}
          aria-current={active ? 'page' : undefined}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
          <span className="dock-label">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export default MobileBottomNav;
