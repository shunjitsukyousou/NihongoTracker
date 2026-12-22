interface Source<Item> {
  /** The loaded items. */
  items: Item[];
  dateOf: (item: Item) => string | Date;
  hasMore: boolean;
}

export type Mixed<A, B> = { side: 'first'; item: A } | { side: 'second'; item: B };

interface MixedLogs<A, B> {
  items: Mixed<A, B>[];
  /** The sources that must load more before the list can continue. */
  loadFirst: boolean;
  loadSecond: boolean;
}

/**
 * Joins two lists that load in pages into one list, newest first. A source can still have items
 * between its oldest loaded one and the next page, so the list stops at that date.
 */
export function mixLogs<A, B>(first: Source<A>, second: Source<B>): MixedLogs<A, B> {
  const time = (date: string | Date) => new Date(date).getTime();
  const end = <Item>({ items, dateOf, hasMore }: Source<Item>) =>
    hasMore ? Math.min(Infinity, ...items.map((item) => time(dateOf(item)))) : -Infinity;
  const [firstEnd, secondEnd] = [end(first), end(second)];
  const limit = Math.max(firstEnd, secondEnd);
  const all = [
    ...first.items.map((item) => ({ at: time(first.dateOf(item)), mixed: { side: 'first', item } as Mixed<A, B> })),
    ...second.items.map((item) => ({ at: time(second.dateOf(item)), mixed: { side: 'second', item } as Mixed<A, B> })),
  ];
  return {
    items: all
      .filter(({ at }) => at >= limit)
      .sort((a, b) => b.at - a.at)
      .map(({ mixed }) => mixed),
    loadFirst: first.hasMore && firstEnd === limit,
    loadSecond: second.hasMore && secondEnd === limit,
  };
}
