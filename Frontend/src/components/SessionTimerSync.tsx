import { useEffect } from 'react';
import { useUserDataStore } from '../store/userData';
import { syncSessionTimer } from '../store/sessionTimer';
import { onSessionChange } from '../utils/sessionTimer';

/** Keeps the session timer store aligned with the saved state, which other windows change too. */
export default function SessionTimerSync() {
  const userId = useUserDataStore((store) => store.user?._id);

  useEffect(() => {
    syncSessionTimer(userId);
    return onSessionChange(() => syncSessionTimer(userId));
  }, [userId]);

  return null;
}
