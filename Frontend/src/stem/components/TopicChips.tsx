import { X } from 'lucide-react';
import { pathText, type TopicTree } from '../topicTree';
import TopicDot from './TopicDot';

interface TopicChipsProps {
  tree: TopicTree;
  topics: string[];
  onRemove?: (id: string) => void;
}

export default function TopicChips({ tree, topics, onRemove }: TopicChipsProps) {
  const known = topics.flatMap((id) => tree.get(id) ?? []);
  if (!known.length) return null;
  return (
    <ul className="flex max-w-full min-w-0 flex-wrap gap-1.5">
      {known.map((topic) => (
        <li
          key={topic._id}
          title={tree.paths(topic._id).map(pathText).join('\n')}
          className="flex max-w-full items-center gap-1.5 rounded-full border border-base-300 bg-base-200 px-2.5 py-0.5 text-xs"
        >
          <TopicDot color={tree.color(topic._id)} />
          <span className="truncate">{topic.name}</span>
          {onRemove && (
            <button
              type="button"
              className="-mr-1.5 cursor-pointer rounded-full p-1 hover:bg-base-300"
              aria-label={`Remove ${topic.name}`}
              onClick={() => onRemove(topic._id)}
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
