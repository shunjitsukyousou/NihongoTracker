import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteQuizDeckFn, type QuizDeck } from '../../api/quizApi';
import ActionMenu from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { plural } from '../../utils/plural';

interface QuizDecksProps {
  decks: QuizDeck[];
  onStart: (deck: QuizDeck) => void;
  /** Null adds a new quiz. */
  onEdit: (deck: QuizDeck | null) => void;
}

/** The quizzes of a channel, to add, edit, and delete them. */
export default function QuizDecks({ decks, onStart, onEdit }: QuizDecksProps) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: deleteQuizDeckFn,
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['quiz'] }),
  });
  const confirmRemove = async (deck: QuizDeck) => {
    const message = `Delete ${deck.title} and its ${deck.cards} ${plural(deck.cards, 'card', 'cards')}? Its reports stay.`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Delete' })) remove.mutate(deck._id);
  };

  return (
    <section className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Quizzes</h2>
        <Button size="sm" variant="primary" onClick={() => onEdit(null)}>
          <Plus className="h-4 w-4" />
          Add a quiz
        </Button>
      </div>
      {!decks.length && <p className="py-8 text-center text-base-content/70">No quizzes yet.</p>}
      <ul className="divide-y divide-base-content/10">
        {decks.map((deck) => (
          <li key={deck._id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{deck.title}</p>
              <p className="truncate text-sm text-base-content/70">
                {deck.name}, {deck.cards} {plural(deck.cards, 'card', 'cards')}
              </p>
            </div>
            <Button size="sm" onClick={() => onStart(deck)}>
              <Play className="h-4 w-4" />
              Start
            </Button>
            <ActionMenu
              label={`Actions for ${deck.title}`}
              actions={[
                { label: 'Edit', icon: Pencil, onSelect: () => onEdit(deck) },
                { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void confirmRemove(deck) },
              ]}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
