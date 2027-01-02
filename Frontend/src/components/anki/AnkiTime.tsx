import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SquareStack, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { updateAnkiDeckFn } from '../../api/ankiApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { formatPlayTime } from '../../utils/playTime';
import { plural } from '../../utils/plural';
import type { WaitingDeck } from '../../utils/timeToLog';
import Button from '../ui/Button';
import AnkiLogButton from './AnkiLogButton';

/** The review time of Anki that no log has yet. */
export default function AnkiTime({ decks }: { decks: WaitingDeck[] }) {
  const queryClient = useQueryClient();
  const skip = useMutation({
    mutationFn: ({ _id, pending }: WaitingDeck) => updateAnkiDeckFn(_id, { loggedUntil: pending.until }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['anki'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmSkip = async (deck: WaitingDeck) => {
    const message = `Skip ${formatPlayTime(deck.pending.time / 1000)} of Anki without a log? The reviews stay in Anki.`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Skip' })) skip.mutate(deck);
  };

  return (
    <>
      {decks.map((deck) => (
        <section
          key={deck._id}
          className="surface flex min-w-0 items-center gap-3 px-4 py-3"
          aria-label={`Anki time of ${deck.name}`}
        >
          <SquareStack className="size-6 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <Link to="/anki" className="link-hover block truncate font-medium" title={deck.name}>
              {deck.name}
            </Link>
            <p className="text-xs text-base-content/70">
              {formatPlayTime(deck.pending.time / 1000)} in Anki, not logged ·{' '}
              {`${deck.pending.reviews} ${plural(deck.pending.reviews, 'review', 'reviews')}`}
            </p>
          </div>
          <AnkiLogButton deck={deck} />
          <Button size="sm" appearance="ghost" shape="square" aria-label="Skip" title="Skip" disabled={skip.isPending} onClick={() => void confirmSkip(deck)}>
            <Trash2 className="size-4" />
          </Button>
        </section>
      ))}
    </>
  );
}
