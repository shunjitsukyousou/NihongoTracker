import { useState } from 'react';
import { X } from 'lucide-react';
import type { TopicTree } from '../topicTree';
import TopicSelectModal from './TopicSelectModal';

/** A button that filters a list by one topic, with the topics below it. */
export default function TopicFilter({
  topic,
  tree,
  onChange,
}: {
  topic: string | null;
  tree: TopicTree;
  onChange: (topic: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const name = topic ? tree.get(topic)?.name : undefined;
  return (
    <div className="join max-w-full">
      <button
        type="button"
        className="join-item btn btn-outline min-w-0 flex-1"
        aria-label={name ? `Topic: ${name}` : 'Topic'}
        onClick={() => setOpen(true)}
      >
        <span className="max-w-48 truncate">{name ?? 'All topics'}</span>
      </button>
      {topic && (
        <button
          type="button"
          className="join-item btn btn-outline btn-square"
          aria-label="Clear the topic"
          onClick={() => onChange(null)}
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {open && (
        <TopicSelectModal
          title="Topic"
          single
          selected={topic ? [topic] : []}
          noneLabel="All topics"
          onSelect={([wanted]) => {
            onChange(wanted ?? null);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
