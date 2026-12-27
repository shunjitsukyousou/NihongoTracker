import { describe, expect, it } from 'vitest';
import { speedByVolume, volumeChangeText } from './volumeSpeed';

const log = (volume: number | undefined, chars: number | undefined, time: number | undefined, pass?: number) => ({
  volume, chars, time, pass,
});

describe('speedByVolume', () => {
  it('joins the logs of a volume and keeps a reread apart', () => {
    const speeds = speedByVolume([
      log(2, 9000, 60), log(1, 5000, 60), log(1, 10000, 60), log(1, 12000, 60, 2),
      log(undefined, 5000, 60), log(3, 5000, undefined), log(3, undefined, 60),
    ]);
    expect(speeds).toEqual({
      volumes: [1, 2],
      passes: [{ pass: 1, speeds: [7500, 9000] }, { pass: 2, speeds: [12000, null] }],
      missing: 3,
    });
    expect(volumeChangeText(speeds)).toBe('20% faster in volume 2 than in volume 1');
  });

  it('says when the speed fell or stayed', () => {
    expect(volumeChangeText(speedByVolume([log(1, 10000, 60), log(4, 5000, 60)]))).toBe('50% slower in volume 4 than in volume 1');
    expect(volumeChangeText(speedByVolume([log(1, 5000, 60), log(4, 5000, 60)]))).toBe('The same speed in volume 4 and in volume 1');
  });

  it('has no change without two volumes in one pass', () => {
    expect(volumeChangeText(speedByVolume([log(1, 5000, 60), log(2, 5000, 60, 2)]))).toBeNull();
  });
});
