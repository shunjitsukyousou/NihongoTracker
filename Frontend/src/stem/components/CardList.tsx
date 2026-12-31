import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, History, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { deleteStemExerciseFn, updateStemCardFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import MathText from '../../components/ui/MathText';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { confirmDialog } from '../../utils/confirmDialog';
import { plural } from '../../utils/plural';
import { zonedDayTimeToUtc } from '../../utils/timezone';
import { useStemChange, useStemTopics } from '../queries';
import type { StemCard } from '../types';
import { useDueReviews } from '../useDueReviews';
import CardModal from './CardModal';
import TopicChips from './TopicChips';

/** The cards that show before a press on "Show all". */
const SHOWN = 20;

/** Formula cards with their answers and their next review. */
export default function CardList({ cards, showTopics = false }: { cards: StemCard[]; showTopics?: boolean }) {
  const navigate = useNavigate();
  const { formatDateOnly, timezone } = useDateFormatting();
  const { today } = useDueReviews();
  const { tree } = useStemTopics();
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<StemCard | null>(null);
  const retire = useStemChange(({ _id, retired }: StemCard) => updateStemCardFn(_id, { retired: !retired }));
  const remove = useStemChange(({ _id }: StemCard) => deleteStemExerciseFn(_id));
  const askDelete = async (card: StemCard) => {
    const tries = card.tries ? `This also deletes its ${card.tries} ${plural(card.tries, 'try', 'tries')}. ` : '';
    if (await confirmDialog(`${tries}You cannot undo this.`, { title: 'Delete this card?', destructive: true })) remove.mutate(card);
  };
  const stateOf = ({ retired, tries, dueOn }: StemCard) => {
    if (retired || !dueOn) return 'Retired';
    if (!tries) return 'New';
    return dueOn <= today ? 'Due today' : `Next review: ${formatDateOnly(zonedDayTimeToUtc(dueOn, '12:00', timezone))}`;
  };
  const shown = showAll ? cards : cards.slice(0, SHOWN);
  return (
    <>
      <ul className="surface divide-y divide-base-300">
        {shown.map((card) => (
          <li key={card._id} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="overflow-x-auto overflow-y-hidden font-medium break-words whitespace-pre-line">
                <MathText text={card.question} />
              </p>
              <p className="overflow-x-auto overflow-y-hidden break-words whitespace-pre-line text-base-content/80">
                <MathText text={card.answer} />
              </p>
              {showTopics && <TopicChips tree={tree} topics={card.topics} />}
              <p className="text-xs text-base-content/70">{stateOf(card)}</p>
            </div>
            <ActionMenu
              label="Options for the card"
              actions={[
                { label: 'Edit', icon: Pencil, onSelect: () => setEditing(card) },
                ...(card.tries ? [{ label: 'Show tries', icon: History, onSelect: () => navigate(`/stem/exercises/${card._id}`) }] : []),
                card.retired
                  ? { label: 'Bring back to the reviews', icon: RotateCcw, onSelect: () => retire.mutate(card) }
                  : { label: 'Retire from the reviews', icon: Archive, onSelect: () => retire.mutate(card) },
                { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void askDelete(card) },
              ]}
            />
          </li>
        ))}
      </ul>
      {shown.length < cards.length && (
        <Button size="sm" onClick={() => setShowAll(true)}>
          Show all ({cards.length})
        </Button>
      )}
      {editing && <CardModal card={editing} topics={editing.topics} onClose={() => setEditing(null)} />}
    </>
  );
}
