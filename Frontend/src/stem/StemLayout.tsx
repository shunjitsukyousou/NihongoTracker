import { Outlet } from 'react-router-dom';
import { isMobileApp } from '../utils/nativeRuntime';
import StemNavbar from './components/StemNavbar';

/** All STEM screens except the forms and the timer, with their second bar. */
export default function StemLayout() {
  if (isMobileApp())
    return (
      <>
        <StemNavbar />
        <div>
          <div className="container mx-auto px-4">
            <Outlet />
          </div>
        </div>
      </>
    );
  return (
    <div className="min-h-screen bg-base-200 pt-20">
      <StemNavbar />
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </div>
    </div>
  );
}
