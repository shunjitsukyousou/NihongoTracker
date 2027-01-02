import { Outlet } from 'react-router-dom';
import FinishCardHost from './FinishCardHost';
import LogCelebrationHost from './LogCelebrationHost';
import { ConfirmDialogHost } from './ui/ConfirmDialog';
import RewardRevealHost from './rewards/RewardRevealHost';
import SessionTimerSync from './SessionTimerSync';
import TitleContextMenuHost from './title/TitleContextMenuHost';
import TitleSelection from './title/TitleSelection';

/**
 * Outermost layout: sits above the main <App> shell, so the log celebration and
 * rewards can fire from anywhere in the app.
 */
export default function RootLayout() {
  return (
    <>
      <LogCelebrationHost />
      <FinishCardHost />
      <RewardRevealHost />
      <SessionTimerSync />
      <Outlet />
      <TitleSelection />
      <TitleContextMenuHost />
      <ConfirmDialogHost />
    </>
  );
}
