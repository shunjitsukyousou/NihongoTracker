import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadLocalOwnerFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import ConnectScreen from '../native/ConnectScreen';
import { getMobileAccessToken } from '../offline/mobileSession';
import { isNativeApp } from '../utils/nativeRuntime';

/**
 * Loads the owner. `App` and `NativeShell` show it in place of each page until the owner is known, so
 * a page always has a user. The Android app first connects to the computer.
 */
function LocalOwnerGate() {
  const setUser = useUserDataStore((state) => state.setUser);
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['localOwner'],
    queryFn: loadLocalOwnerFn,
    enabled: !isNativeApp() || Boolean(getMobileAccessToken()),
    retry: 1,
    meta: { persist: false },
  });

  useEffect(() => {
    if (data) setUser(data);
  }, [data, setUser]);

  if (isNativeApp() && (error || !getMobileAccessToken()))
    return <ConnectScreen />;
  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <QueryError error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  return <PageLoader />;
}

export default LocalOwnerGate;
