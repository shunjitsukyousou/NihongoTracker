import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Flag, GraduationCap, ListPlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteQuizDeckFn, type QuizDeck } from '../../api/quizApi';
import ActionMenu from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { plural } from '../../utils/plural';
import type { DeckIndex, DeckNode } from '../deckTree';
import { refreshQuizzes } from '../refresh';
import DeckBrowser from './DeckBrowser';

const PAGE = 25;

interface QuizDecksProps {
  index: DeckIndex;
  /** Starts one quiz, or a mix such as "square+circle". Options can follow the names. */
  onStart: (names: string) => void;
  /** Null adds a new quiz. */
  onEdit: (deck: QuizDeck | null) => void;
  onAddInside: (deck: QuizDeck) => void;
}

/** The quizzes of a channel, to add, edit, and delete them. */
export default function QuizDecks({ index, onStart, onEdit, onAddInside }: QuizDecksProps) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: deleteQuizDeckFn,
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshQuizzes(queryClient),
  });
  const confirmRemove = async ({ deck, children }: DeckNode) => {
    const inside = children.length ? ' The quizzes in it stay and move up.' : '';
    const message = `Delete ${deck.title} and its ${deck.cards} ${plural(deck.cards, 'card', 'cards')}? Its reports stay.${inside}`;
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
      {!index.tops.length && <p className="py-8 text-center text-base-content/70">No quizzes yet.</p>}
      {index.tops.length > 0 && (
        <div className="mt-3">
          <DeckBrowser
            index={index}
            pageSize={PAGE}
            onStart={onStart}
            renderMenu={(node) => !node.deck.source && (
              <ActionMenu
                label={`Actions for ${node.deck.title}`}
                actions={[
                  { label: 'Start a test', icon: GraduationCap, onSelect: () => onStart(`${node.deck.name} test`) },
                  { label: 'Conquest', icon: Flag, onSelect: () => onStart(`${node.deck.name} conquest`) },
                  { label: 'Add a quiz inside', icon: ListPlus, onSelect: () => onAddInside(node.deck) },
                  { label: 'Edit', icon: Pencil, onSelect: () => onEdit(node.deck) },
                  { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void confirmRemove(node) },
                ]}
              />
            )}
          />
        </div>
      )}
    </section>
  );
}
