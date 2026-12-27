import { describe, expect, it } from 'vitest';
import { pictureFileName } from './chartPicture';

describe('pictureFileName', () => {
  it('has the title and the day', () => {
    expect(pictureFileName('Speed by hour of the day', '2026-12-27')).toBe('speed-by-hour-of-the-day-2026-12-27.png');
  });
  it('keeps the letters of all languages', () => {
    expect(pictureFileName('Time in 百合!', '2026-12-27')).toBe('time-in-百合-2026-12-27.png');
    expect(pictureFileName('?', '2026-12-27')).toBe('chart-2026-12-27.png');
  });
});
