import { Check } from 'lucide-react';
import { updateStemSkillFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { useSkillChange } from '../queries';
import type { SkillMap } from '../skillMap';
import type { TopicTree } from '../topicTree';

/** Marks a skill as known, or takes the mark away. */
export default function KnownButton({ id, tree, map }: { id: string; tree: TopicTree; map: SkillMap }) {
  const mark = useSkillChange((known: boolean) => updateStemSkillFn(id, { known }));
  const isKnown = Boolean(map.get(id)?.known);
  const through = map.coveredBy(id).map((other) => tree.get(other)?.name).filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        size="sm"
        variant={isKnown ? 'success' : 'default'}
        aria-pressed={isKnown}
        loading={mark.isPending}
        onClick={() => mark.mutate(!isKnown)}
      >
        {isKnown && !mark.isPending && <Check className="h-4 w-4" />}I know this
      </Button>
      {through.length > 0 && (
        <span className="text-sm text-base-content/70">
          Known through {through.slice(0, 2).join(' and ')}
          {through.length > 2 && ` and ${through.length - 2} more`}
        </span>
      )}
    </div>
  );
}
