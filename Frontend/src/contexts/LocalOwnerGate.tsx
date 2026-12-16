import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadLocalOwnerFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';

/** Loads the local owner account. The app has no sign-in screen. */
function LocalOwnerGate() {
  const setUser = useUserDataStore((state) => state.setUser);
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['localOwner'],
    queryFn: loadLocalOwnerFn,
    retry: 1,
    meta: { persist: false },
  });

  useEffect(() => {
    if (data) setUser(data);
  }, [data, setUser]);

  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <QueryError error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  return <PageLoader />;
}

export default LocalOwnerGate;
