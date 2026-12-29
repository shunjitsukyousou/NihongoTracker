import type { StemSkill } from './types';

export interface SkillMap {
  all: StemSkill[];
  get: (id: string) => StemSkill | undefined;
  /** The skills that need this one directly. */
  opens: (id: string) => string[];
  /** All skills that need this one, also through others. */
  above: (id: string) => Set<string>;
  /** The number of steps from this skill down to one that needs nothing. */
  depth: (id: string) => number;
  /** The nearest marked skills that make this one known. */
  coveredBy: (id: string) => string[];
}

/** The direct needs of some skills that are not solid, without doubles. */
export function weakNeeds(map: SkillMap, topics: string[]): string[] {
  const needs = new Set(topics.flatMap((id) => map.get(id)?.needs ?? []));
  return [...needs].filter((id) => !topics.includes(id) && map.get(id)?.state !== 'solid');
}

/** Reads the skills of the server. Their links have no loop. */
export function buildSkillMap(skills: StemSkill[]): SkillMap {
  const byId = new Map(skills.map((skill) => [skill._id, skill]));
  const openings = new Map<string, string[]>();
  for (const { _id: id, needs } of skills)
    for (const need of needs) openings.set(need, [...(openings.get(need) ?? []), id]);
  const opens = (id: string) => openings.get(id) ?? [];

  const depths = new Map<string, number>();
  const depth = (id: string): number => {
    const saved = depths.get(id);
    if (saved !== undefined) return saved;
    const steps = Math.max(0, ...(byId.get(id)?.needs ?? []).map((need) => 1 + depth(need)));
    depths.set(id, steps);
    return steps;
  };

  /** Goes up from a skill, and stops at each skill that `goesOn` refuses. */
  const climb = (id: string, goesOn: (id: string) => boolean) => {
    const found = new Set<string>();
    const waiting = [...opens(id)];
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
      if (found.has(next)) continue;
      found.add(next);
      if (goesOn(next)) waiting.push(...opens(next));
    }
    return found;
  };
  const above = (id: string) => climb(id, () => true);
  const coveredBy = (id: string) => {
    if (byId.get(id)?.known !== 'covered') return [];
    const found = climb(id, (other) => byId.get(other)?.known === 'covered');
    return [...found].filter((other) => byId.get(other)?.known === 'marked');
  };
  return { all: skills, get: (id) => byId.get(id), opens, above, depth, coveredBy };
}
