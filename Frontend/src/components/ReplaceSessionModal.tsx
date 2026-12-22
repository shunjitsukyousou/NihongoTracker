import { useLocation, useNavigate } from 'react-router-dom';
import { sessionRoute } from '../native/sessionTimer';
import { useSessionTimerStore } from '../store/sessionTimer';
import Button from './ui/Button';
import Modal from './ui/Modal';

interface ReplaceSessionModalProps {
  open: boolean;
  starting?: boolean;
  onClose: () => void;
  /** Runs before the current session opens. */
  onOpened?: () => void;
  onReplace: () => void;
}

/** Asks before another session takes the place of the active one. The device has only one. */
export default function ReplaceSessionModal({ open, starting, onClose, onOpened, onReplace }: ReplaceSessionModalProps) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const active = useSessionTimerStore((store) => store.state);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Replace the current session?"
      actions={
        <>
          <Button
            appearance="ghost"
            onClick={() => {
              onClose();
              onOpened?.();
              navigate(sessionRoute(active), { state: { nativeFrom: `${pathname}${search}` } });
            }}
          >
            Open current session
          </Button>
          <Button variant="primary" loading={starting} onClick={onReplace}>
            Start new session
          </Button>
        </>
      }
    >
      <p>{`A session for ${active?.title || 'STEM'} is active. Its time is not logged if you start a new one.`}</p>
    </Modal>
  );
}
