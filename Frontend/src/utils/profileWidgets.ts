import { ProfileWidgetId, ProfileWidgetLayout } from '../types';

interface ProfileWidgetMeta {
  id: ProfileWidgetId;
  label: string;
  /** Set only when the label does not explain what the widget shows. */
  description?: string;
  /** Only shown on the owner's own profile (never rendered for other visitors). */
  ownerOnly?: boolean;
}

// Order here is the canonical default order of the left column on the profile.
export const PROFILE_WIDGETS: ProfileWidgetMeta[] = [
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
    id: 'currentMedia',
    label: 'Current Content',
    description: 'Up to three works you have logged recently and have not finished.',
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
    label: 'Immersion Goals',

    ownerOnly: true,
  },
  {
    id: 'achievements',
    label: 'Featured Achievements',

  },
];

export const PROFILE_WIDGET_META: Record<ProfileWidgetId, ProfileWidgetMeta> =
  PROFILE_WIDGETS.reduce(
    (acc, w) => {
      acc[w.id] = w;
      return acc;
    },
    {} as Record<ProfileWidgetId, ProfileWidgetMeta>
  );

const DEFAULT_PROFILE_LAYOUT: ProfileWidgetLayout[] =
  PROFILE_WIDGETS.map((w) => ({ id: w.id, visible: true }));

/**
 * Merge a saved layout with the canonical widget list:
 *  - drops unknown/removed widget ids,
 *  - appends any newly-added widgets (not yet in the saved layout) at the end,
 *    visible by default,
 * so old saved layouts keep working as widgets are added or removed.
 */
export function resolveProfileLayout(
  saved?: ProfileWidgetLayout[] | null
): ProfileWidgetLayout[] {
  if (!saved || saved.length === 0) return DEFAULT_PROFILE_LAYOUT;

  const known = new Set(PROFILE_WIDGETS.map((w) => w.id));
  const seen = new Set<ProfileWidgetId>();
  const merged: ProfileWidgetLayout[] = [];

  for (const item of saved) {
    if (!item || !known.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push({ id: item.id, visible: item.visible !== false });
  }

  for (const w of PROFILE_WIDGETS) {
    if (!seen.has(w.id)) merged.push({ id: w.id, visible: true });
  }

  return merged;
}
