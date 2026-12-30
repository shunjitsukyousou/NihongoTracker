import { Link } from 'react-router-dom';
import { useStemSkills, useStemTopics } from '../queries';
import { weakNeeds } from '../skillMap';
import { STATE_LABELS } from '../skillState';
import StateMark from './StateMark';

/** The needs of some skills that are not solid, as a suggestion after a mistake with a concept. */
export default function WeakNeeds({ topics, canOpen = false }: {
  topics: string[];
  /** Without this, the names are no links, because another page ends a review or leaves a form. */
  canOpen?: boolean;
}) {
  const { tree } = useStemTopics();
  const { map } = useStemSkills();
  const needs = weakNeeds(map, topics).flatMap((id) => {
    const topic = tree.get(id);
    return topic && !topic.archived ? [topic] : [];
  });
  if (!needs.length) return null;
  return (
    <section aria-label="Needs that are not solid" className="w-full space-y-1.5 text-left">
      <h3 className="text-sm">Needs that are not solid:</h3>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {needs.map(({ _id: id, name }) => {
          const skill = map.get(id);
          return (
            <li key={id} className="flex min-w-0 items-center gap-1.5 text-sm">
              <StateMark skill={skill} />
              {canOpen ? (
                <Link to={`/stem/topics/${id}`} className="link min-w-0 break-words">
                  {name}
                </Link>
              ) : (
                <span className="min-w-0 font-medium break-words">{name}</span>
              )}
              {skill && <span className="shrink-0 text-xs text-base-content/70">{STATE_LABELS[skill.state]}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
