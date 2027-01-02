import { ProfileWidgetId, ProfileWidgetLayout } from '../types';
import { resolveLayout, type BlockMeta } from './blockLayout';

/** The parts of the panel at the top of the profile. Keep the IDs of both lists equal to `PROFILE_WIDGETS` in `Server/src/settings.rs`. */
export const TOP_WIDGETS: BlockMeta<ProfileWidgetId>[] = [
  { id: 'profileStats', label: 'Level and totals' },
  { id: 'immersionActivity', label: 'Study activity' },
  { id: 'progressStats', label: 'Levels of languages and STEM' },
];

/** The cards beside the activity. */
export const SIDE_WIDGETS: BlockMeta<ProfileWidgetId>[] = [
  {
    id: 'currentMedia',
    label: 'Current content',
    description: 'Up to three works you have logged recently and have not finished, and up to three active STEM resources.',
  },
  { id: 'immersionGoals', label: 'Goals' },
  { id: 'favorites', label: 'Favorite media' },
  { id: 'favoriteCharacters', label: 'Favorite characters' },
  { id: 'favoritePeople', label: 'Favorite people' },
  { id: 'favoriteStudios', label: 'Favorite studios' },
  { id: 'achievements', label: 'Achievements' },
];

export const PROFILE_WIDGETS = [...TOP_WIDGETS, ...SIDE_WIDGETS];

export const resolveTopLayout = (saved?: ProfileWidgetLayout[] | null) => resolveLayout(TOP_WIDGETS, saved);
const FAVORITES: ProfileWidgetId[] = ['favorites', 'favoriteCharacters', 'favoritePeople', 'favoriteStudios'];

/** An older layout has no people and studios. They then follow its other favorites, and not the last card. */
export function resolveSideLayout(saved?: ProfileWidgetLayout[] | null): ProfileWidgetLayout[] {
  const layout = resolveLayout(SIDE_WIDGETS, saved);
  const known = new Set(saved?.map(({ id }) => id));
  const isNew = ({ id }: ProfileWidgetLayout) => FAVORITES.includes(id) && !known.has(id);
  const older = layout.filter((item) => !isNew(item));
  const last = older.map(({ id }) => FAVORITES.includes(id)).lastIndexOf(true);
  return last < 0 ? layout : [...older.slice(0, last + 1), ...layout.filter(isNew), ...older.slice(last + 1)];
}

const shownIds = (layout: ProfileWidgetLayout[]) => layout.filter(({ visible }) => visible).map(({ id }) => id);

/** The rows of the top panel. The totals and the calendar share a row. The levels are below it, unless the owner moved them to the start. */
export function topRows(saved?: ProfileWidgetLayout[] | null): ProfileWidgetId[][] {
  const shown = shownIds(resolveTopLayout(saved));
  const pair = shown.filter((id) => id !== 'progressStats');
  const levels = shown.filter((id) => id === 'progressStats');
  return (shown[0] === 'progressStats' ? [levels, pair] : [pair, levels]).filter((row) => row.length > 0);
}

/** The cards beside the activity. Favorites that follow each other share one card. */
export function sideCards(saved?: ProfileWidgetLayout[] | null): ProfileWidgetId[][] {
  const isFavorite = (id?: ProfileWidgetId) => id !== undefined && FAVORITES.includes(id);
  const cards: ProfileWidgetId[][] = [];
  for (const id of shownIds(resolveSideLayout(saved))) {
    const last = cards[cards.length - 1];
    if (isFavorite(id) && isFavorite(last?.[0])) last.push(id);
    else cards.push([id]);
  }
  return cards;
}
