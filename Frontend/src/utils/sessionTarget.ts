import { numberText } from './numberText';
import { plural } from './plural';

export type TargetKind = 'minutes' | 'chars' | 'exercises';

export interface SessionTarget {
  kind: TargetKind;
  amount: number;
  /** The session that the target belongs to. Null waits for the next session. */
  session: string | null;
  /** The session that a reset ended. A window can show it for a moment longer, and it must not take the target back. */
  left?: string;
}

/** A session with its numbers so far. It has only the kinds that somebody counts for it. */
export interface TargetSource {
  /** Null before a session starts. */
  session: string | null;
  amounts: Partial<Record<TargetKind, number>>;
}

export const TARGET_LIMITS: Record<TargetKind, number> = { minutes: 24 * 60, chars: 999_999, exercises: 999 };

export const TARGET_LABELS: Record<TargetKind, string> = {
  minutes: 'Minutes',
  chars: 'Characters',
  exercises: 'Exercises',
};

const KEY = 'nihongo:session-target';
const listeners = new Set<() => void>();

export function parseTarget(raw: string | null): SessionTarget | null {
  if (!raw) return null;
  try {
    const { kind, amount, session, left } = JSON.parse(raw) as SessionTarget;
    if (!(kind in TARGET_LIMITS) || !(amount >= 1 && amount <= TARGET_LIMITS[kind])) return null;
    if (typeof session === 'string') return { kind, amount, session };
    return { kind, amount, session: null, ...(typeof left === 'string' ? { left } : {}) };
  } catch {
    return null;
  }
}

/** The saved text, which stays the same until a change. */
export function savedTarget() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveTarget(target: SessionTarget | null) {
  try {
    if (target) localStorage.setItem(KEY, JSON.stringify(target));
    else localStorage.removeItem(KEY);
  } catch {
    /* Storage can be unavailable. The session then has no target. */
  }
  listeners.forEach((listener) => listener());
}

/** Calls the listener when this or another window changes the target. */
export function onTargetChange(listener: () => void) {
  listeners.add(listener);
  const onStorage = ({ key }: StorageEvent) => {
    if (key === KEY || key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** The target of a session: its own one, or a waiting one of a kind that the session counts. */
export function targetFor(target: SessionTarget | null, { session, amounts }: TargetSource): SessionTarget | null {
  if (!target) return null;
  if (target.session !== null) return target.session === session ? target : null;
  if (target.left !== undefined && target.left === session) return null;
  return target.kind in amounts ? target : null;
}

/** The target after a reset of its session. It waits for the new one. */
export function targetAfterReset(target: SessionTarget | null, ended: string): SessionTarget | null {
  return target?.session === ended ? { kind: target.kind, amount: target.amount, session: null, left: ended } : target;
}

/** The amount so far. A started minute does not count yet. */
export const reachedAmount = ({ kind }: SessionTarget, { amounts }: TargetSource) => Math.floor(amounts[kind] ?? 0);

/** Such as "12 of 45 min". */
export function targetText({ kind, amount }: SessionTarget, reached: number): string {
  const unit = {
    minutes: 'min',
    chars: plural(amount, 'character', 'characters'),
    exercises: plural(amount, 'exercise', 'exercises'),
  }[kind];
  return `${numberText(reached)} of ${numberText(amount)} ${unit}`;
}

/** The amount that the user typed. Null when it is not a whole number in the limits. */
export function readAmount(kind: TargetKind, text: string): number | null {
  const number = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return number >= 1 && number <= TARGET_LIMITS[kind] ? number : null;
}
