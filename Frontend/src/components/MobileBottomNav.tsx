import { House, Plus, UserRound } from 'lucide-react';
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

  return (
    <nav
      className="mobile-bottom-dock dock dock-md md:hidden"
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
            return to;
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
