export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const boxBetween = (a: Point, b: Point): Box => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  right: Math.max(a.x, b.x),
  bottom: Math.max(a.y, b.y),
});

/** A hidden element has no size, so it touches nothing. */
export const touches = (box: Box, card: Box) =>
  card.right > card.left && card.bottom > card.top &&
  box.left < card.right && box.right > card.left && box.top < card.bottom && box.bottom > card.top;

const EDGE = 60;
const MAX_STEP = 18;

/** How far the page scrolls in one frame, faster near the edge of the window. */
export function scrollStep(y: number, height: number): number {
  const step = (distance: number) => Math.ceil((Math.min(distance, EDGE) / EDGE) * MAX_STEP);
  if (y < EDGE) return -step(EDGE - y);
  if (y > height - EDGE) return step(y - (height - EDGE));
  return 0;
}
