import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { useUserDataStore } from '../store/userData';
import { refreshSessionTimer, syncSessionTimer } from '../store/sessionTimer';
import { onSessionChange } from '../native/sessionTimer';
import { isNativeApp } from '../utils/nativeRuntime';

/**
 * Keep the session timer store aligned with the saved state. The notification of the phone and other
 * windows of the browser change it too.
 */
export default function SessionTimerSync() {
  const userId = useUserDataStore((store) => store.user?._id);

  useEffect(() => {
    void syncSessionTimer(userId);
    const stop = onSessionChange(() => void syncSessionTimer(userId));
    if (!isNativeApp()) return stop;
    const handle = App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void syncSessionTimer(userId);
    });
    return () => {
      stop();
      void handle.then((listener) => listener.remove());
    };
  }, [userId]);

  // Show the notification again after a reboot.
  useEffect(() => {
    if (userId && isNativeApp()) void refreshSessionTimer().then(() => syncSessionTimer(userId));
  }, [userId]);

  return null;
}
