import { Outlet, useLocation } from 'react-router-dom';
import StemNavbar from './components/StemNavbar';

/** All STEM screens except the forms and the timer, with their second bar. */
export default function StemLayout() {
  // The road needs the space beside its panel.
  const isMap = useLocation().pathname.startsWith('/stem/map');
  return (
    <div className="min-h-screen bg-base-200 pt-20">
      <StemNavbar />
      <div className={isMap ? 'mx-auto max-w-7xl px-4 py-8' : 'container mx-auto max-w-5xl px-4 py-8'}>
        <Outlet />
      </div>
    </div>
  );
}
