import type { SkillMap } from './skillMap';
import type { TopicTree } from './topicTree';
import type { SkillState } from './types';

/** `later` is a skill that is not started and still needs another one. */
export type StopState = Exclude<SkillState, 'not-started'> | 'ready' | 'later';

export interface RoadModule {
  id: string;
  /** Its skills on this road. A skill never stands before one of them that it needs. */
  skills: string[];
}

export interface NeededModule {
  id: string;
  /** The skills of the module that the other one needs. */
  needed: number;
  left: number;
}

export interface Roadmap {
  modules: RoadModule[];
  state: (skill: string) => StopState;
  /** Whether the user can go on without this skill. A fading skill does not send the user back. */
  isDone: (skill: string) => boolean;
  doneIn: (module: RoadModule) => number;
  /** The first module with a skill to study now. */
  current?: RoadModule;
  /** The skill to study now in a module. One that the user started comes first. */
  nextIn: (module: RoadModule) => string | undefined;
  /** The next stop of a module after the user marks a skill as known. The mark also covers what the skill needs. */
  nextAfter: (module: RoadModule, skill: string) => string | undefined;
  /** The last module further on that a skill still waits for. */
  waitsFor: (skill: string) => string | undefined;
  /** The modules before this one with skills that it still needs. */
  takeFirst: (module: RoadModule) => NeededModule[];
  /** The modules further on that skills of this one wait for, with the number of these skills. */
  comeBackAfter: (module: RoadModule) => { id: string; waiting: number }[];
  /** The modules further on that need a skill of this one directly. */
  leadsTo: (module: RoadModule) => string[];
}

/**
 * The fields of Math in the order to study them, with the IDs of `Stem/src/seeds.rs`. A few fields need
 * each other, so no order fits all skills. Number theory is late because only Numerical methods needs it.
 */
const FIELD_ORDER = [1, 10, 2, 3, 4, 7, 5, 11, 12, 8, 13, 14, 15, 16, 17, 18, 6, 9, 19].map(
  (field) => `57e0${'1'.padStart(10, '0')}${String(field).padStart(10, '0')}`,
);

function fieldsOf(tree: TopicTree, subject: string) {
  const place = (id: string) => (FIELD_ORDER.includes(id) ? FIELD_ORDER.indexOf(id) : FIELD_ORDER.length);
  return tree
    .below(subject)
    .filter((field) => !field.archived)
    .map((field) => field._id)
    .sort((a, b) => place(a) - place(b));
}

/** Puts each skill after the ones of the list that it needs, and keeps the order of the list otherwise. */
function inOrder(skills: string[], below: (id: string) => Set<string>) {
  const waiting = [...skills];
  const sorted: string[] = [];
  while (waiting.length) {
    const next = waiting.findIndex((id) => !waiting.some((other) => below(id).has(other)));
    sorted.push(...waiting.splice(Math.max(0, next), 1));
  }
  return sorted;
}

/** The subjects with skills, because the others have no road. */
export function subjectsWithRoad(map: SkillMap, tree: TopicTree) {
  return tree
    .below(null)
    .filter(({ _id: id, archived }) => !archived && fieldsOf(tree, id).some((field) => tree.below(field).some((topic) => map.get(topic._id))));
}

/** The road of a subject. With `goals` (skills or fields), it has only what they need. */
export function buildRoadmap(map: SkillMap, tree: TopicTree, subject: string, goals: string[] | null): Roadmap {
  const belowOf = new Map<string, Set<string>>();
  const below = (id: string): Set<string> => {
    const saved = belowOf.get(id);
    if (saved) return saved;
    const found = new Set<string>();
    for (const need of map.get(id)?.needs ?? []) {
      found.add(need);
      for (const other of below(need)) found.add(other);
    }
    belowOf.set(id, found);
    return found;
  };

  const wanted =
    goals &&
    new Set(
      goals
        .flatMap((goal) => (map.get(goal) ? [goal] : map.all.map((skill) => skill._id).filter((id) => tree.isBelow(id, goal))))
        .flatMap((id) => [id, ...below(id)]),
    );
  const moduleOf = new Map<string, string>();
  const modules: RoadModule[] = [];
  for (const field of fieldsOf(tree, subject)) {
    const skills = tree
      .below(field)
      .filter((topic) => !topic.archived && map.get(topic._id) && !moduleOf.has(topic._id) && (!wanted || wanted.has(topic._id)))
      .map((topic) => topic._id);
    for (const id of skills) moduleOf.set(id, field);
    if (skills.length) modules.push({ id: field, skills: inOrder(skills, below) });
  }
  const placeOf = new Map(modules.map((module, place) => [module.id, place]));
  const placeOfSkill = (id: string) => placeOf.get(moduleOf.get(id) ?? '') ?? -1;

  const isDone = (id: string) => {
    const state = map.get(id)?.state;
    return !state || state === 'solid' || state === 'fading' || Boolean(tree.get(id)?.archived);
  };
  const state = (id: string): StopState => {
    const skill = map.get(id);
    if (skill && skill.state !== 'not-started') return skill.state;
    return (skill?.needs ?? []).every(isDone) ? 'ready' : 'later';
  };
  const nextIn = (module: RoadModule) =>
    module.skills.find((id) => state(id) === 'learning') ?? module.skills.find((id) => state(id) === 'ready');
  const waitsFor = (id: string) => {
    const places = [...below(id)].filter((need) => !isDone(need)).map(placeOfSkill);
    const last = Math.max(-1, ...places);
    return last > placeOfSkill(id) ? modules[last].id : undefined;
  };
  const place = (module: RoadModule) => placeOf.get(module.id) ?? 0;

  return {
    modules,
    state,
    isDone,
    doneIn: (module) => module.skills.filter(isDone).length,
    current: modules.find((module) => nextIn(module)),
    nextIn,
    nextAfter: ({ skills }, skill) => {
      const open = skills.filter((id) => id !== skill && !isDone(id) && !below(skill).has(id));
      return open.find((id) => skills.indexOf(id) > skills.indexOf(skill)) ?? open[0];
    },
    waitsFor,
    takeFirst: (module) => {
      const needs = new Set(module.skills.flatMap((id) => [...below(id)]));
      return modules
        .slice(0, place(module))
        .map(({ id, skills }) => {
          const needed = skills.filter((skill) => needs.has(skill));
          return { id, needed: needed.length, left: needed.filter((skill) => !isDone(skill)).length };
        })
        .filter(({ left }) => left > 0);
    },
    comeBackAfter: (module) => {
      const waits = module.skills.map(waitsFor);
      return modules
        .map(({ id }) => ({ id, waiting: waits.filter((other) => other === id).length }))
        .filter(({ waiting }) => waiting > 0);
    },
    leadsTo: (module) =>
      modules
        .slice(place(module) + 1)
        .filter(({ skills }) => skills.some((id) => map.get(id)?.needs.some((need) => moduleOf.get(need) === module.id)))
        .map(({ id }) => id),
  };
}
