import { Check, X } from 'lucide-react';
import type { AttemptResult } from '../types';

/** The result of a try. The icon and its name say the same as the color. */
export default function ResultMark({ result }: { result: AttemptResult }) {
  return result === 'right' ? (
    <Check className="h-4 w-4 shrink-0 text-success" role="img" aria-label="Right" />
  ) : (
    <X className="h-4 w-4 shrink-0 text-error" role="img" aria-label="Wrong" />
  );
}
