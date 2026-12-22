import { Outlet } from 'react-router-dom';
import AchievementRevealHost from './achievements/AchievementRevealHost';
import LogCelebrationHost from './LogCelebrationHost';
import OfflineSyncStatus from './OfflineSyncStatus';
import { ConfirmDialogHost } from './ui/ConfirmDialog';
import NativeAppLifecycle from './NativeAppLifecycle';
import NativeWidgetSync from '../native/NativeWidgetSync';
import NativeSessionTimerSync from '../native/NativeSessionTimerSync';
import { isMobileApp, isNativeApp } from '../utils/nativeRuntime';

/**
 * Outermost layout: sits above the main <App> shell, so the log celebration and
 * achievement reveal can fire from anywhere in the app.
 */
export default function RootLayout() {
  return (
    <>
      <LogCelebrationHost />
      <AchievementRevealHost />
      <OfflineSyncStatus />
      <NativeAppLifecycle />
      {isNativeApp() && <NativeWidgetSync />}
      {isMobileApp() && <NativeSessionTimerSync />}
      <Outlet />
      {/* The Back button of the phone closes the last open dialog of the page, so the question is last. */}
      <ConfirmDialogHost />
    </>
  );
}
