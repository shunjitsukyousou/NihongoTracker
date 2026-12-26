import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import QuickLog, { type QuickLogInitialValues } from '../QuickLog';
import { updateAnkiDeckFn, type IAnkiDeck } from '../../api/ankiApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { measuredMinutes } from '../../utils/playTime';
import { ankiLogKey } from '../../utils/timeToLog';

interface AnkiLogModalProps {
  /** The deck at the time of the press, so the reviews that the log covers stay fixed. */
  deck: IAnkiDeck;
  onClose: () => void;
}

/** Logs the time of an Anki deck in the language of the deck. */
export default function AnkiLogModal({ deck, onClose }: AnkiLogModalProps) {
  const queryClient = useQueryClient();
  const until = deck.pending && deck.pending.until > deck.loggedUntil ? deck.pending.until : null;
  // The form starts again when this object changes, so a new render must keep it.
  const [initialValues] = useState<QuickLogInitialValues>(() => {
    const total = deck.pending?.time ? measuredMinutes(deck.pending.time / 1000) : 0;
    return {
      type: 'anki',
      description: deck.name,
      language: deck.language,
      hours: Math.floor(total / 60),
      minutes: total % 60,
    };
  });

  const moveDeck = async () => {
    if (until) {
      await updateAnkiDeckFn(deck._id, { loggedUntil: until }).catch((error) => toast.error(getApiErrorMessage(error)));
    }
    await queryClient.invalidateQueries({ queryKey: ['anki'] });
  };

  return (
    <QuickLog
      open
      allowedTypes={['anki']}
      initialValues={initialValues}
      // Without new reviews, the deck does not change, so a second log needs a key of its own.
      saveKey={until ? ankiLogKey(deck) : undefined}
      onClose={onClose}
      onLogged={moveDeck}
    />
  );
}
