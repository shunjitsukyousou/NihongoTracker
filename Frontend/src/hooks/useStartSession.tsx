import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { IMediaDocument } from '../types';
import ReplaceSessionModal from '../components/ReplaceSessionModal';
import { useUserDataStore } from '../store/userData';
import {
  startSessionTimer,
  useSessionTimerStore,
} from '../store/sessionTimer';
import { isProblemTimer, type SessionMedia } from '../utils/sessionTimer';

function toSessionMedia(media: IMediaDocument): SessionMedia {
  return {
    contentId: media.contentId,
    type: media.type,
    title: {
      contentTitleNative: media.title.contentTitleNative,
      contentTitleRomaji: media.title.contentTitleRomaji,
      contentTitleEnglish: media.title.contentTitleEnglish,
    },
    originalLanguage: media.originalLanguage,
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
  const user = useUserDataStore((store) => store.user);
  const active = useSessionTimerStore((store) => store.state);
  const [pending, setPending] = useState<{
    media: IMediaDocument;
    onStarted?: () => void;
  } | null>(null);

  const openSession = useCallback(() => navigate('/session'), [navigate]);

  const begin = useCallback(
    (media: IMediaDocument, onStarted?: () => void) => {
      if (!user) return;
      startSessionTimer({
        userId: user._id,
        title: media.title.contentTitleNative,
        media: toSessionMedia(media),
      });
      setPending(null);
      onStarted?.();
      openSession();
    },
    [user, openSession]
  );

  const start = useCallback(
    (media: IMediaDocument, onStarted?: () => void) => {
      const current = isProblemTimer(active) ? null : active?.media;
      if (current?.contentId === media.contentId && current.type === media.type) {
        onStarted?.();
        openSession();
      } else if (active) {
        setPending({ media, onStarted });
      } else {
        begin(media, onStarted);
      }
    },
    [active, begin, openSession]
  );

  const dialog = (
    <ReplaceSessionModal
      open={pending !== null}
      onClose={() => setPending(null)}
      onOpened={pending?.onStarted}
      onReplace={() => pending && begin(pending.media, pending.onStarted)}
    />
  );

  return { start, dialog };
}
