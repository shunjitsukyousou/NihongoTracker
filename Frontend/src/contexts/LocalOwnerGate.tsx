import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { loadLocalOwnerFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import QueryError from '../components/ui/QueryError';
import PhoneConnect from '../components/PhoneConnect';
import { PageLoader } from '../components/ui/Spinner';

const isUnknownPhone = (error: unknown) => isAxiosError(error) && error.response?.status === 401;

/**
 * Loads the owner. `App` shows it in place of each page until the owner is known, so a page always
 * has a user. The browser of a phone first connects to the computer.
 */
function LocalOwnerGate() {
  const setUser = useUserDataStore((state) => state.setUser);
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['localOwner'],
    queryFn: loadLocalOwnerFn,
    retry: (count, failure) => count < 1 && !isUnknownPhone(failure),
  });

  useEffect(() => {
    if (data) setUser(data);
  }, [data, setUser]);

  if (isUnknownPhone(error)) return <PhoneConnect />;
  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <QueryError error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  return <PageLoader />;
}

export default LocalOwnerGate;
