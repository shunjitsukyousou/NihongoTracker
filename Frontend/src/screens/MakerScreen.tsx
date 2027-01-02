import { useEffect } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { getWorksFn } from '../api/mediaSocialApi';
import FavoriteMakerButton from '../components/makers/FavoriteMakerButton';
import TitleCard from '../components/title/TitleCard';
import { buttonClass } from '../components/ui/buttons';
import InfiniteScrollSentinel from '../components/ui/InfiniteScrollSentinel';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { joinWorks, makerRoles, makerSource, workNote } from '../utils/makers';

/** The titles of a person or a studio, the most popular ones first. */
export default function MakerScreen() {
  const { makerId = '' } = useParams();
  const query = useInfiniteQuery({
    queryKey: ['works', makerId],
    queryFn: ({ pageParam }) => getWorksFn(makerId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    staleTime: 60 * 60 * 1000,
    // The page shows the failure with a retry action.
    retry: false,
    meta: { silentError: true },
  });
  const maker = query.data?.pages[0];
  const name = maker && (maker.original ?? maker.name);

  useEffect(() => {
    if (name) document.title = `${name} • NihongoTracker`;
  }, [name]);

  if (!query.data || !maker)
    return (
      <PageContainer>
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : (
          <PageLoader />
        )}
      </PageContainer>
    );

  const { link } = makerSource(makerId);
  const works = joinWorks(query.data.pages.flatMap((page) => page.titles));
  return (
    <PageContainer className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-base-content/70">{makerRoles({ makerId, roles: maker.roles })}</p>
          <h1 className="text-2xl font-bold break-words">{name}</h1>
          {maker.original && <p className="text-sm break-words text-base-content/70">{maker.name}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <FavoriteMakerButton makerId={makerId} />
          {link && (
            <a className={buttonClass({ appearance: 'outline', size: 'sm' })} href={link.url} target="_blank" rel="noopener noreferrer">
              {link.name}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      {works.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6" aria-label="Titles">
          {works.map((work) => (
            <li key={`${work.type}:${work.contentId}`} className="min-w-0">
              <TitleCard item={work}>
                {work.roles.length > 0 && <p>{workNote(work)}</p>}
                <p>{[MEDIA_TYPE_LABELS[work.type], work.year].filter(Boolean).join(' · ')}</p>
              </TitleCard>
            </li>
          ))}
        </ul>
      )}
      {works.length === 0 && !query.hasNextPage && (
        <p className="surface-muted p-6 text-center text-sm text-base-content/70">No titles found.</p>
      )}
      {query.isFetchNextPageError ? (
        <QueryError error={query.error} onRetry={() => void query.fetchNextPage()} retrying={query.isFetchingNextPage} />
      ) : (
        <InfiniteScrollSentinel
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          onLoadMore={() => void query.fetchNextPage()}
        />
      )}
    </PageContainer>
  );
}
