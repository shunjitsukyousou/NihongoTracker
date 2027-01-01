import { CircleCheck, CircleHelp, CircleX, type LucideIcon } from 'lucide-react';
import type { TheoryState } from '../api/notesApi';

/** The states of a theory, in the order of the choice. `note_pages.rs` has the same ones. */
export const THEORY_STATES: { value: TheoryState; label: string; icon: LucideIcon; color: string }[] = [
  { value: 'open', label: 'Open', icon: CircleHelp, color: 'text-base-content/70' },
  { value: 'confirmed', label: 'Confirmed', icon: CircleCheck, color: 'text-success' },
  { value: 'wrong', label: 'Wrong', icon: CircleX, color: 'text-error' },
];

export const theoryState = (state: TheoryState | null | undefined) => THEORY_STATES.find(({ value }) => value === state);
