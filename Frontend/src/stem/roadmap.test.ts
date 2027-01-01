import { describe, expect, it } from 'vitest';
import { buildRoadmap, subjectsWithRoad } from './roadmap';
import { buildSkillMap } from './skillMap';
import { buildTopicTree } from './topicTree';
import type { SkillState, StemSkill, StemTopic } from './types';

const topic = (_id: string, parent: string | null, order: number, archived = false) =>
  ({ _id, name: _id, parents: parent ? [parent] : [], order, archived, color: null, level: 1 }) as unknown as StemTopic;

const skill = (_id: string, needs: string[], state: SkillState = 'not-started') =>
  ({ _id, needs, state, known: null }) as unknown as StemSkill;

const topics = [
  topic('math', null, 1),
  topic('algebra', 'math', 1),
  topic('logic', 'math', 2),
  topic('calculus', 'math', 3),
  // The list has the need after the skill.
  topic('equations', 'algebra', 1),
  topic('numbers', 'algebra', 2),
  topic('inequalities', 'algebra', 3),
  topic('sets', 'logic', 1),
  topic('limits', 'calculus', 1),
  topic('series', 'calculus', 2),
  topic('physics', null, 2),
  topic('motion', 'physics', 1),
];

function road(states: Record<string, SkillState> = {}, goals: string[] | null = null, tree = topics) {
  const map = buildSkillMap(
    [
      skill('numbers', []),
      skill('equations', ['numbers']),
      skill('inequalities', ['equations', 'sets']),
      skill('sets', ['numbers']),
      skill('limits', ['equations']),
      skill('series', ['limits', 'inequalities']),
    ].map((one) => ({ ...one, state: states[one._id] ?? one.state })),
  );
  return buildRoadmap(map, buildTopicTree(tree), 'math', goals);
}
const ids = (map: ReturnType<typeof road>) => map.modules.map(({ id, skills }) => [id, ...skills].join(' '));

describe('buildRoadmap', () => {
  it('puts a skill after the ones that it needs', () => {
    expect(ids(road())).toEqual(['algebra numbers equations inequalities', 'logic sets', 'calculus limits series']);
  });

  it('keeps only what the goals need', () => {
    expect(ids(road({}, ['limits']))).toEqual(['algebra numbers equations', 'calculus limits']);
    expect(ids(road({}, ['logic']))).toEqual(['algebra numbers', 'logic sets']);
  });

  it('goes to the first module with a skill to study', () => {
    const start = road();
    expect(start.current?.id).toBe('algebra');
    expect(start.nextIn(start.modules[0])).toBe('numbers');
    // Inequalities wait for a later module, so the user goes on.
    const later = road({ numbers: 'solid', equations: 'solid' });
    expect(later.current?.id).toBe('logic');
    expect(later.state('inequalities')).toBe('later');
    expect(later.waitsFor('inequalities')).toBe('logic');
    expect(later.comeBackAfter(later.modules[0])).toEqual([{ id: 'logic', waiting: 1 }]);
    const back = road({ numbers: 'solid', equations: 'solid', sets: 'solid' });
    expect(back.current?.id).toBe('algebra');
    expect(back.waitsFor('inequalities')).toBeUndefined();
  });

  it('goes on after a mark, and returns to a skill that was left out', () => {
    const start = road();
    const [algebra] = start.modules;
    expect(start.nextAfter(algebra, 'numbers')).toBe('equations');
    expect(start.nextAfter(algebra, 'inequalities'), 'the mark covers the others').toBeUndefined();
    const extra = road({ equations: 'solid' }, null, [...topics, topic('motion2', 'physics', 2)]);
    expect(extra.nextAfter(extra.modules[0], 'numbers'), 'a done skill is left out').toBe('inequalities');
    const [, , calculus] = start.modules;
    expect(start.nextAfter({ ...calculus, skills: ['sets', 'limits', 'series'] }, 'series')).toBeUndefined();
    expect(start.nextAfter({ ...calculus, skills: ['sets', 'limits'] }, 'limits')).toBe('sets');
  });

  it('puts a started skill before a new one, and does not go back for a fading one', () => {
    const map = road({ numbers: 'fading', sets: 'learning' });
    expect(map.nextIn(map.modules[0])).toBe('equations');
    expect(map.nextIn(map.modules[1])).toBe('sets');
    expect(map.doneIn(map.modules[0])).toBe(1);
  });

  it('counts what a module needs, and where it leads', () => {
    const map = road({ numbers: 'solid' });
    expect(map.takeFirst(map.modules[2])).toEqual([
      { id: 'algebra', needed: 3, left: 2 },
      { id: 'logic', needed: 1, left: 1 },
    ]);
    expect(map.leadsTo(map.modules[0])).toEqual(['logic', 'calculus']);
    expect(map.leadsTo(map.modules[2])).toEqual([]);
  });

  it('leaves out an archived skill, and nothing waits for it', () => {
    const tree = topics.map((one) => (one._id === 'numbers' ? { ...one, archived: true } : one));
    const map = road({}, null, tree);
    expect(map.modules[0].skills).toEqual(['equations', 'inequalities']);
    expect(map.state('equations')).toBe('ready');
  });

  it('has a road only for a subject with skills', () => {
    const map = buildSkillMap([skill('numbers', [])]);
    expect(subjectsWithRoad(map, buildTopicTree(topics)).map(({ _id }) => _id)).toEqual(['math']);
  });
});
