import { useQueries } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import type { IBrowseOption } from '../../api/browseApi';
import { isSameValue, type ChosenValue, type ChosenValues } from '../../utils/browseFilters';
import { optionValue } from './optionValue';

const MIN_LENGTH = 2;
const EACH = 3;

export interface HintSource {
  label: string;
  queryKey: unknown[];
  load: (text: string) => Promise<IBrowseOption[]>;
  chosen: ChosenValues;
  onChoose: (value: ChosenValue) => void;
}

/** Offers the tags and the makers with the text of the search as filters. */
export default function ValueHints({ text, sources }: { text: string; sources: HintSource[] }) {
  const answers = useQueries({
    queries: sources.map(({ queryKey, load }) => ({
      queryKey: ['browse', 'options', ...queryKey, text],
      queryFn: () => load(text),
      enabled: text.length >= MIN_LENGTH,
      staleTime: 10 * 60 * 1000,
      // The search of the titles shows the error.
      retry: false,
    })),
  });
  const hints = sources.flatMap(({ label, chosen, onChoose }, index) => {
    const values = (answers[index].data ?? []).map(optionValue);
    const open = values.filter((value) => !chosen.some((other) => isSameValue(other.value, value)));
    return open.slice(0, EACH).map((value) => ({ label, value, onChoose }));
  });
  if (hints.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Filters for this text">
      {hints.map(({ label, value, onChoose }) => (
        <li key={`${label}:${value.id ?? value.name}`}>
          <button type="button" className="btn btn-sm" onClick={() => onChoose(value)}>
            <Plus className="size-4" aria-hidden="true" />
            <span className="font-normal text-base-content/70">{label}</span>
            {value.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
