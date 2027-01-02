import { useInfiniteQuery } from '@tanstack/react-query';
import type { IBrowseItem, IBrowseResponse } from '../../api/browseApi';
import { plural } from '../../utils/plural';
import InfiniteScrollSentinel from '../ui/InfiniteScrollSentinel';
import QueryError from '../ui/QueryError';
import BrowseCard from './BrowseCard';

/** `beside` leaves room for the filters beside the titles. */
const GRID_CLASSES = {
  full: 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6',
  beside: 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5',
};
export type GridWidth = keyof typeof GRID_CLASSES;

export function BrowseGrid({ items, width = 'full' }: { items: IBrowseItem[]; width?: GridWidth }) {
  return (
    <div className={GRID_CLASSES[width]}>
      {items.map((item) => (
        <BrowseCard key={`${item.type}:${item.contentId}`} item={item} />
      ))}
    </div>
  );
}

export function SkeletonGrid({ count, width = 'full' }: { count: number; width?: GridWidth }) {
  return (
    <div className={GRID_CLASSES[width]} aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index}>
          <div className="skeleton aspect-[2/3] w-full" />
          <div className="skeleton mt-2 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

/** The pages of a search. `showsCount` adds the number of titles above them. */
export function BrowseResults({
  queryKey,
  load,
  width,
  showsCount = false,
}: {
  queryKey: unknown[];
  load: (page: number) => Promise<IBrowseResponse>;
  width?: GridWidth;
  showsCount?: boolean;
}) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    staleTime: 5 * 60 * 1000,
  });

  if (query.isPending) return <SkeletonGrid count={width === 'beside' ? 10 : 12} width={width} />;
  if (query.isError && !query.data) {
    return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  }
  const items = query.data.pages.flatMap((page) => page.items);
  if (!items.length && !query.hasNextPage) {
    return (
      <p className="surface-muted p-6 text-center text-sm text-base-content/70">
        No titles match these filters.
      </p>
    );
  }
  return (
    <div className="space-y-6">
      {showsCount && items.length > 0 && (
        <p className="text-sm text-base-content/70">
          {`${items.length}${query.hasNextPage ? '+' : ''} ${plural(items.length, 'title', 'titles')}`}
        </p>
      )}
      <BrowseGrid items={items} width={width} />
      {query.isFetchNextPageError ? (
        <QueryError error={query.error} onRetry={() => void query.fetchNextPage()} />
      ) : (
        <InfiniteScrollSentinel
          hasNextPage={Boolean(query.hasNextPage)}
          isFetchingNextPage={query.isFetchingNextPage}
          onLoadMore={() => void query.fetchNextPage()}
        />
      )}
    </div>
  );
}
