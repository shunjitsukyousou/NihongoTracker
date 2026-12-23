import { useQuery } from '@tanstack/react-query';
import { getPhoneAccessFn } from '../api/phoneApi';

export const PHONE_ACCESS_KEY = ['phoneAccess'];

/**
 * The phones of this computer. `data` is null in the browser of a phone, and undefined until the
 * server answers. `isPairing` reads often, while the user looks at the code.
 */
export function usePhoneAccess(isPairing = false) {
  return useQuery({
    queryKey: PHONE_ACCESS_KEY,
    queryFn: getPhoneAccessFn,
    refetchInterval: ({ state }) => (isPairing ? 2000 : state.data?.problem ? 10_000 : false),
  });
}
