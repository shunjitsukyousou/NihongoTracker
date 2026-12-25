import { expect, test } from 'vitest';
import { groupDeletes } from './deletedLogs';

test('keeps the logs of one delete together, the newest delete first', () => {
  const log = (id: string, side: string, deletedAt: string) => ({ id, side, deletedAt });
  const groups = groupDeletes([
    log('a', 'languages', '2026-12-01T10:00:00.000Z'),
    log('b', 'languages', '2026-12-01T10:00:00.000Z'),
    log('c', 'stem', '2026-12-02T10:00:00.000Z'),
    log('d', 'stem', '2026-12-01T10:00:00.000Z'),
  ]);
  expect(groups.map((group) => group.logs.map((item) => item.id))).toEqual([['c'], ['a', 'b'], ['d']]);
});
