import { describe, expect, it } from 'vitest';
import { remainingRows } from './playlistRows';

describe('remainingRows', () => {
  const [logged, failed, unselected] = ['logged', 'failed', 'unselected'].map((id) => ({ id }));

  it('keeps the failed videos and the ones without a try', () => {
    expect(remainingRows([logged, failed, unselected], [logged, failed], [failed])).toEqual([failed, unselected]);
  });

  it('keeps nothing when all videos are logged', () => {
    expect(remainingRows([logged], [logged], [])).toEqual([]);
  });
});
