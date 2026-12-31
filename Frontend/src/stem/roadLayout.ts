/** Below this width, the road goes down the page with the names beside it. */
const NARROW = 576;
/** The width of a name below its stop. */
export const NAME_WIDTH = 144;
export const STOP_SIZE = 48;
/** The space from the edge to the first stop of a row. A turn of the road needs it. */
const INSET = 140;
/** The space from the edge to the middle of the road in a turn. */
const TURN_EDGE = 26;

export interface RoadPoint {
  x: number;
  y: number;
}

export interface RoadLayout {
  isNarrow: boolean;
  height: number;
  thickness: number;
  /** One point for each stop, and one for the end of the road. */
  points: RoadPoint[];
  /** The line of the road from its start to a point. */
  line: (last: number) => string;
}

/** Places the stops of a road. In a wide space, each second row goes back to the left. */
export function layRoad(stops: number, width: number): RoadLayout {
  const isNarrow = width < NARROW;
  const columns = width >= 780 ? 4 : 3;
  const rowHeight = isNarrow ? 92 : 178;
  const radius = rowHeight / 2;
  const top = isNarrow ? 64 : 76;
  const rowOf = (place: number) => Math.floor(place / columns);
  const goesRight = (row: number) => row % 2 === 0;

  const points = Array.from({ length: stops + 1 }, (_, place): RoadPoint => {
    if (isNarrow) return { x: place % 2 ? 78 : 42, y: top + place * rowHeight };
    const along = (place % columns) * ((width - INSET * 2) / (columns - 1));
    const row = rowOf(place);
    return { x: goesRight(row) ? INSET + along : width - INSET - along, y: top + row * rowHeight };
  });

  const line = (last: number) => {
    const [first] = points;
    let path = isNarrow ? `M${first.x} 0L${first.x} ${first.y}` : `M0 ${first.y}L${first.x} ${first.y}`;
    for (let place = 1; place <= last; place++) {
      const from = points[place - 1];
      const to = points[place];
      if (isNarrow) path += `C${from.x} ${from.y + radius} ${to.x} ${to.y - radius} ${to.x} ${to.y}`;
      else if (from.y === to.y) path += `L${to.x} ${to.y}`;
      else {
        const right = goesRight(rowOf(place - 1));
        const turn = right ? width - TURN_EDGE - radius : TURN_EDGE + radius;
        path += `L${turn} ${from.y}A${radius} ${radius} 0 0 ${right ? 1 : 0} ${turn} ${to.y}L${to.x} ${to.y}`;
      }
    }
    return path;
  };

  // The names of the last row are below the road. The end of the road has no name.
  const endsAlone = stops % columns === 0;
  const space = isNarrow || endsAlone ? 50 : 116;
  return { isNarrow, height: points[stops].y + space, thickness: isNarrow ? 26 : 34, points, line };
}
