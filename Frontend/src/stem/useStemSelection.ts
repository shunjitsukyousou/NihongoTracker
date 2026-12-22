import { useState, type Dispatch, type SetStateAction } from 'react';
import type { StemLog } from './types';
import { isWaitingId } from './waitingLogs';

const NONE: ReadonlySet<string> = new Set();

export interface StemSelection {
  selected: Set<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
  /** The selected logs that the list shows. */
  chosen: StemLog[];
  selectShown: () => void;
  clear: () => void;
}

/** The selected STEM logs of a list. Another `scope`, such as another filter, starts with none. */
export function useStemSelection(logs: StemLog[], scope: string): StemSelection {
  const [selection, setSelection] = useState({ scope, ids: NONE });
  const ids = selection.scope === scope ? selection.ids : NONE;
  const setSelected: StemSelection['setSelected'] = (update) =>
    setSelection((current) => {
      const old = new Set(current.scope === scope ? current.ids : NONE);
      return { scope, ids: typeof update === 'function' ? update(old) : update };
    });
  return {
    selected: new Set(ids),
    setSelected,
    chosen: logs.filter((log) => ids.has(log._id)),
    selectShown: () => setSelected(new Set(logs.map((log) => log._id).filter((id) => !isWaitingId(id)))),
    clear: () => setSelected(new Set()),
  };
}
