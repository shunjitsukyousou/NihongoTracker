import { useEscape } from '../../hooks/useEscape';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import Button from '../ui/Button';

interface ResetQuestionProps {
  seconds: number;
  loading: boolean;
  onReset: () => void;
  onCancel: () => void;
}

/** Asks in the bar itself, because a dialog has no place in this window. */
export default function ResetQuestion({ seconds, loading, onReset, onCancel }: ResetQuestionProps) {
  useEscape(onCancel);
  return (
    <div className="flex min-h-0 flex-1 items-center gap-1 px-2" role="alertdialog" aria-labelledby="reset-question">
      <p id="reset-question" className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums">
        Reset {formatSessionTime(seconds)}?
      </p>
      {/* A press of Enter for the game must not reset the time. */}
      <Button appearance="ghost" size="xs" autoFocus onClick={onCancel}>
        Cancel
      </Button>
      <Button variant="error" size="xs" loading={loading} onClick={onReset}>
        Reset
      </Button>
    </div>
  );
}
