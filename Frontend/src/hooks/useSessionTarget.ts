import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { onTargetChange, parseTarget, savedTarget, saveTarget, targetFor, type TargetSource } from '../utils/sessionTarget';

/** The target of a session. A waiting target becomes the one of this session. */
export function useSessionTarget(source: TargetSource) {
  const saved = useSyncExternalStore(onTargetChange, savedTarget);
  const all = useMemo(() => parseTarget(saved), [saved]);
  const target = targetFor(all, source);
  const { session } = source;
  useEffect(() => {
    if (!target || session === null || target.session !== null) return;
    saveTarget({ kind: target.kind, amount: target.amount, session });
  }, [target, session]);
  return target;
}
