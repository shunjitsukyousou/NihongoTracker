import { ProfileWidgetId, ProfileWidgetLayout } from '../types';
import { resolveLayout, type BlockMeta } from './blockLayout';

// Order here is the canonical default order of the left column on the profile.
export const PROFILE_WIDGETS: BlockMeta<ProfileWidgetId>[] = [
  {
    id: 'profileStats',
    label: 'Profile Stats',

  },
  {
    id: 'about',
    label: 'About',

  },
  {
    id: 'favorites',
    label: 'Favorite Media',

  },
  {
    id: 'favoriteCharacters',
    label: 'Favorite Characters',

  },
  {
    id: 'currentMedia',
    label: 'Current Content',
    description: 'Up to three works you have logged recently and have not finished, and up to three active STEM resources.',
  },
  {
    id: 'progressStats',
    label: 'Progress Stats',

  },
  {
    id: 'immersionActivity',
    label: 'Immersion Activity',

  },
  {
    id: 'immersionGoals',
    label: 'Goals',

  },
  {
    id: 'achievements',
    label: 'Featured Achievements',

  },
];

export const resolveProfileLayout = (saved?: ProfileWidgetLayout[] | null): ProfileWidgetLayout[] =>
  resolveLayout(PROFILE_WIDGETS, saved);
