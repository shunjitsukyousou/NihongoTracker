import { describe, expect, it } from 'vitest';
import { layRoad } from './roadLayout';

describe('layRoad', () => {
  it('turns at the end of each row', () => {
    const { points, line } = layRoad(5, 900);
    expect(points).toHaveLength(6);
    expect(points[3].y).toBe(points[0].y);
    expect(points[4].x).toBeCloseTo(points[3].x);
    expect(points[4].y).toBeGreaterThan(points[3].y);
    expect(points[5].x).toBeLessThan(points[4].x);
    expect(line(3)).not.toContain('A');
    expect(line(4)).toContain('A');
  });

  it('goes down the page in a narrow window', () => {
    const { points, isNarrow, line } = layRoad(3, 350);
    expect(isNarrow).toBe(true);
    expect(points.every(({ x }) => x < 100)).toBe(true);
    expect(line(2)).toContain('C');
  });

  it('keeps all stops inside', () => {
    for (const width of [300, 576, 700, 780, 1100])
      for (const { x } of layRoad(43, width).points) {
        expect(x).toBeGreaterThan(24);
        expect(x).toBeLessThan(width - 24);
      }
  });
});
