import type { IVnRoute } from '../types';

export const NODE_WIDTH = 176;
export const NODE_HEIGHT = 48;
const COLUMN_GAP = 56;
const ROW_GAP = 16;

export interface RouteNode {
  route: IVnRoute;
  x: number;
  y: number;
}

export interface RouteLine {
  key: string;
  /** The path of an SVG line. */
  path: string;
  /** The route at the start is finished. */
  isDone: boolean;
}

/**
 * The column of each route: one after the last of the routes that it waits for. Two computers can
 * make a loop together, so a link back to a route that is still open counts as no link.
 */
function columns(routes: IVnRoute[]): Map<string, number> {
  const byId = new Map(routes.map((route) => [route._id, route]));
  const found = new Map<string, number>();
  const open = new Set<string>();
  const columnOf = (route: IVnRoute): number => {
    const known = found.get(route._id);
    if (known !== undefined) return known;
    open.add(route._id);
    let column = 0;
    for (const id of route.after) {
      const before = byId.get(id);
      if (before && !open.has(id)) column = Math.max(column, columnOf(before) + 1);
    }
    open.delete(route._id);
    found.set(route._id, column);
    return column;
  };
  routes.forEach(columnOf);
  return found;
}

/** Places the routes in columns from left to right. A column keeps the order to play. */
export function routeMap(routes: IVnRoute[]) {
  const column = columns(routes);
  const filled: number[] = [];
  const nodes = new Map<string, RouteNode>();
  for (const route of routes) {
    const place = column.get(route._id) ?? 0;
    const row = filled[place] ?? 0;
    filled[place] = row + 1;
    nodes.set(route._id, { route, x: place * (NODE_WIDTH + COLUMN_GAP), y: row * (NODE_HEIGHT + ROW_GAP) });
  }
  const lines: RouteLine[] = [];
  for (const node of nodes.values()) {
    for (const id of node.route.after) {
      const from = nodes.get(id);
      // A line to the left can only come from a loop.
      if (!from || from.x >= node.x) continue;
      const [x1, y1] = [from.x + NODE_WIDTH, from.y + NODE_HEIGHT / 2];
      const [x2, y2] = [node.x, node.y + NODE_HEIGHT / 2];
      const bend = COLUMN_GAP / 2;
      lines.push({
        key: `${id}-${node.route._id}`,
        path: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
        isDone: from.route.completedByMe,
      });
    }
  }
  const count = Math.max(filled.length, 1);
  const rows = Math.max(...filled.map((used) => used ?? 0), 1);
  return {
    nodes: [...nodes.values()],
    lines,
    width: count * (NODE_WIDTH + COLUMN_GAP) - COLUMN_GAP,
    height: rows * (NODE_HEIGHT + ROW_GAP) - ROW_GAP,
  };
}
