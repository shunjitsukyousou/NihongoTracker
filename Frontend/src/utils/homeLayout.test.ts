import { describe, expect, it } from 'vitest';
import type { HomeBlockId } from '../types';
import { defaultLayout, resolveLayout } from './blockLayout';
import { HOME_BLOCKS, homeColumns, homeRows } from './homeLayout';

const all = HOME_BLOCKS.map(({ id }) => id);

describe('resolveLayout', () => {
  it('keeps the saved order and adds new blocks at the end', () => {
    const saved = [{ id: 'month', visible: false }, { id: 'today', visible: true }] as const;
    const layout = resolveLayout(HOME_BLOCKS, [...saved]);
    expect(layout.slice(0, 2)).toEqual(saved);
    expect(layout.map(({ id }) => id)).toEqual(['month', 'today', 'waiting', 'examPlan', 'continue', 'activity', 'challenges', 'onThisDay', 'levelPicks']);
  });

  it('ignores unknown and repeated blocks', () => {
    const saved = [{ id: 'old', visible: true }, { id: 'today', visible: false }, { id: 'today', visible: true }];
    const layout = resolveLayout<string>(HOME_BLOCKS, saved);
    expect(layout).toHaveLength(HOME_BLOCKS.length);
    expect(layout[0]).toEqual({ id: 'today', visible: false });
    expect(resolveLayout(HOME_BLOCKS, null)).toEqual(defaultLayout(HOME_BLOCKS));
  });
});

describe('homeRows', () => {
  it('has the known order without a change', () => {
    const rows = homeRows(all);
    expect(rows.map(({ id, ids }) => ids ?? id)).toEqual(['today', 'waiting', 'examPlan', 'continue', ['activity', 'challenges', 'month', 'onThisDay', 'levelPicks']]);
    expect(homeColumns(rows[4].ids!)).toEqual([['activity'], ['challenges', 'month', 'onThisDay', 'levelPicks']]);
  });

  it('starts a new row after a wide block', () => {
    const shown: HomeBlockId[] = ['month', 'levelPicks', 'today', 'onThisDay', 'activity'];
    expect(homeRows(shown).map(({ id, ids }) => ids ?? id)).toEqual([['month', 'levelPicks'], 'today', ['onThisDay', 'activity']]);
    expect(homeColumns(['onThisDay', 'activity', 'month'])).toEqual([['onThisDay', 'month'], ['activity']]);
  });
});
