import { useSyncExternalStore } from 'react';
import { onSpeedChoice, showsSpeed } from '../utils/smallWindow';

/** The choice of the user to see the reading speed in the small window. Each window follows it. */
export const useShowsSpeed = () => useSyncExternalStore(onSpeedChoice, showsSpeed);
