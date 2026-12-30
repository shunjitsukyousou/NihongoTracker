import { useState, type KeyboardEvent } from 'react';
import type { DeckNode } from './deckTree';

/** The choice in a list of suggestions below or above a field, with the arrow keys. */
export function useSuggestions(items: DeckNode[], onPick: (node: DeckNode) => void) {
  const [active, setActive] = useState(-1);
  const [isClosed, setIsClosed] = useState(false);
  const shown = isClosed ? [] : items;
  const pick = (node: DeckNode) => {
    setActive(-1);
    onPick(node);
  };
  /** Gives true when the list took the key. */
  const onKeyDown = (event: KeyboardEvent, takesEnter = false) => {
    if (!shown.length || event.nativeEvent.isComposing) return false;
    const chosen = shown[active];
    if (event.key === 'ArrowDown') setActive((active + 1) % shown.length);
    else if (event.key === 'ArrowUp') setActive((active <= 0 ? shown.length : active) - 1);
    else if (event.key === 'Tab' && !event.shiftKey) pick(chosen ?? shown[0]);
    else if (event.key === 'Enter' && (chosen || takesEnter)) pick(chosen ?? shown[0]);
    else if (event.key === 'Escape') setIsClosed(true);
    else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  /** Call it after each change of the text. */
  const reset = () => {
    setActive(-1);
    setIsClosed(false);
  };
  return { shown, active, pick, onKeyDown, reset };
}
