import { expect, it } from 'vitest';
import { croppedFile } from './croppedFile';

/** A canvas with these pixels, in a browser that can write these types. */
const canvas = (pixels: number[], types = ['image/jpeg', 'image/webp']) =>
  ({
    width: pixels.length / 4,
    height: 1,
    getContext: () => ({ getImageData: () => ({ data: pixels }) }),
    toBlob: (done: (blob: Blob) => void, type: string) => done(new Blob(['x'], { type: types.includes(type) ? type : 'image/png' })),
  }) as unknown as HTMLCanvasElement;

const SOLID = [1, 2, 3, 255, 4, 5, 6, 255];
const CLEAR = [1, 2, 3, 255, 0, 0, 0, 0];

it.each([
  [SOLID, undefined, 'cat-cropped.jpg', 'image/jpeg'],
  [CLEAR, undefined, 'cat-cropped.webp', 'image/webp'],
  [CLEAR, ['image/jpeg'], 'cat-cropped.png', 'image/png'],
])('keeps transparent pixels', async (pixels, types, name, type) => {
  const file = await croppedFile(canvas(pixels, types), 'cat.png');
  expect([file?.name, file?.type]).toEqual([name, type]);
});
