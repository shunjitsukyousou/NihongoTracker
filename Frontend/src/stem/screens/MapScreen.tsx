import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ListChecks, MapPin } from 'lucide-react';
import { updateStemSkillFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import DropdownSelect from '../../components/ui/DropdownSelect';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useEscape } from '../../hooks/useEscape';
import { plural } from '../../utils/plural';
import KnownButton from '../components/KnownButton';
import QuizLink from '../components/QuizLink';
import Road, { type RoadStop } from '../components/Road';
import RoadPanel, { LookMark, type PanelRow } from '../components/RoadPanel';
import StartTimerButton from '../components/StartTimerButton';
import { useNextSkills, useSkillChange, useStemSkills, useStemTopics } from '../queries';
import { layRoad, STOP_SIZE } from '../roadLayout';
import { LOOKS, MODULE_LOOKS, moduleLook, SKILL_LOOKS } from '../roadLooks';
import { buildRoadmap, subjectsWithRoad, type Roadmap, type RoadModule } from '../roadmap';
import type { SkillMap } from '../skillMap';
import { quizText, stateReason } from '../skillState';
import type { TopicTree } from '../topicTree';
import type { NextSkills } from '../types';
import { useAddressFilters } from '../useAddressFilters';
import { useWidth } from '../useWidth';

/** The value of `to` in the address for the targets of the user. */
const TARGETS = 'targets';

/** The modules of a subject as a road, or the skills of one module. */
export default function MapScreen() {
  const topics = useStemTopics();
  const skills = useStemSkills();
  const next = useNextSkills();
  const failed = [topics, skills, next].find((query) => query.isError && !query.data);
  if (failed)
    return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!topics.data || !skills.data || !next.data) return <PageLoader />;
  return <MapPage tree={topics.tree} map={skills.map} next={next.data} />;
}

interface MapData {
  tree: TopicTree;
  map: SkillMap;
  next: NextSkills;
}

