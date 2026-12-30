import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, Dumbbell, Target } from 'lucide-react';
import { setStemTargetsFn, updateStemSkillFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { getApiErrorMessage } from '../../utils/apiError';
import { useNextSkills, useSkillChange, useStemSkills, useStemTopics, useTargetChange } from '../queries';
import type { SkillMap } from '../skillMap';
import { stateReason } from '../skillState';
import { pathText, type TopicTree } from '../topicTree';
import type { NextSkill, SkillTarget } from '../types';
import StartTimerButton from './StartTimerButton';
import StateMark from './StateMark';
import TopicDot from './TopicDot';
import TopicSelectModal from './TopicSelectModal';

/** The targets of the user, and the next skills on the way to them. */
export default function NextSkills() {
  const next = useNextSkills();
  const topics = useStemTopics();
  const skills = useStemSkills();
  const [choosing, setChoosing] = useState(false);
  const failed = [next, topics, skills].find((query) => query.isError && !query.data);
  if (failed)
    return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!next.data || !topics.data || !skills.data) return <div className="skeleton h-40 rounded-box" />;
  const { targets, hasPath, fix, fixCount, ready, readyCount } = next.data;
  const { tree } = topics;
  const { map } = skills;
  return (
    <section className="space-y-3" aria-label="Next skills">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Next skills</h2>
        <Button size="sm" onClick={() => setChoosing(true)}>
          <Target className="h-4 w-4" />
          Targets
        </Button>
      </div>
      {targets.length > 0 && <Targets targets={targets} tree={tree} />}
      {!hasPath && (
        <p className="surface px-4 py-6 text-center text-base-content/70">
          Choose a skill or a field that you want to reach
        </p>
      )}
      {hasPath && !targets.length && (
        <p className="text-sm text-base-content/70">From the open sections of your active resources</p>
      )}
      {hasPath && !fixCount && !readyCount && (
        <p className="surface px-4 py-6 text-center text-base-content/70">
          {targets.length ? 'You reached all your targets' : 'All these skills are solid'}
        </p>
      )}
      {fixCount > 0 && (
        <SkillList title="Fix first" count={fixCount}>
          {fix.map((skill) => (
            <SkillRow key={skill._id} skill={skill} tree={tree} map={map} />
          ))}
        </SkillList>
      )}
      {readyCount > 0 && (
        <SkillList title="Ready" count={readyCount}>
          {ready.map((skill) => (
            <SkillRow key={skill._id} skill={skill} tree={tree} map={map} isNew />
          ))}
        </SkillList>
      )}
      {choosing && (
        <TargetModal targets={targets.map((target) => target._id)} map={map} onClose={() => setChoosing(false)} />
      )}
    </section>
  );
}

function Targets({ targets, tree }: { targets: SkillTarget[]; tree: TopicTree }) {
  return (
    <ul className="surface divide-y divide-base-300" aria-label="Targets">
      {targets.map(({ _id: id, skills, done }) => {
        const name = tree.get(id)?.name ?? '';
        return (
          <li key={id} className="relative space-y-1.5 px-4 py-2.5 hover:bg-base-200/60">
            <div className="flex items-baseline justify-between gap-3">
              <Link
                to={`/stem/topics/${id}`}
                className="min-w-0 text-sm font-medium break-words after:absolute after:inset-0"
              >
                {name}
              </Link>
              <span className="shrink-0 text-xs text-base-content/70 tabular-nums">
                {done === skills ? 'Reached' : `${done} of ${skills} skills`}
              </span>
            </div>
            <progress
              className={done === skills ? 'progress progress-success block w-full' : 'progress progress-primary block w-full'}
              value={done}
              max={skills}
              aria-label={`Progress of ${name}`}
            />
          </li>
        );
      })}
    </ul>
  );
}

function SkillList({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section aria-label={title} className="surface">
      <h3 className="flex items-baseline justify-between gap-3 border-b border-base-300 px-4 py-2 text-sm font-semibold">
        {title}
        <span className="text-xs font-normal text-base-content/70 tabular-nums">{count}</span>
      </h3>
      <ul className="divide-y divide-base-300">{children}</ul>
    </section>
  );
}

interface SkillRowProps {
  skill: NextSkill;
  tree: TopicTree;
  map: SkillMap;
  /** A new skill has a button for the user who knows it already, and the others have one for practice. */
  isNew?: boolean;
}

function SkillRow({ skill: { _id: id, section }, tree, map, isNew = false }: SkillRowProps) {
  const mark = useSkillChange(() => updateStemSkillFn(id, { known: true }));
  const skill = map.get(id);
  const reason = skill && stateReason(skill);
  const place = section
    ? `${section.resourceTitle}, ${section.sectionName}`
    : tree.paths(id).map((path) => pathText(path.slice(0, -1))).join(', ');
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
      <TopicDot color={tree.color(id)} />
      <div className="min-w-0 flex-1 basis-48">
        <p className="flex items-center gap-2">
          <Link to={`/stem/topics/${id}`} className="link-hover min-w-0 text-sm font-medium break-words">
            {tree.get(id)?.name}
          </Link>
          <StateMark skill={skill} />
        </p>
        {reason && <p className="text-xs text-base-content/70">{reason}</p>}
        <p className="text-xs break-words text-base-content/70">{place}</p>
      </div>
      <div className="flex gap-2">
        {isNew ? (
          <Button size="sm" appearance="ghost" loading={mark.isPending} onClick={() => mark.mutate(undefined)}>
            {!mark.isPending && <Check className="h-4 w-4" />}I know this
          </Button>
        ) : (
          <Link to={`/stem/practice?topics=${id}`} className={BTN.action} aria-label={`Practice ${tree.get(id)?.name}`}>
            <Dumbbell className="h-4 w-4" />
            Practice
          </Link>
        )}
        <StartTimerButton
          start={{ resourceId: section?.resourceId, sectionId: section?.sectionId, topicId: id }}
          className={BTN.action}
        />
      </div>
    </li>
  );
}

function TargetModal({ targets, map, onClose }: { targets: string[]; map: SkillMap; onClose: () => void }) {
  const save = useTargetChange((wanted: string[]) => setStemTargetsFn(targets, wanted), {
    showsError: true,
    onSuccess: onClose,
  });
  const hasSkills = (id: string, tree: TopicTree): boolean =>
    Boolean(map.get(id)) || tree.below(id).some((topic) => hasSkills(topic._id, tree));
  return (
    <TopicSelectModal
      title="Targets"
      selected={targets}
      isDisabled={({ _id: id }, tree) => !hasSkills(id, tree)}
      saveLabel="Save"
      saving={save.isPending}
      error={save.error ? getApiErrorMessage(save.error) : undefined}
      onSelect={(wanted) => save.mutate(wanted)}
      onClose={onClose}
    />
  );
}
