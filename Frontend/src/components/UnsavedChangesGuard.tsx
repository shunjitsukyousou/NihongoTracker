import { useEffect, type RefObject } from 'react';
import { useBlocker, type Location } from 'react-router-dom';
import Button from './ui/Button';
import Modal from './ui/Modal';

interface GuardProps {
  dirty: boolean;
  /** Set to true before a navigation that saves the draft, such as after a submit. */
  bypassRef?: RefObject<boolean>;
  /** Without it, the same path is the same form. A change of query string stays on it. */
  isSameForm?: (current: Location, next: Location) => boolean;
}

const isSamePath = (current: Location, next: Location) => current.pathname === next.pathname;

function WebUnsavedChangesGuard({ dirty, bypassRef, isSameForm = isSamePath }: GuardProps) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !bypassRef?.current &&
      !isSameForm(currentLocation, nextLocation),
  );

  // The router does not see a reload or a closed tab. The browser shows its own prompt.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!bypassRef?.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, bypassRef]);

  const keepEditing = () => {
    if (blocker.state === 'blocked') blocker.reset();
  };

  return (
    <Modal
      open={blocker.state === 'blocked'}
      onClose={keepEditing}
      title="Unsaved changes"
      size="sm"
      actions={
        <>
          <Button appearance="ghost" onClick={keepEditing}>
            Keep editing
          </Button>
          <Button
            variant="error"
            onClick={() => {
              if (blocker.state === 'blocked') blocker.proceed();
            }}
          >
            Discard
          </Button>
        </>
      }
    >
      <p>Leaving now will discard the changes in this form.</p>
    </Modal>
  );
}

/**
 * Ask before a navigation discards a form draft on the web.
 * The native app has its own guard in `NativeNavigation`. Use `useNativeUnsavedChanges` there.
 * The router supports one blocker at a time.
 */
export default function UnsavedChangesGuard(props: GuardProps) {
  return <WebUnsavedChangesGuard {...props} />;
}