function MapPage({ tree, map, next }: MapData) {
  const { id: moduleId } = useParams();
  const navigate = useNavigate();
  const { params, clear, set } = useAddressFilters();
  const subjects = useMemo(() => subjectsWithRoad(map, tree), [map, tree]);
  const subject =
    tree.get(moduleId ?? '')?.parents.find((id) => subjects.some((other) => other._id === id)) ??
    subjects.find((other) => other._id === params.get('subject'))?._id ??
    subjects[0]?._id;

  const to = params.get('to') ?? '';
  const targets = next.targets.map((target) => target._id);
  const hasTargets = targets.length > 0;
  const goals = to === TARGETS ? (hasTargets ? targets : null) : tree.get(to) ? [to] : null;
  const goalKey = goals?.join();
  const whole = useMemo(() => subject ? buildRoadmap(map, tree, subject, null) : null, [map, tree, subject]);
  const road = useMemo(
    () => (subject && goalKey ? buildRoadmap(map, tree, subject, goalKey.split(',')) : whole),
    [map, tree, subject, goalKey, whole],
  );
  if (!road || !whole || !subject) return <p className="surface px-4 py-12 text-center text-base-content/70">No skills yet</p>;

  const nameOf = (id: string) => tree.get(id)?.name ?? '';
  const module = road.modules.find((other) => other.id === moduleId);
  const address = (field?: string, at?: string) => {
    const query = new URLSearchParams();
    if (to) query.set('to', to);
    if (!field && subject !== subjects[0]._id) query.set('subject', subject);
    if (at) query.set('at', at);
    return { pathname: field ? `/stem/map/${field}` : '/stem/map', search: query.toString() };
  };
  const all = module ? module.skills : road.modules.flatMap((other) => other.skills);
  const done = all.filter(road.isDone).length;
  const nextSkill = module ? road.nextIn(module) : road.current && road.nextIn(road.current);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          {module && (
            <Link to={address(undefined, module.id)} className={BTN.iconLarge} aria-label="All modules">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          )}
          <div className="min-w-0">
            <h1 className="text-3xl font-bold break-words">{module ? nameOf(module.id) : 'Map'}</h1>
            <p className="mt-1 text-sm text-base-content/70 tabular-nums">
              {!module && `${road.modules.length} ${plural(road.modules.length, 'module', 'modules')}, `}
              {done} of {all.length} skills done
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {module && (
            <Link to={`/stem/topics/${module.id}/known`} className="btn">
              <ListChecks className="h-4 w-4" />
              Mark what you know
            </Link>
          )}
          {!module && subjects.length > 1 && (
            <div className="join" role="group" aria-label="Subject">
              {subjects.map((other) => (
                <Link
                  key={other._id}
                  to={{ search: `?subject=${other._id}` }}
                  replace
                  aria-current={other._id === subject ? 'true' : undefined}
                  className={other._id === subject ? BTN.segmentActive : BTN.segment}
                >
                  {other.name}
                </Link>
              ))}
            </div>
          )}
          <div className="flex min-w-0 items-center gap-2">
            <span id="road-to" className="shrink-0 text-sm text-base-content/70">
              Road to
            </span>
            <DropdownSelect
              aria-labelledby="road-to"
              className="w-56"
              value={goals ? to : ''}
              onChange={({ target: { value } }) => {
                // The new road can leave out the open module.
                if (module) navigate({ pathname: '/stem/map', search: value ? `?to=${value}` : '' });
                else if (value) set('to', value);
                else clear(['to']);
              }}
            >
              <option value="">All of {nameOf(subject)}</option>
              {hasTargets && <option value={TARGETS}>My targets</option>}
              {whole.modules.map(({ id }) => (
                <option key={id} value={id}>
                  {nameOf(id)}
                </option>
              ))}
            </DropdownSelect>
          </div>
        </div>
      </header>

      {!road.modules.length ? (
        <p className="surface px-4 py-12 text-center text-base-content/70">Your targets are in another subject</p>
      ) : (
        <>
          {nextSkill && <NextStop key={nextSkill} id={nextSkill} tree={tree} map={map} next={next} />}
          {module ? (
            <SkillRoad
              key={module.id}
              module={module}
              road={road}
              tree={tree}
              map={map}
              openSkill={(skill, field) => navigate(address(field, skill), field === module.id ? { replace: true, state: { keepsScroll: true } } : undefined)}
            />
          ) : (
            <ModuleRoad key={subject} road={road} nameOf={nameOf} openModule={(id) => navigate(address(id))} />
          )}
        </>
      )}
    </div>
  );
}

