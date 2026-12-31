import type { ICrash } from '../api/breaksApi';
import type { Crash } from './sessionTimer';

export const readCrash = ({ at, restartedAt }: ICrash): Crash => ({
  at: Date.parse(at),
  restartedAt: Date.parse(restartedAt),
});
