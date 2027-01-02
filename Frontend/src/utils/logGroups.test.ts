import { expect, test } from 'vitest';
import type { ILog } from '../types';
import { groupLogs } from './logGroups';

const log = (_id: string, playlistBatchId?: string) => ({ _id, playlistBatchId }) as ILog;

test('makes one entry from the videos of a playlist, at the place of the first one', () => {
  const groups = groupLogs([log('a'), log('b', 'list'), log('c'), log('d', 'list'), log('e', ' ')]);
  expect(groups.map(({ logs, isPlaylist }) => [logs.map(({ _id }) => _id).join(), isPlaylist])).toEqual([
    ['a', false],
    ['b,d', true],
    ['c', false],
    ['e', false],
  ]);
});
