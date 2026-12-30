import { nodesAbove, pathText, sizeText } from '../deckTree';
import { deckLang } from '../language';
import type { useSuggestions } from '../useSuggestions';

interface DeckSuggestionsProps {
  id: string;
  list: ReturnType<typeof useSuggestions>;
  className?: string;
}

export default function DeckSuggestions({ id, list, className = '' }: DeckSuggestionsProps) {
  if (!list.shown.length) return null;
  return (
    <ul id={id} role="listbox" aria-label="Quizzes" className={`surface-raised max-h-72 overflow-y-auto p-1 ${className}`}>
      {list.shown.map((node, index) => {
        const path = pathText(nodesAbove(node));
        return (
          <li
            key={node.deck._id}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === list.active}
            className={
              index === list.active
                ? 'flex cursor-pointer items-baseline gap-3 rounded-field bg-base-content/15 px-3 py-1.5'
                : 'flex cursor-pointer items-baseline gap-3 rounded-field px-3 py-1.5 hover:bg-base-content/10'
            }
            // The field keeps the focus.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => list.pick(node)}
          >
            <span className="shrink-0" lang={deckLang(node.deck)}>{node.deck.title}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-base-content/70">{path}</span>
            <span className="shrink-0 text-xs text-base-content/70">{sizeText(node)}</span>
          </li>
        );
      })}
    </ul>
  );
}
