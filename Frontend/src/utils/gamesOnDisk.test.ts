import { describe, expect, it } from 'vitest';
import type { IDisk, IProgram, IProgramOnDisk } from '../api/programsApi';
import { programsOnDisk, sizeText, type DiskFilter, type DiskOrder } from './gamesOnDisk';

const item = (_id: string, state: IProgramOnDisk['state'], bytes: number | null, isFinished = false) =>
  ({ _id, state, bytes, isFinished, folder: null });
const disk: IDisk = {
  programs: [item('a', 'installed', 5), item('b', 'missing', null, true), item('c', 'installed', 9, true), item('d', 'unknown', null), item('e', 'away', null)],
  totalBytes: 14,
  isCounting: false,
};
const programs = ['a', 'b', 'c', 'd', 'e'].map((_id) => ({ _id }) as IProgram);
const ids = (filter: DiskFilter, order: DiskOrder = 'launched') =>
  programsOnDisk(programs, disk, filter, order).map(({ program }) => program._id).join('');

describe('games on the disk', () => {
  it('filters and sorts the programs', () => {
    expect(ids('all')).toBe('abcde');
    expect(ids('installed')).toBe('ac');
    expect(ids('finished')).toBe('c');
    expect(ids('missing')).toBe('be');
    expect(ids('all', 'size')).toBe('cabde');
    expect(programsOnDisk(programs, undefined, 'all', 'size')).toHaveLength(5);
  });

  it('writes the space', () => {
    expect(sizeText(10)).toBe('1 KB');
    expect(sizeText(700 * 1024 ** 2)).toBe('700 MB');
    expect(sizeText(1.5 * 1024 ** 3)).toBe('1.5 GB');
    expect(sizeText(210.4 * 1024 ** 3)).toBe('210 GB');
  });
});
