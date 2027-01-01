import { useQueries } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { getVnOptionsFn, type IVnOption, type VnValueKind } from '../../api/browseApi';
import { isSameValue, type VnFilters } from '../../utils/vnFilters';

const KINDS: { kind: VnValueKind; label: string }[] = [
  { kind: 'tags', label: 'Tag' },
  { kind: 'developers', label: 'Developer' },
  { kind: 'writers', label: 'Writer' },
];
const MIN_LENGTH = 2;
const EACH = 3;

/** Offers the tags and the makers with the text of the search as filters. */
export default function VnHints({ filters, onChoose }: {
  filters: VnFilters;
  onChoose: (kind: VnValueKind, value: IVnOption) => void;
}) {
  const answers = useQueries({
    queries: KINDS.map(({ kind }) => ({
      queryKey: ['browse', 'vn-options', kind, filters.q, filters.age],
      queryFn: () => getVnOptionsFn(kind, filters.q, filters.age),
      enabled: filters.q.length >= MIN_LENGTH,
      staleTime: 10 * 60 * 1000,
      // The search of the titles shows the error.
      retry: false,
    })),
  });
  const hints = KINDS.flatMap(({ kind, label }, index) => {
    const isChosen = (option: IVnOption) => filters.values[kind].some(({ value }) => isSameValue(value, option));
    const options = (answers[index].data ?? []).filter((option) => !isChosen(option));
    return options.slice(0, EACH).map((option) => ({ kind, label, option }));
  });
  if (hints.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Filters for this text">
      {hints.map(({ kind, label, option }) => (
        <li key={option.id}>
          <button type="button" className="btn btn-sm" onClick={() => onChoose(kind, option)}>
            <Plus className="size-4" aria-hidden="true" />
            <span className="font-normal text-base-content/70">{label}</span>
            {option.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
