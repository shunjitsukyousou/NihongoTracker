import { isAxiosError } from 'axios';

const RETRIES = 3;

/** Tries a failed query again, but not for a missing item, because that answer stays the same. */
export const shouldRetry = (failures: number, error: unknown) =>
  failures < RETRIES && !(isAxiosError(error) && error.response?.status === 404);
