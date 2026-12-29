import { useState } from 'react';
import { Plus } from 'lucide-react';
import Button from '../../components/ui/Button';
import { useStemTopics } from '../queries';
import TopicChips from './TopicChips';
import TopicSelectModal from './TopicSelectModal';

/** The topics of a record as chips, with a dialog to select or add more. */
export default function TopicPicker({
  topics,
  label,
  onChange,
}: {
  topics: string[];
  /** The name of the button for a screen reader, when the page has more than one. */
  label?: string;
  onChange: (topics: string[]) => void;
}) {
  const { tree } = useStemTopics();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <TopicChips
        tree={tree}
        topics={topics}
        onRemove={(id) => onChange(topics.filter((other) => other !== id))}
      />
      <Button size="sm" aria-label={label} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Topic
      </Button>
      {open && (
        <TopicSelectModal
          title="Topics"
          selected={topics}
          allowNew
          onSelect={(ids) => {
            onChange(ids);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
