import { describe, expect, it } from 'vitest';
import type { IVnRoute, IVnRoutesResponse } from '../types';
import { routeForNewLog, safeRouteLabel } from './vnRoutes';

const route = (id: string, values: Partial<IVnRoute> = {}): IVnRoute => ({
  _id: id, name: id, characterId: null, type: 'main', spoiler: 0, completedByMe: false,
  createdAt: '2026-12-01T10:00:00Z', after: [], stats: null, ...values,
});
const list = (routes: IVnRoute[], last: string | null, next: string | null): IVnRoutesResponse => ({
  characters: [], routes, myLastRouteId: last, nextRouteId: next,
});

describe('routes of a VN', () => {
  it('hides the name of a spoiler until the route is finished', () => {
    expect(safeRouteLabel(route('Yuki'))).toBe('Yuki');
    expect(safeRouteLabel(route('Yuki', { spoiler: 1 }))).toBe('Hidden route');
    expect(safeRouteLabel(route('Yuki', { spoiler: 1 }), true)).toBe('Yuki');
    expect(safeRouteLabel(route('Yuki', { spoiler: 1, completedByMe: true }))).toBe('Yuki');
  });

  it('starts a log with the next route only after the last one is finished', () => {
    const [open, done] = [route('A'), route('A', { completedByMe: true })];
    expect(routeForNewLog(list([open, route('B')], 'A', 'A'))).toBe('A');
    expect(routeForNewLog(list([done, route('B')], 'A', 'B'))).toBe('B');
    expect(routeForNewLog(list([done], 'A', null))).toBe('A');
    expect(routeForNewLog(list([route('B')], null, 'B'))).toBeNull();
  });
});
