import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { addToAnkiFn, ankiKeys, getAnkiTargetFn } from '../api/quizApi';
import { getApiErrorMessage } from '../utils/apiError';
import { addedText, toAnki, type AnkiCard } from './ankiCards';
import type { QuizChannel } from './channels';
import AnkiTargetModal from './components/AnkiTargetModal';

/**
 * Adds cards to Anki. The first time in a channel, it asks for the deck and then goes on with the
 * cards. Show `dialog` in the page.
 */
export function useAddToAnki(channel: QuizChannel) {
  const queryClient = useQueryClient();
  const targetQuery = { queryKey: ankiKeys.target(channel.id), queryFn: () => getAnkiTargetFn(channel.id) };
  const target = useQuery(targetQuery).data ?? null;
  /** The cards that wait for the choice of a deck. An empty list only changes the choice. */
  const [waiting, setWaiting] = useState<AnkiCard[] | null>(null);

  const add = useMutation({
    mutationFn: async (load: () => AnkiCard[] | Promise<AnkiCard[]>) => {
      const cards = await load();
      // Another computer can have changed the choice.
      if (!(await queryClient.fetchQuery(targetQuery))) {
        setWaiting(cards);
        return null;
      }
      return addToAnkiFn(channel.id, cards.map(toAnki));
    },
    onSuccess: (result) => {
      if (!result) return;
      if (result.failed) toast.error(addedText(result));
      else toast.success(addedText(result));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const dialog = waiting && (
    <AnkiTargetModal
      channel={channel}
      target={target}
      onClose={() => setWaiting(null)}
      onSaved={() => {
        setWaiting(null);
        if (waiting.length) add.mutate(() => waiting);
      }}
    />
  );
  return { target, add: add.mutate, isAdding: add.isPending, chooseDeck: () => setWaiting([]), dialog };
}
