import { QueryClient, QueryCache } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { toast } from 'react-toastify';
import { getApiErrorMessage } from './utils/apiError';
import { shouldRetry } from './utils/queryRetry';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** Skip the global error toast. The component shows the failure itself. */
      silentError?: boolean;
    };
  }
}

/**
 * A missing route is a feature that the Rust server does not have, and the page of a phone without
 * a pairing asks for the code.
 */
function isExpected(error: unknown) {
  if (!isAxiosError(error)) return false;
  return error.response?.status === 401 || error.response?.data?.code === 'common.routeNotFound';
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: shouldRetry } },
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.meta?.silentError || isExpected(error)) return;
      // `installToastDefaults` shows one toast when several queries fail for the same reason.
      toast.error(getApiErrorMessage(error));
    },
  }),
});

export default queryClient;
