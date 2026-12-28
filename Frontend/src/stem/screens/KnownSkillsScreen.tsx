import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { updateStemSkillFn } from '../../api/stemApi';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useSkillChange, useStemSkills, useStemTopics } from '../queries';
import { isKnown } from '../skillState';

/** The skills of a field, the most advanced ones first, to mark the ones that the user knows. */
export default function KnownSkillsScreen() {
  const { id = '' } = useParams();
  const topics = useStemTopics();
  const skills = useStemSkills();
  const mark = useSkillChange(({ skill, known }: { skill: string; known: boolean }) =>
    updateStemSkillFn(skill, { known }),
  );
  const failed = [topics, skills].find((query) => query.isError && !query.data);
  if (failed)
    return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!topics.data || !skills.data) return <PageLoader />;
  const { tree } = topics;
  const { map } = skills;
  const field = tree.get(id);
  // The sort keeps the order of the tree for skills of the same depth.
  const shown = tree
    .below(id)
    .filter((topic) => !topic.archived && map.get(topic._id))
    .sort((a, b) => map.depth(b._id) - map.depth(a._id));
  const known = shown.filter((topic) => isKnown(map.get(topic._id))).length;
  return (
    <div className="space-y-4">
      <Link
        to={field ? `/stem/topics/${id}` : '/stem/topics'}
        className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
      >
        <ArrowLeft className="h-4 w-4" />
        {field?.name ?? 'Topics'}
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold">What do you know?</h1>
        {shown.length > 0 && (
          <span className="text-sm text-base-content/70 tabular-nums">
            {known} of {shown.length} known
          </span>
        )}
      </div>
      {shown.length > 0 ? (
        <>
          <p className="text-base-content/70">
            The most advanced skills come first. A mark also covers everything that the skill needs, in other fields too.
          </p>
          <ul className="surface divide-y divide-base-300/60 overflow-hidden">
            {shown.map(({ _id: skill, name }) => {
              const checked = isKnown(map.get(skill));
              return (
                <li key={skill}>
                  <button
                    type="button"
                    aria-pressed={checked}
                    onClick={() => mark.mutate({ skill, known: !checked })}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm hover:bg-base-200/60 focus-visible:bg-base-200"
                  >
                    <span
                      aria-hidden="true"
                      className={
                        checked
                          ? 'flex h-5 w-5 shrink-0 items-center justify-center rounded-selector bg-success text-success-content'
                          : 'flex h-5 w-5 shrink-0 items-center justify-center rounded-selector border border-base-content/40'
                      }
                    >
                      {checked && <Check className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="surface px-4 py-12 text-center text-base-content/70">No skills here yet.</p>
      )}
    </div>
  );
}
