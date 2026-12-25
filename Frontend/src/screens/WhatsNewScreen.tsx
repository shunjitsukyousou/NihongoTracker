import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Megaphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getWhatsNewFn, markWhatsNewSeenFn } from '../api/whatsNewApi';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { buttonClass } from '../components/ui/buttons';

/** The changes of each release. The desktop app starts here after an update. */
export default function WhatsNewScreen() {
  const news = useQuery({
    queryKey: ['whatsNew'],
    queryFn: getWhatsNewFn,
    // The visit marks the changes as seen, so another read during it removes the marks of the new ones.
    staleTime: Infinity,
    gcTime: 0,
    meta: { silentError: true },
  });
  const hasNew = news.data?.releases.some((release) => release.isNew) ?? false;
  useEffect(() => {
    // When this fails, the page only shows once more at the next start.
    if (hasNew) markWhatsNewSeenFn().catch(() => undefined);
  }, [hasNew]);

  return (
    <PageContainer width="md" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <Megaphone className="size-7 text-primary" aria-hidden="true" />
            What's new
          </h1>
          {news.data?.version && <p className="mt-1 text-base-content/80">{`You have version ${news.data.version}`}</p>}
        </div>
        <Link to="/" className={buttonClass({ variant: 'primary', size: 'sm' })}>
          Go to Home
        </Link>
      </div>
      {news.isError ? (
        <QueryError error={news.error} onRetry={() => void news.refetch()} retrying={news.isFetching} />
      ) : news.isPending ? (
        <PageLoader />
      ) : (
        news.data.releases.map((release) => (
          <section key={release.version} className="surface p-5" aria-label={`Version ${release.version}`}>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              {`Version ${release.version}`}
              {release.isNew && <span className="badge badge-primary badge-sm">New</span>}
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              {release.changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </section>
        ))
      )}
    </PageContainer>
  );
}
