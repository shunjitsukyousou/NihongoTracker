import { AxiosError } from 'axios';
import { catalogText } from '../text/catalog';
import errors from '../text/errors.json';

interface ApiErrorBody {
  message?: string;
  code?: string;
  params?: Record<string, string | number>;
}

/**
 * Turns any thrown value from an API call into a message to show the user.
 *
 * Order matters:
 *  1. the text of the server's error `code` in `text/errors.json`.
 *  2. the server's own `message`, for a code that this client does not know.
 *  3. the fallback text of the caller.
 */
export function getApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (error instanceof AxiosError) {
    const body = error.response?.data as ApiErrorBody | undefined;
    const known = body?.code && catalogText(errors, body.code, body.params);
    if (known) return known;
    if (body?.message) return body.message;

    // Axios writes its own technical text, such as "Request failed with status code 500".
    if (!error.response) return 'NihongoTracker does not answer. Check that it is open on your computer and try again.';
    if (error.response.status >= 500) return 'The server could not complete the request. Please try again.';
    return fallback;
  }

  if (error instanceof Error && error.message) return error.message;

  return fallback;
}
