import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'react-toastify';
import { saveSectionMatchesFn } from '../../api/stemApi';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import TopicPicker from '../components/TopicPicker';
import { useSectionMatches, useStemChange, useStemResource, useStemSkills } from '../queries';
import { lowestSections } from '../sections';
import type { SectionMatch } from '../types';

/** The skills that the names of the sections suggest. Only the button saves them. */
export default function MatchSkillsScreen() {
  const { id = '' } = useParams();
  const resource = useStemResource(id);
  const matches = useSectionMatches(id);
  const skills = useStemSkills();
  const navigate = useNavigate();
  const [edited, setEdited] = useState<Record<string, string[]>>({});
  const isSaved = useRef(false);
  const save = useStemChange((sections: SectionMatch[]) => saveSectionMatchesFn(id, sections), {
    onSuccess: () => {
      isSaved.current = true;
      toast.success('Skills saved');
      navigate(`/stem/resources/${id}`);
    },
  });

  const failed = [resource, matches, skills].find((query) => query.isError && !query.data);
  if (failed)
    return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!resource.data || !matches.data || !skills.data) return <PageLoader />;

  const { sections, title } = resource.data;
  const suggested = new Map(matches.data.map((match) => [match.section, match.topics]));
  const lowest = lowestSections(sections);
  const rows = lowest.map((section) => {
    const topics = edited[section._id] ?? suggested.get(section._id) ?? section.topics;
    return {
      section,
      topics,
      hasSkill: topics.some((topic) => skills.map.get(topic)),
      isSuggestion: !edited[section._id] && suggested.has(section._id),
      isChanged: topics.join() !== section.topics.join(),
    };
  });
  const matched = rows.filter((row) => row.hasSkill).length;
  const changes = rows.filter((row) => row.isChanged).map(({ section, topics }) => ({ section: section._id, topics }));

  return (
    <div className="space-y-4">
      <UnsavedChangesGuard dirty={Object.keys(edited).length > 0 && changes.length > 0} bypassRef={isSaved} />
      <Link
        to={`/stem/resources/${id}`}
        className="inline-flex max-w-full items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" />
        <span className="truncate">{title}</span>
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold">Match skills</h1>
        {rows.length > 0 && (
          <span className="text-sm text-base-content/70 tabular-nums">
            {matched} of {rows.length} sections have a skill
          </span>
        )}
      </div>
      {rows.length > 0 ? (
        <>
          <ul className="surface divide-y divide-base-300/60">
            {sections.map((section) => {
              const row = rows.find((other) => other.section._id === section._id);
              if (!row)
                return (
                  <li key={section._id} className="px-4 pt-4 pb-2">
                    <h2 className="font-semibold break-words">{section.name}</h2>
                  </li>
                );
              return (
                <li
                  key={section._id}
                  className={section.parent ? 'flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 pr-4 pl-8' : 'flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5'}
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <h3 className="text-sm break-words">{section.name}</h3>
                    {row.isSuggestion ? (
                      <p className="text-xs text-info">Suggested</p>
                    ) : (
                      !row.hasSkill && <p className="text-xs text-warning">No skill</p>
                    )}
                  </div>
                  <div className="w-full min-w-0 sm:w-96">
                    <TopicPicker
                      topics={row.topics}
                      label={`Add a skill to ${section.name}`}
                      onChange={(topics) => setEdited((old) => ({ ...old, [section._id]: topics }))}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="pointer-events-none sticky bottom-20 z-10 flex justify-end md:bottom-4">
            <Button
              variant="primary"
              className="pointer-events-auto shadow-lg"
              loading={save.isPending}
              onClick={() => (changes.length ? save.mutate(changes) : navigate(`/stem/resources/${id}`))}
            >
              {changes.length ? `Save ${changes.length} ${changes.length === 1 ? 'section' : 'sections'}` : 'Done'}
            </Button>
          </div>
        </>
      ) : (
        <p className="surface px-4 py-12 text-center text-base-content/70">No sections yet</p>
      )}
    </div>
  );
}
