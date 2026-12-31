import type { TargetSource } from './sessionTarget';

/** The numbers of a play session for its target. */
export const playTargetSource = (session: { _id: string | null; seconds: number; characters?: number }): TargetSource => ({
  session: session._id && `play:${session._id}`,
  amounts: { minutes: session.seconds / 60, chars: session.characters ?? 0 },
});

/** The minutes of a measured time, with at least one. */
export const measuredMinutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));

/** The time that the program tracker or Anki measured. */
export function formatPlayTime(seconds: number) {
  const minutes = measuredMinutes(seconds);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
