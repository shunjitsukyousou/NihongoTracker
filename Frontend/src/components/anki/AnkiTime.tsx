import { useState } from 'react';
import { NotebookPen, SquareStack } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../ui/Button';
import AnkiLogModal from './AnkiLogModal';
import { formatPlayTime } from '../../utils/playTime';
import { plural } from '../../utils/plural';
import type { WaitingDeck } from '../../utils/timeToLog';

/** The review time of Anki that no log has yet. */
export default function AnkiTime({ decks }: { decks: WaitingDeck[] }) {
  const [logging, setLogging] = useState<WaitingDeck | null>(null);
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
          <Button size="sm" variant="primary" onClick={() => setLogging(deck)}>
            <NotebookPen className="size-4" />
            Log
          </Button>
        </section>
      ))}
      {logging && <AnkiLogModal deck={logging} onClose={() => setLogging(null)} />}
    </>
  );
}
