import { expect, it } from 'vitest';
import { COVER_PIXELS, photoSize } from './photos';

it('makes a large photo smaller and keeps its shape', () => {
  expect(photoSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
  expect(photoSize(800, 600)).toEqual({ width: 800, height: 600 });
  // A long screenshot keeps its width as far as possible.
  expect(photoSize(1000, 3000)).toEqual({ width: 1000, height: 3000 });
  expect(photoSize(500, 12_000)).toEqual({ width: 250, height: 6000 });
  expect(photoSize(20_000, 1)).toEqual({ width: 6000, height: 1 });
  expect(photoSize(2000, 3000, COVER_PIXELS)).toEqual({ width: 816, height: 1225 });
});
