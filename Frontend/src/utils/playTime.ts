/** The minutes of a measured time, with at least one. */
export const measuredMinutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));

/** The time that the program tracker or Anki measured. */
export function formatPlayTime(seconds: number) {
  const minutes = measuredMinutes(seconds);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
