import { useSearchParams } from 'react-router-dom';
import { KEEP_SCROLL } from '../utils/keepScroll';

/** Keeps the filters of a list in the address, so Back returns to the same list. */
export function useAddressFilters() {
  const [params, setParams] = useSearchParams();
  const change = (values: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(values)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      KEEP_SCROLL,
    );
  return {
    params,
    setParams,
    set: (name: string, value: string | null) => change({ [name]: value }),
    clear: (names: string[]) => change(Object.fromEntries(names.map((name) => [name, null]))),
  };
}
