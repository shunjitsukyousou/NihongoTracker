import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import type { IMediaDocument } from '../types';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import { useUserDataStore } from '../store/userData';
import {
  startSessionTimer,
  useSessionTimerStore,
} from '../store/sessionTimer';
import { ensureSessionNotifications, type SessionMedia } from './sessionTimer';
import { haptic } from './haptics';

/** Notification labels. Keep the keys aligned with SessionTimerNotification.java. */
export function useSessionLabels() {
  return useMemo(
    () => ({
      channel: 'Immersion timer',
      running: 'Session in progress',
      paused: 'Paused: {time}',
      pause: 'Pause',
      resume: 'Resume',
      log: 'Log',
    }),
    []
  );
}

function toSessionMedia(media: IMediaDocument): SessionMedia {
  return {
    contentId: media.contentId,
    type: media.type,
    title: {
      contentTitleNative: media.title.contentTitleNative,
      contentTitleRomaji: media.title.contentTitleRomaji,
      contentTitleEnglish: media.title.contentTitleEnglish,
    },
    contentImage: media.contentImage,
    coverImage: media.coverImage,
    isAdult: media.isAdult ?? false,
    isAdultImage: media.isAdultImage ?? false,
    episodes: media.episodes,
    episodeDuration: media.episodeDuration,
    runtime: media.runtime,
    volumes: media.volumes,
  };
}

export function sessionMediaDocument(media: SessionMedia): IMediaDocument {
  return { ...media } as IMediaDocument;
}

/**
 * Start a session for a media and open the timer screen.
 * Render `dialog`. It asks before an active session of another media is replaced.
 */
export function useStartSession() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const user = useUserDataStore((store) => store.user);
  const active = useSessionTimerStore((store) => store.state);
  const labels = useSessionLabels();
  const [pending, setPending] = useState<{
    media: IMediaDocument;
    onStarted?: () => void;
  } | null>(null);
  const [starting, setStarting] = useState(false);

  const openSession = useCallback(
    () => navigate('/session', { state: { nativeFrom: `${pathname}${search}` } }),
    [navigate, pathname, search]
  );

  const begin = useCallback(
    async (media: IMediaDocument, onStarted?: () => void) => {
      if (!user) return;
      setStarting(true);
      try {
        const allowed = await ensureSessionNotifications();
        await startSessionTimer({
          userId: user._id,
          title: media.title.contentTitleNative,
          media: toSessionMedia(media),
          labels,
        });
        haptic('medium');
        if (!allowed) toast.info('Notifications are off, so the timer shows only in the app.');
        onStarted?.();
        openSession();
      } catch {
        toast.error('Notifications are off, so the timer shows only in the app.');
      } finally {
        setStarting(false);
        setPending(null);
      }
    },
    [user, labels, openSession]
  );

  const start = useCallback(
    (media: IMediaDocument, onStarted?: () => void) => {
      if (active?.media.contentId === media.contentId && active.media.type === media.type) {
        onStarted?.();
        openSession();
      } else if (active) {
        setPending({ media, onStarted });
      } else {
        void begin(media, onStarted);
      }
    },
    [active, begin, openSession]
  );

  const dialog = (
    <Modal
      open={pending !== null}
      onClose={() => setPending(null)}
      title="Replace the current session?"
      actions={
        <>
          <Button
            appearance="ghost"
            onClick={() => {
              const onStarted = pending?.onStarted;
              setPending(null);
              onStarted?.();
              openSession();
            }}
          >
            Open current session
          </Button>
          <Button
            variant="primary"
            loading={starting}
            onClick={() => pending && void begin(pending.media, pending.onStarted)}
          >
            Start new session
          </Button>
        </>
      }
    >
      <p>{`A session for ${active?.title ?? ''} is active. Its time is not logged if you start a new one.`}</p>
    </Modal>
  );

  return { start, starting, dialog };
}
