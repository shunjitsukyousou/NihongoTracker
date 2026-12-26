import { useEffect } from 'react';
import BreakSync from './breaks/BreakSync';
import { useUserDataStore } from '../store/userData';
import { syncSessionTimer } from '../store/sessionTimer';
import { onSessionChange } from '../utils/sessionTimer';

/** Keeps the session timer aligned with the saved state, which other windows change too, and with the breaks. */
export default function SessionTimerSync() {
  const userId = useUserDataStore((store) => store.user?._id);

  useEffect(() => {
    syncSessionTimer(userId);
    return onSessionChange(() => syncSessionTimer(userId));
  }, [userId]);

  return userId ? <BreakSync /> : null;
}
