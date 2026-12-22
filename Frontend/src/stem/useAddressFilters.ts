import { useSearchParams } from 'react-router-dom';

/** Keeps the filters of a list in the address, so Back returns to the same list. */
export function useAddressFilters() {
  const [params, setParams] = useSearchParams();
  const set = (name: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  return { params, set, setParams };
}
