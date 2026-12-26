import type { SearchResultType } from '../types';

/**
 * Keeps at most `limit` results in the order of the server, which has the best match first. The
 * types take turns for the places, so many anime do not push out the light novels.
 */
export function limitResults<T extends Pick<SearchResultType, 'type'>>(items: T[], limit: number): T[] {
  const counts = new Map<string, number>();
  const turns = new Map<T, number>();
  for (const item of items) {
    const turn = counts.get(item.type) ?? 0;
    counts.set(item.type, turn + 1);
    turns.set(item, turn);
  }
  const kept = new Set([...items].sort((a, b) => turns.get(a)! - turns.get(b)!).slice(0, limit));
  return items.filter((item) => kept.has(item));
}
