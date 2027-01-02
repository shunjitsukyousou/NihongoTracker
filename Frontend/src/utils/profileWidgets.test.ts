import { describe, expect, it } from 'vitest';
import type { ProfileWidgetId } from '../types';
import { sideCards, topRows } from './profileWidgets';

const saved = (...ids: string[]) => ids.map((id) => ({ id: id as ProfileWidgetId, visible: true }));
const hidden = (id: ProfileWidgetId) => ({ id, visible: false });

describe('topRows', () => {
  it('puts the totals beside the calendar, also with the order of an older version', () => {
    expect(topRows()).toEqual([['profileStats', 'immersionActivity'], ['progressStats']]);
    expect(topRows(saved('profileStats', 'about', 'progressStats', 'immersionActivity'))).toEqual(topRows());
  });

  it('follows the order and the hidden parts', () => {
    expect(topRows(saved('progressStats', 'immersionActivity'))).toEqual([['progressStats'], ['immersionActivity', 'profileStats']]);
    expect(topRows([hidden('progressStats'), hidden('profileStats')])).toEqual([['immersionActivity']]);
  });
});

describe('sideCards', () => {
  const MORE = ['favoriteCharacters', 'favoritePeople', 'favoriteStudios'];

  it('joins the favorites only when they follow each other', () => {
    expect(sideCards()).toEqual([['currentMedia'], ['immersionGoals'], ['favorites', ...MORE], ['achievements']]);
    expect(sideCards(saved('favorites', 'achievements', 'favoriteCharacters', 'currentMedia', 'immersionGoals'))).toEqual([['favorites'], ['achievements'], MORE, ['currentMedia'], ['immersionGoals']]);
    expect(sideCards([hidden('favorites')])).toContainEqual(MORE);
  });
});
