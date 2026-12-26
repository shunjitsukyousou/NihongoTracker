/** A smaller difference is only noise. */
const SAME_PERCENT = 5;

/** The difference between two speeds, such as "12% faster". */
export function paceText(speed: number, usual: number): string {
  const percent = Math.round((speed / usual - 1) * 100);
  if (Math.abs(percent) < SAME_PERCENT) return 'Usual speed';
  return percent > 0 ? `${percent}% faster` : `${-percent}% slower`;
}
