import { Check } from 'lucide-react';
import type { Known } from '../types';

/** The sign of a skill that the user knows. */
export default function KnownMark({ known }: { known?: Known | null }) {
  if (!known) return null;
  return <Check className="h-4 w-4 shrink-0 text-success" role="img" aria-label="Known" />;
}
