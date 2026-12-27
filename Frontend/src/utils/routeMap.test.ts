import { describe, expect, it } from 'vitest';
import type { IVnRoute } from '../types';
import { NODE_WIDTH, routeMap } from './routeMap';

const route = (id: string, after: string[] = [], completedByMe = false): IVnRoute => ({
  _id: id, name: id, characterId: null, type: 'main', spoiler: 0, completedByMe,
  createdAt: '2026-12-01T10:00:00Z', after, stats: null,
});
const placesOf = (map: ReturnType<typeof routeMap>) =>
  Object.fromEntries(map.nodes.map(({ route: { _id }, x, y }) => [_id, [Math.round(x / (NODE_WIDTH + 56)), y / 64]]));

describe('routeMap', () => {
  it('puts a route after the last one that it waits for', () => {
    const map = routeMap([route('true', ['a', 'b']), route('common', [], true), route('a', ['common']), route('b', ['a'])]);
    expect(placesOf(map)).toEqual({ common: [0, 0], a: [1, 0], b: [2, 0], true: [3, 0] });
    expect(map.lines.map(({ key, isDone }) => [key, isDone])).toEqual([
      ['a-true', false], ['b-true', false], ['common-a', true], ['a-b', false],
    ]);
    expect(map.width).toBe(4 * NODE_WIDTH + 3 * 56);
  });

  it('keeps the order to play in a column', () => {
    expect(placesOf(routeMap([route('b'), route('a')]))).toEqual({ b: [0, 0], a: [0, 1] });
    expect(routeMap([route('b'), route('a')]).height).toBe(112);
  });

  it('draws a loop and a missing route without a problem', () => {
    const map = routeMap([route('a', ['b']), route('b', ['a']), route('c', ['gone'])]);
    expect(map.nodes).toHaveLength(3);
    expect(map.lines).toHaveLength(1);
  });
});
