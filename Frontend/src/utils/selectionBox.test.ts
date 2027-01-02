import { expect, test } from 'vitest';
import { boxBetween, scrollStep, touches } from './selectionBox';

test('makes the same box in each direction', () => {
  const box = { left: 10, top: 20, right: 30, bottom: 50 };
  expect(boxBetween({ x: 10, y: 20 }, { x: 30, y: 50 })).toEqual(box);
  expect(boxBetween({ x: 30, y: 20 }, { x: 10, y: 50 })).toEqual(box);
});

test('finds the cards that the box touches', () => {
  const box = { left: 10, top: 10, right: 50, bottom: 50 };
  expect(touches(box, { left: 40, top: 40, right: 90, bottom: 90 })).toBe(true);
  expect(touches(box, { left: 0, top: 0, right: 100, bottom: 100 })).toBe(true);
  expect(touches(box, { left: 50, top: 10, right: 90, bottom: 50 })).toBe(false);
  expect(touches(box, { left: 20, top: 20, right: 20, bottom: 20 })).toBe(false);
});

test('scrolls only near an edge, and never faster than the limit', () => {
  expect(scrollStep(300, 600)).toBe(0);
  expect(scrollStep(50, 600)).toBe(-3);
  expect(scrollStep(-500, 600)).toBe(-18);
  expect(scrollStep(900, 600)).toBe(18);
});
