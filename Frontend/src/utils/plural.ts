/** Picks the English singular or plural form of a text. */
export function plural(count: number, one: string, other: string): string {
  return count === 1 ? one : other;
}
