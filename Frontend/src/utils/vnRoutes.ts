import { createVnRouteFn } from '../api/vnRoutesApi';
import { ROUTE_TYPE_LABELS } from '../constants/labels';
import type { IVnRoute, IVnRoutesResponse } from '../types';

/** Name that the backend gives the common route when the user gives none. */
const VN_COMMON_ROUTE_NAME = 'Common route';

export type VnRouteChoice =
  | { kind: 'none' }
  | { kind: 'route'; routeId: string }
  | { kind: 'common' }
  | { kind: 'character'; characterId: string; name: string }
  | { kind: 'other'; name: string };

export const NO_VN_ROUTE: VnRouteChoice = { kind: 'none' };

export function isVndbMediaId(mediaId: string | undefined | null): mediaId is string {
  return Boolean(mediaId && /^v\d+$/.test(mediaId));
}

/** Show the app label for the default common route, and the stored name for others. */
export function vnRouteLabel(
  route: Pick<IVnRoute, 'name' | 'type'>
): string {
  return route.type === 'common' && route.name === VN_COMMON_ROUTE_NAME
    ? ROUTE_TYPE_LABELS.common
    : route.name;
}

/** Whether the name of a route can spoil the VN. A finished route has nothing more to spoil. */
export function isHiddenRoute(route: Pick<IVnRoute, 'spoiler' | 'completedByMe'>): boolean {
  return route.spoiler > 0 && !route.completedByMe;
}

/** The name to show in a place where a spoiler must not show. */
export function safeRouteLabel(route: IVnRoute, showSpoilers = false): string {
  return isHiddenRoute(route) && !showSpoilers ? 'Hidden route' : vnRouteLabel(route);
}

/**
 * The route that a new log starts with: the one of the last log, or the next one when that route is
 * finished.
 */
export function routeForNewLog({ routes, myLastRouteId, nextRouteId }: IVnRoutesResponse): string | null {
  const last = routes.find((route) => route._id === myLastRouteId);
  return last?.completedByMe && nextRouteId ? nextRouteId : myLastRouteId;
}

/**
 * Turn the picker choice into a route ID. Create the route when it does not exist yet.
 * `reuseExisting` links a typed name to an existing route with the same name.
 */
export async function resolveVnRouteChoice(
  mediaId: string,
  choice: VnRouteChoice
): Promise<string | null> {
  switch (choice.kind) {
    case 'none':
      return null;
    case 'route':
      return choice.routeId;
    case 'common':
      return (await createVnRouteFn(mediaId, { type: 'common', spoiler: 0, reuseExisting: true }))
        .routeId;
    case 'character':
      return (
        await createVnRouteFn(mediaId, {
          name: choice.name,
          characterId: choice.characterId,
          type: 'main',
          spoiler: 0,
          reuseExisting: true,
        })
      ).routeId;
    case 'other': {
      const name = choice.name.trim();
      if (!name) return null;
      return (
        await createVnRouteFn(mediaId, { name, type: 'other', spoiler: 0, reuseExisting: true })
      ).routeId;
    }
    default:
      return null;
  }
}
