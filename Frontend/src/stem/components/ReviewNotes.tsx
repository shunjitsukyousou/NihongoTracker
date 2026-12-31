import { NotebookText } from 'lucide-react';
import Button from '../../components/ui/Button';
import type { TopicTree } from '../topicTree';
import { NoteText } from './TopicNote';

interface ReviewNotesProps {
  /** The topics of the exercise that have a note. */
  topics: string[];
  notes: Record<string, string>;
  tree: TopicTree;
  isOpen: boolean;
  onToggle: () => void;
}

/** The notes on the topics of an exercise. They stay closed at first, because a note can give the answer away. */
export default function ReviewNotes({ topics, notes, tree, isOpen, onToggle }: ReviewNotesProps) {
  if (!topics.length) return null;
  return (
    <section className="space-y-3" aria-label="Topic notes">
      <Button size="sm" aria-expanded={isOpen} onClick={onToggle}>
        <NotebookText className="h-4 w-4" />
        {isOpen ? 'Hide topic notes' : 'Show topic notes'}
      </Button>
      {isOpen &&
        topics.map((id) => (
          <div key={id} className="surface-muted space-y-1 px-4 py-3 text-sm">
            {/* Not a link, because another page ends the review. */}
            <h2 className="font-semibold">{tree.get(id)?.name}</h2>
            <NoteText text={notes[id]} />
          </div>
        ))}
    </section>
  );
}
