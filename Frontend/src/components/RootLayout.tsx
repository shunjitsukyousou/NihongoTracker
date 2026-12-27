import { Outlet } from 'react-router-dom';
import AchievementRevealHost from './achievements/AchievementRevealHost';
import FinishCardHost from './FinishCardHost';
import LogCelebrationHost from './LogCelebrationHost';
import { ConfirmDialogHost } from './ui/ConfirmDialog';
import SessionTimerSync from './SessionTimerSync';

/**
 * Outermost layout: sits above the main <App> shell, so the log celebration and
 * achievement reveal can fire from anywhere in the app.
 */
export default function RootLayout() {
  return (
    <>
      <LogCelebrationHost />
      <FinishCardHost />
      <AchievementRevealHost />
      <SessionTimerSync />
      <Outlet />
      <ConfirmDialogHost />
    </>
  );
}
