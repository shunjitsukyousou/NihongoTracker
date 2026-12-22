import { Timer } from 'lucide-react';
import type { TimerStart } from './StartTimerModal';
import { useStartTimer } from '../useStartTimer';

export default function StartTimerButton({ start, className }: { start?: TimerStart; className: string }) {
  const { label, open, dialog } = useStartTimer();
  return (
    <>
      <button type="button" className={className} onClick={() => open(start)}>
        <Timer className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
      {dialog}
    </>
  );
}
