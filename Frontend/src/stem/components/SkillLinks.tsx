import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { updateStemSkillFn } from '../../api/stemApi';
import { BTN } from '../../components/ui/buttons';
import { getApiErrorMessage } from '../../utils/apiError';
import { useSkillChange } from '../queries';
import type { SkillMap } from '../skillMap';
import { pathText, type TopicTree } from '../topicTree';
import type { StemTopic } from '../types';
import KnownMark from './KnownMark';
import TopicDot from './TopicDot';
import TopicSelectModal from './TopicSelectModal';

/** What a skill needs, and what it opens. */
export default function SkillLinks({ topic, tree, map }: { topic: StemTopic; tree: TopicTree; map: SkillMap }) {
  const { _id: id } = topic;
  const [editing, setEditing] = useState(false);
  const save = useSkillChange((needs: string[]) => updateStemSkillFn(id, { needs }), {
    showsError: true,
    onSuccess: () => setEditing(false),
  });
  const needs = map.get(id)?.needs ?? [];
  const above = map.above(id);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="space-y-3" aria-labelledby="stem-needs">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h2 id="stem-needs" className="text-xl font-semibold">
            Needs
          </h2>
          <button
            type="button"
            className={BTN.icon}
            aria-label="Edit needs"
            onClick={() => {
              save.reset();
              setEditing(true);
            }}
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
        <SkillRows ids={needs} tree={tree} map={map} empty="Needs nothing before it." />
      </section>
      <section className="space-y-3" aria-labelledby="stem-opens">
        <h2 id="stem-opens" className="flex min-h-8 items-center text-xl font-semibold">
          Opens
        </h2>
        <SkillRows ids={map.opens(id)} tree={tree} map={map} empty="No skill needs it." />
      </section>
      {editing && (
        <TopicSelectModal
          title={`Needs of “${topic.name}”`}
          selected={needs}
          isDisabled={({ _id: other }) => other === id || !map.get(other) || above.has(other)}
          saveLabel="Save"
          saving={save.isPending}
          error={save.error ? getApiErrorMessage(save.error) : undefined}
          onSelect={(ids) => save.mutate(ids)}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function SkillRows({ ids, tree, map, empty }: { ids: string[]; tree: TopicTree; map: SkillMap; empty: string }) {
  const topics = ids.flatMap((id) => tree.get(id) ?? []);
  topics.sort((a, b) => map.depth(a._id) - map.depth(b._id) || a.name.localeCompare(b.name));
  if (!topics.length) return <p className="surface px-4 py-3 text-sm text-base-content/70">{empty}</p>;
  return (
    <ul className="surface divide-y divide-base-300">
      {topics.map(({ _id: id, name }) => (
        <li key={id} className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-base-200/60">
          <TopicDot color={tree.color(id)} />
          <div className="min-w-0 flex-1">
            <Link
              to={`/stem/topics/${id}`}
              className="text-sm font-medium break-words after:absolute after:inset-0"
            >
              {name}
            </Link>
            <p className="text-xs break-words text-base-content/70">
              {tree.paths(id).map((path) => pathText(path.slice(0, -1))).join(', ')}
            </p>
          </div>
          <KnownMark known={map.get(id)?.known} />
        </li>
      ))}
    </ul>
  );
}
