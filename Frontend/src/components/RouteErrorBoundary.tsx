import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouteError } from 'react-router-dom';
import { reportPageErrorFn } from '../api/problemsApi';
import { ReportText } from './ProblemReport';
import {
  getErrorMessage,
  isChunkLoadError,
  recoverFromChunkLoadFailure,
} from '../utils/chunkRecovery';

/** The error with the page and the stack, for the file of the problems. */
function errorDetails(error: unknown, message: string): string {
  const stack = error instanceof Error ? error.stack : '';
  // Some browsers leave the message out of the stack.
  const text = stack?.includes(message) ? stack : [message, stack].filter(Boolean).join('\n');
  return `${window.location.pathname}: ${text || 'Unknown error'}`;
}

export function RouteErrorBoundary() {
  const routeError = useRouteError();
  const message = getErrorMessage(routeError);
  const isChunkError = isChunkLoadError(message);

  useEffect(() => {
    if (isChunkError) {
      recoverFromChunkLoadFailure();
    }
  }, [isChunkError]);

  // A query sends the error once, also when React renders the page twice.
  const details = errorDetails(routeError, message);
  const report = useQuery({
    queryKey: ['pageError', details],
    queryFn: () => reportPageErrorFn(details),
    enabled: !isChunkError,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { silentError: true },
  });

  if (isChunkError) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-xl font-semibold text-base-content">
            Updating app...
          </h1>
          <p className="text-base-content/70">A new version was deployed. Reloading to sync assets.</p>
          <button
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Reload now
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-200 flex items-center justify-center p-6">
      <div className="max-w-2xl space-y-3">
        <h1 className="text-2xl font-semibold text-base-content">
          Unexpected Application Error
        </h1>
        <p className="text-base-content/70 break-words">
          {message || 'Something went wrong while loading this page.'}
        </p>
        {report.isError ? <ReportText text={details} /> : report.data && <ReportText text={report.data} />}
      </div>
    </div>
  );
}
