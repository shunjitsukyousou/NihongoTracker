import { describe, expect, it } from 'vitest';
import { contrast, textOn, type Rgb } from './coverColor';

describe('cover colors', () => {
  it('computes the contrast of WCAG', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21);
    expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2);
  });

  it('selects a text color that is easy to read on each color', () => {
    const steps = [0, 51, 102, 153, 204, 255];
    for (const red of steps)
      for (const green of steps)
        for (const blue of steps) {
          const color: Rgb = [red, green, blue];
          expect(contrast(color, textOn(color))).toBeGreaterThan(4.3);
        }
  });
});
