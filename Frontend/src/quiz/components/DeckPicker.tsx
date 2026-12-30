import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import Button from '../../components/ui/Button';
import { isWithin, nodesAbove, pathText, searchDecks, type DeckIndex } from '../deckTree';
import { useSuggestions } from '../useSuggestions';
import DeckSuggestions from './DeckSuggestions';

const MAX_SHOWN = 8;

interface DeckPickerProps {
  id: string;
  index: DeckIndex;
  /** The quiz that needs a place. It cannot go inside itself. */
  deckId?: string;
  value: string | null;
  onChange: (id: string | null) => void;
}

/** Chooses the quiz that holds another one. */
export default function DeckPicker({ id, index, deckId, value, onChange }: DeckPickerProps) {
  const [query, setQuery] = useState('');
  const found = useMemo(() => {
    const nodes = query.trim() ? searchDecks(index, query) : index.tops;
    return nodes.filter((node) => !deckId || !isWithin(node, deckId)).slice(0, MAX_SHOWN);
  }, [index, query, deckId]);
  const [isOpen, setIsOpen] = useState(false);
  const list = useSuggestions(isOpen ? found : [], (node) => {
    onChange(node.deck._id);
    setQuery('');
    setIsOpen(false);
  });
  const chosen = value ? index.byId.get(value) : undefined;
  if (chosen) {
    return (
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 break-words">{pathText([...nodesAbove(chosen), chosen])}</span>
        <Button size="sm" appearance="ghost" shape="square" id={id} aria-label="Choose another place" onClick={() => onChange(null)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }
  return (
    <>
      <input
        id={id}
        className="input w-full focus:input-primary"
        autoComplete="off"
        placeholder="Search a quiz"
        aria-autocomplete="list"
        aria-controls={`${id}-list`}
        aria-activedescendant={list.active >= 0 ? `${id}-list-${list.active}` : undefined}
        value={query}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
          list.reset();
        }}
        onKeyDown={(event) => {
          // Without a text, Tab goes to the next field.
          if (event.key === 'Tab' && !query.trim() && list.active < 0) return;
          list.onKeyDown(event, Boolean(query.trim()));
        }}
      />
      <DeckSuggestions id={`${id}-list`} list={list} className="mt-1" />
    </>
  );
}
