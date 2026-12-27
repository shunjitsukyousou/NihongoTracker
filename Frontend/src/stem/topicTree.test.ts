import { describe, expect, it } from 'vitest';
import { buildTopicTree, canHold, foldName, matchTopics, moveSibling } from './topicTree';
import type { StemTopic } from './types';

function topic(id: string, parents: string[], order: number, more: Partial<StemTopic> = {}): StemTopic {
  return {
    _id: id, name: id, parents, order, color: null, archived: false, level: 1, minutes: 0, logs: 0,
    exercises: { tried: 0, right: 0 }, ...more,
  };
}

const tree = buildTopicTree([
  topic('physics', [], 2, { color: '#222222' }),
  topic('math', [], 1, { color: '#111111' }),
  topic('algebra', ['math'], 2, { level: 2 }),
  topic('calculus', ['math'], 1, { level: 2 }),
  topic('vectors', ['algebra', 'physics'], 1, { level: 3 }),
]);

describe('matchTopics', () => {
  it('puts the closest names first', () => {
    const topics = ['Linear algebra', 'Algebraic fractions', 'Vectors', 'Álgebra'].map((name) => topic(name, [], 1));
    expect(matchTopics(topics, 'ALGEBRA').map(({ name }) => name)).toEqual(['Álgebra', 'Algebraic fractions', 'Linear algebra']);
  });
});

describe('buildTopicTree', () => {
  it('sorts siblings and shows a topic below each parent', () => {
    expect(tree.below(null).map((item) => item._id)).toEqual(['math', 'physics']);
    expect(tree.below('math').map((item) => item._id)).toEqual(['calculus', 'algebra']);
    expect(tree.below('physics').map((item) => item._id)).toEqual(['vectors']);
    expect(tree.paths('vectors')).toEqual([['math', 'algebra', 'vectors'], ['physics', 'vectors']]);
  });

  it('takes the color from above', () => {
    expect(tree.color('vectors')).toBe('#111111');
    expect(tree.color('missing')).toBeNull();
  });

  it('keeps three levels and no loops', () => {
    const get = (id: string) => tree.get(id)!;
    expect(canHold(tree, get('physics'), 'algebra')).toBe(true);
    expect(canHold(tree, get('calculus'), 'algebra')).toBe(false);
    expect(canHold(tree, get('algebra'), 'math')).toBe(false);
    expect(canHold(tree, get('algebra'), 'algebra')).toBe(false);
    expect(canHold(tree, get('vectors'), 'calculus')).toBe(false);
  });
});

describe('moveSibling', () => {
  const list = [topic('a', [], 1), topic('hidden', [], 2, { archived: true }), topic('b', [], 3), topic('c', [], 4)];
  const shown = (item: StemTopic) => !item.archived;

  it('steps over hidden siblings and keeps them in the list', () => {
    expect(moveSibling(list, 'b', -1, shown)).toEqual(['b', 'a', 'hidden', 'c']);
    expect(moveSibling(list, 'a', 1, shown)).toEqual(['hidden', 'b', 'a', 'c']);
  });

  it('stops at the ends', () => {
    expect(moveSibling(list, 'a', -1, shown)).toBeNull();
    expect(moveSibling(list, 'c', 1, shown)).toBeNull();
  });
});

it('compares names without accents, case, and spaces', () => {
  expect(foldName('  Análise   COMBINATÓRIA ')).toBe('analise combinatoria');
});