/** The one skill to study now. */
function NextStop({ id, tree, map, next }: MapData & { id: string }) {
  const { params, set } = useAddressFilters();
  const mark = useSkillChange(() => updateStemSkillFn(id, { known: true }));
  const markKnown = () => {
    // Without a chosen stop, the map follows the next skill.
    if (params.has('at')) set('at', null);
    mark.mutate(undefined);
  };
  const topic = tree.get(id);
  const skill = map.get(id);
  // The server names the section of the skills that it suggests itself.
  const section = [...next.fix, ...next.ready].find((other) => other._id === id)?.section;
  const reason = skill && stateReason(skill);
  const field = tree.get(topic?.parents[0] ?? '')?.name;
  return (
    <section
      aria-label="Next skill"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-box px-5 py-4"
      style={{ background: 'color-mix(in oklab, var(--color-primary) 32%, var(--color-base-300))' }}
    >
      <MapPin className="h-7 w-7 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-[1_1_14rem]">
        <h2 className="text-xl leading-tight font-semibold break-words">
          <Link to={`/stem/topics/${id}`} className="link-hover">
            {topic?.name}
          </Link>
        </h2>
        <p className="mt-1 text-sm break-words text-base-content/85">
          {[section ? `${section.resourceTitle}, ${section.sectionName}` : field, reason].filter(Boolean).join('. ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button appearance="ghost" loading={mark.isPending} onClick={markKnown}>
          {!mark.isPending && <Check className="h-4 w-4" />}I know this
        </Button>
        <StartTimerButton
          start={{ resourceId: section?.resourceId, sectionId: section?.sectionId, topicId: id }}
          className={BTN.primary}
        />
      </div>
    </section>
  );
}

interface RoadFrameProps {
  stops: RoadStop[];
  here?: string;
  legend: typeof SKILL_LOOKS;
  /** The panel of a stop. `overlay` is for a narrow window, where the panel is over the road. */
  panel: (id: string, overlay?: { top: number; onClose: () => void }) => ReactNode;
  /** Opens the page of a stop. */
  onOpen?: (id: string) => void;
}

/** The road with its panel: beside it, or below the picked stop in a narrow window. */
function RoadFrame({ stops, here, legend, panel, onOpen }: RoadFrameProps) {
  const { params, set } = useAddressFilters();
  const { ref, width } = useWidth();
  const layout = useMemo(() => layRoad(stops.length, width), [stops.length, width]);
  const place = stops.findIndex((stop) => stop.id === params.get('at'));
  const chosen = stops[place]?.id;
  const picked = chosen ?? (layout.isNarrow ? undefined : (here ?? stops[0]?.id));
  const close = () => set('at', null);
  const isOver = width > 0 && layout.isNarrow;
  useEscape(close, isOver && Boolean(chosen));
  const isReady = width > 0;
  const navigationType = useNavigationType();
  const seen = useRef<string>(undefined);
  const clicked = useRef<string>(undefined);
  useEffect(() => {
    if (!isReady || picked === seen.current) return;
    const isFirst = seen.current === undefined;
    const isClick = picked === clicked.current;
    seen.current = picked;
    clicked.current = undefined;
    // Back restores the position by itself, and a stop must not move under the pointer.
    if (!picked || isClick || (isFirst && !(chosen && navigationType === 'PUSH'))) return;
    const isQuiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView(isFirst ? { block: 'center' } : { block: 'nearest', behavior: isQuiet ? 'auto' : 'smooth' });
  }, [isReady, picked, chosen, navigationType, ref]);
  return (
    <div className="relative flex flex-wrap items-start gap-5">
      <section className="surface min-w-0 flex-[999_1_35rem]" aria-label="Road">
        <div ref={ref}>
          {width > 0 && (
            <Road
              stops={stops}
              width={width}
              layout={layout}
              here={here}
              picked={picked}
              onPick={(id) => {
                if (id !== picked) clicked.current = id;
                set('at', isOver && id === chosen ? null : id);
              }}
              onOpen={onOpen}
            />
          )}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-base-300 px-5 py-3.5" aria-label="Legend">
          {legend.map((look) => (
            <li key={look} className="flex items-center gap-2 text-xs text-base-content/70">
              <LookMark look={look} />
              {LOOKS[look].label}
            </li>
          ))}
        </ul>
      </section>
      {width > 0 && picked &&
        (isOver ? panel(picked, { top: layout.points[place].y + STOP_SIZE / 2 + 10, onClose: close }) : panel(picked))}
    </div>
  );
}

const countText = (count: number, all: number) => `${count} of ${all} ${plural(all, 'skill', 'skills')}`;

function ModuleRoad({ road, nameOf, openModule }: { road: Roadmap; nameOf: (id: string) => string; openModule: (id: string) => void }) {
  const { set } = useAddressFilters();
  const lookOf = (module: RoadModule) => moduleLook(road.doneIn(module), module.skills.length);
  const stops = road.modules.map((module): RoadStop => {
    const done = road.doneIn(module);
    return {
      id: module.id,
      name: nameOf(module.id),
      detail: countText(done, module.skills.length),
      look: lookOf(module),
      part: done / module.skills.length,
    };
  });
  const row = (id: string, detail?: string): PanelRow => {
    const place = road.modules.findIndex((other) => other.id === id);
    const module = road.modules[place];
    return {
      id,
      name: nameOf(id),
      detail: detail ?? countText(road.doneIn(module), module.skills.length),
      look: lookOf(module),
      number: place + 1,
      onPick: () => set('at', id),
    };
  };
  return (
    <RoadFrame
      stops={stops}
      here={road.current?.id}
      legend={MODULE_LOOKS}
      onOpen={openModule}
      panel={(id, overlay) => {
        const place = road.modules.findIndex((other) => other.id === id);
        const module = road.modules[place];
        return (
          <RoadPanel
            {...overlay}
            title={nameOf(id)}
            detail={`Module ${place + 1} of ${road.modules.length}, ${countText(road.doneIn(module), module.skills.length)} done`}
            to={`/stem/topics/${id}`}
            actions={
              <Button size="sm" variant="primary" onClick={() => openModule(id)}>
                See its skills
              </Button>
            }
            lists={[
              {
                title: 'Take first',
                rows: road.takeFirst(module).map(({ id: other, left, needed }) => row(other, `${left} of ${needed} needed skills left`)),
              },
              {
                title: 'Come back after',
                rows: road
                  .comeBackAfter(module)
                  .map(({ id: other, waiting }) => row(other, `${waiting} ${plural(waiting, 'skill here waits', 'skills here wait')} for it`)),
              },
              { title: 'Leads to', rows: road.leadsTo(module).map((other) => row(other)) },
            ]}
          />
        );
      }}
    />
  );
}

interface SkillRoadProps {
  module: RoadModule;
  road: Roadmap;
  tree: TopicTree;
  map: SkillMap;
  openSkill: (skill: string, field: string) => void;
}

function SkillRoad({ module, road, tree, map, openSkill }: SkillRoadProps) {
  const navigate = useNavigate();
  const { params, set } = useAddressFilters();
  const { pathname } = useLocation();
  const here = road.nextIn(module);
  const picked = params.get('at') ?? here;
  const needs = map.get(picked ?? '')?.needs ?? [];
  const nameOf = (id: string) => tree.get(id)?.name ?? '';
  /** This road with the skill picked, because the next skill can change after its quiz. */
  const placeOf = (id: string) => {
    const query = new URLSearchParams(params);
    query.set('at', id);
    return `${pathname}?${query}`;
  };
  const stops = module.skills.map((id): RoadStop => {
    const look = road.state(id);
    const waits = look === 'later' ? road.waitsFor(id) : undefined;
    return { id, name: nameOf(id), look, detail: waits && `After ${nameOf(waits)}`, isNeeded: needs.includes(id) };
  });
  const row = (id: string): PanelRow => {
    const look = road.state(id);
    const field = road.modules.find((other) => other.skills.includes(id))?.id;
    return {
      id,
      name: nameOf(id),
      look,
      detail: field === module.id ? LOOKS[look].label : nameOf(field ?? tree.get(id)?.parents[0] ?? ''),
      onPick: () => (field ? openSkill(id, field) : navigate(`/stem/topics/${id}`)),
    };
  };
  const shown = (ids: string[]) => ids.filter((id) => tree.get(id) && !tree.get(id)?.archived).map(row);
  return (
    <RoadFrame
      stops={stops}
      here={here}
      legend={SKILL_LOOKS}
      panel={(id, overlay) => {
        const skill = map.get(id);
        const reason = skill && stateReason(skill);
        return (
          <RoadPanel
            {...overlay}
            title={nameOf(id)}
            detail={[LOOKS[road.state(id)].label, reason, skill && quizText(skill)].filter(Boolean).join('. ')}
            to={`/stem/topics/${id}`}
            actions={
              <>
                <KnownButton id={id} tree={tree} map={map} onKnown={() => set('at', road.nextAfter(module, id) ?? id)} />
                <QuizLink id={id} tree={tree} isHardcore origin={{ to: placeOf(id), name: nameOf(id) }} />
              </>
            }
            lists={[
              { title: 'Needs', rows: shown(skill?.needs ?? []) },
              { title: 'Opens', rows: shown(map.opens(id)) },
            ]}
          />
        );
      }}
    />
  );
}
