import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReplaceSessionModal from '../components/ReplaceSessionModal';
import { useImmersionSession, useProblemTimer } from '../store/sessionTimer';
import StartTimerModal, { type TimerStart } from './components/StartTimerModal';

/** Starts the problem timer, or opens the one that is active. Render `dialog`. */
export function useStartTimer() {
  const navigate = useNavigate();
  const active = useProblemTimer();
  const immersion = useImmersionSession();
  const [start, setStart] = useState<TimerStart | null>(null);
  const [replaces, setReplaces] = useState(false);
  const close = () => {
    setStart(null);
    setReplaces(false);
  };
  const asks = Boolean(start && immersion && !replaces);
  return {
    label: active ? 'Open timer' : 'Start timer',
    open: (from: TimerStart = {}) => (active ? navigate('/stem/session') : setStart(from)),
    dialog: start && (
      <>
        <ReplaceSessionModal open={asks} onClose={close} onReplace={() => setReplaces(true)} />
        {!asks && <StartTimerModal start={start} onClose={close} />}
      </>
    ),
  };
}
