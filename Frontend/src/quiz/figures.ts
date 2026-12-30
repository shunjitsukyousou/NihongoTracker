/**
 * The pictures of the generated problems. A question names its picture in a mark with the numbers of the
 * problem, as `[figure:plot t/s x/m 0,0;4,8]`. So a report keeps the picture in its text, and the
 * picture and the answer have the same numbers. `Figure.tsx` shows the shapes.
 */
export type Spot = [x: number, y: number];

export type Shape =
  | { kind: 'line'; points: Spot[]; look: 'curve' | 'axis' | 'guide' | 'thin'; isAccent?: boolean }
  | { kind: 'arrow'; from: Spot; to: Spot; isAccent?: boolean }
  | { kind: 'dot'; at: Spot; size: number; isAccent?: boolean }
  | { kind: 'text'; at: Spot; text: string; anchor: 'start' | 'middle' | 'end'; isName?: boolean };

export interface Drawing {
  width: number;
  height: number;
  shapes: Shape[];
}

const MARK = /\[figure:([^\]\n]+)\]/g;
export const figureMark = (...parts: (string | number)[]) => `[figure:${parts.join(' ')}]`;

const WIDTH = 340;
const HEIGHT = 220;
const BOX = { left: 46, right: 306, top: 26, bottom: 184 };
const NAMES = 'abcd';

const plain = (value: number) => `${Number(value.toFixed(3))}`;
const between = (from: Spot, to: Spot, count = 8): Spot[] =>
  Array.from({ length: count }, (_, at) => [from[0] + ((to[0] - from[0]) * (at + 1)) / count, from[1] + ((to[1] - from[1]) * (at + 1)) / count]);
const unit = (x: number, y: number): Spot => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
const line = (points: Spot[], look: 'curve' | 'axis' | 'guide' | 'thin' = 'curve', isAccent = false): Shape => ({ kind: 'line', points, look, isAccent });
const text = (at: Spot, words: string, anchor: 'start' | 'middle' | 'end' = 'middle', isName = false): Shape => ({ kind: 'text', at, text: words, anchor, isName });

/** A name beside a place, on the side with the most room. */
function nameAt(place: Spot, name: string, busy: Spot[], far = 16, width = WIDTH, height = HEIGHT): Shape {
  let best: { at: Spot; room: number } = { at: place, room: -1 };
  for (let step = 0; step < 16; step += 1) {
    const at: Spot = [place[0] + far * Math.cos((step * Math.PI) / 8), place[1] + far * Math.sin((step * Math.PI) / 8)];
    if (at[0] < 8 || at[0] > width - 8 || at[1] < 10 || at[1] > height - 8) continue;
    const room = Math.min(...busy.map((other) => Math.hypot(at[0] - other[0], at[1] - other[1])));
    if (room > best.room + 1e-6) best = { at, room };
  }
  return text([best.at[0], best.at[1] + 5], name, 'middle', true);
}

/** Two axes with their names. The horizontal one is at `middle`. */
function axes(xName: string, yName: string, middle = BOX.bottom, isNameLeft = false): Shape[] {
  return [
    { kind: 'arrow', from: [BOX.left, middle], to: [BOX.right + 22, middle] },
    { kind: 'arrow', from: [BOX.left, Math.max(BOX.bottom, middle)], to: [BOX.left, BOX.top - 18] },
    text([BOX.right + 24, middle - 8], xName, 'end'),
    text([BOX.left + (isNameLeft ? -8 : 8), BOX.top - 8], yName, isNameLeft ? 'end' : 'start'),
  ];
}

const spotsOf = (list: string): Spot[] => list.split(';').map((pair) => pair.split(',').map(Number) as Spot);
const distinct = (values: number[]) => [...new Set(values)];

/** Graphs with the value of each corner on the axes. A curve can have a name, and ~ makes it a parabola from its first to its last corner. */
function plot(xName: string, yName: string, ...curves: string[]): Drawing {
  const read = curves.map((curve) => {
    const [, name = '', bend = '', list] = /^(?:(\w)=)?([~^]?)(.+)$/.exec(curve)!;
    return { name, bend, corners: spotsOf(list) };
  });
  const all = read.flatMap(({ corners }) => corners);
  const [mostX, mostY, leastY] = [Math.max(...all.map(([x]) => x)), Math.max(0, ...all.map(([, y]) => y)), Math.min(0, ...all.map(([, y]) => y))];
  const at = ([x, y]: Spot): Spot => [
    BOX.left + (x / mostX) * (BOX.right - BOX.left),
    BOX.bottom - ((y - leastY) / (mostY - leastY)) * (BOX.bottom - BOX.top),
  ];
  const zero = at([0, 0])[1];
  const shapes = axes(xName, yName, zero);
  for (const [x, y] of all) if (x && y) shapes.push(line([[BOX.left, at([x, y])[1]], at([x, y])], 'guide'), line([at([x, y]), at([x, 0])], 'guide'));
  for (const x of distinct(all.map(([value]) => value))) if (x) shapes.push(text([at([x, 0])[0], zero + 16], plain(x)));
  for (const y of distinct([0, ...all.map(([, value]) => value)])) shapes.push(text([BOX.left - 6, at([0, y])[1] + 5], plain(y), 'end'));
  const drawn = read.map(({ name, bend, corners }) => {
    const [first, last] = [corners[0], corners[corners.length - 1]];
    const rise = (part: number) => (bend === '~' ? part * part : 1 - (1 - part) ** 2);
    const points = bend
      ? Array.from({ length: 25 }, (_, step): Spot => at([first[0] + ((last[0] - first[0]) * step) / 24, first[1] + (last[1] - first[1]) * rise(step / 24)]))
      : corners.map(at);
    return { name, points };
  });
  const busy = drawn.flatMap(({ points }) => points.slice(1).flatMap((point, place) => between(points[place], point, 4)));
  drawn.forEach(({ name, points }, place) => {
    shapes.push(line(points, 'curve', place === 0));
    const middle = points.length > 2 ? points[Math.round((points.length - 1) * 0.45)] : between(points[0], points[points.length - 1], 20)[12];
    if (name) shapes.push(nameAt(middle, name, busy));
  });
  return { width: WIDTH, height: HEIGHT, shapes };
}

/** One and a half waves of amplitude * sin(2πx/period + start * 90°). A place such as `3:P` is in quarters of the period. */
function wave(xName: string, yName: string, periodText: string, amplitudeText: string, startText: string, ...places: string[]): Drawing {
  const [period, amplitude, start] = [periodText, amplitudeText, startText].map(Number);
  const middle = (BOX.top + BOX.bottom) / 2 + 4;
  const tall = (BOX.bottom - BOX.top) / 2 - 8;
  // The last number needs a place before the name of the axis.
  const wide = (BOX.right - BOX.left - 26) / 6;
  const at = (quarters: number): Spot => [BOX.left + quarters * wide, middle - tall * Math.sin(((quarters + start) * Math.PI) / 2)];
  const curve = Array.from({ length: 73 }, (_, step) => at(step / 12));
  // The name of a crest near the axis needs the place on the right of it.
  const shapes = axes(xName, yName, middle, true);
  for (const side of [1, -1]) {
    shapes.push(line([[BOX.left, middle - side * tall], [BOX.right, middle - side * tall]], 'guide'), text([BOX.left - 6, middle - side * tall + 5], plain(side * amplitude), 'end'));
  }
  const numbers: Spot[] = [];
  for (let quarter = 1; quarter <= 6; quarter += 1) {
    const [x, y] = at(quarter);
    shapes.push(line([[x, middle], [x, y]], 'guide'));
    // Each number is on the free side of the axis: away from a crest, and beside a slope.
    const isZero = Math.abs(y - middle) < 1;
    const isAbove = isZero ? at(quarter + 0.1)[1] > middle : y > middle;
    const place: Spot = [x + (isZero ? 12 : 0), isAbove ? middle - 7 : middle + 16];
    shapes.push(text(place, plain((quarter * period) / 4)));
    numbers.push([place[0] - 6, place[1] - 5], [place[0] + 6, place[1] - 5]);
  }
  shapes.push(text([BOX.left - 6, middle + 5], '0', 'end'), line(curve, 'curve', true));
  const axis = between([BOX.left, middle], [BOX.right, middle], 60);
  for (const place of places) {
    const [quarters, name] = place.split(':');
    const spot = at(Number(quarters));
    shapes.push({ kind: 'dot', at: spot, size: 4 });
    // Beside a crest, the name is on the outside of the curve.
    const isBefore = Math.abs(at(Number(quarters) + 0.1)[1] - middle) > Math.abs(spot[1] - middle);
    const isBeside = !Number.isInteger(Number(quarters));
    shapes.push(isBeside ? text([spot[0] + (isBefore ? -14 : 14), spot[1] + 5], name, 'middle', true) : nameAt(spot, name, [...curve, ...numbers, ...axis]));
  }
  return { width: WIDTH, height: HEIGHT, shapes };
}

/** A wave between two values. It starts at an angle in degrees. A mark such as `1:π/6` is in quarters of the wave after a rising place in the middle, with its x. */
function sine(highText: string, lowText: string, startText: string, ...marks: string[]): Drawing {
  const [high, low, start] = [Number(highText), Number(lowText), Number(startText) / 90];
  const places = marks.map((mark) => ({ quarter: Number(mark.split(':')[0]), name: mark.split(':')[1] }));
  const end = places[places.length - 1].quarter + 0.6;
  const [most, least] = [Math.max(high, 0), Math.min(low, 0)];
  const toY = (value: number) => BOX.bottom - 8 - ((value - least) / (most - least)) * (BOX.bottom - BOX.top - 16);
  const at = (quarter: number): Spot => [
    BOX.left + ((quarter - start) / (end - start)) * (BOX.right - BOX.left - 16),
    toY((high + low) / 2 + ((high - low) / 2) * Math.sin((quarter * Math.PI) / 2)),
  ];
  const shapes = axes('x', 'y', toY(0));
  for (const value of distinct([high, low])) {
    shapes.push(line([[BOX.left, toY(value)], [BOX.right, toY(value)]], 'guide'));
    if (value) shapes.push(text([BOX.left - 6, toY(value) + 5], plain(value), 'end'));
  }
  shapes.push(text([BOX.left - 6, toY(0) + 5], '0', 'end'), line(Array.from({ length: 73 }, (_, step) => at(start + ((end - start) * step) / 72)), 'curve', true));
  for (const { quarter, name } of places) {
    const spot = at(quarter);
    shapes.push(line([[spot[0], toY(0)], spot], 'guide'), { kind: 'dot', at: spot, size: 3.5 });
    const isAbove = spot[1] > toY(0) + 1;
    const isOnAxis = Math.abs(spot[1] - toY(0)) < 1;
    // On the axis, the curve leaves two free places. One of them can have the text of the next place.
    const isRight = !places.some((other) => other.quarter === quarter + 1);
    const isUp = isOnAxis ? (quarter % 4 === 2) === isRight : isAbove;
    shapes.push(text([spot[0] + (isOnAxis ? (isRight ? 8 : -8) : 0), toY(0) + (isUp ? -7 : 17)], name, isOnAxis ? (isRight ? 'start' : 'end') : 'middle'));
  }
  return { width: WIDTH, height: HEIGHT, shapes };
}

/** The states a, b, and c of a gas, with values from 0 to 1 and without numbers. */
function gas(xName: string, yName: string, list: string, kind = ''): Drawing {
  const [wide, tall] = [BOX.right - BOX.left - 20, BOX.bottom - BOX.top - 10];
  const at = ([x, y]: Spot): Spot => [BOX.left + x * wide, BOX.bottom - y * tall];
  const states = spotsOf(list);
  const shapes = [...axes(xName, yName), text([BOX.left - 8, BOX.bottom + 14], 'O', 'middle', true)];
  if (kind === 'origin') {
    const near = states[0][0] < states[1][0] ? states[0] : states[1];
    shapes.push(line([at([0, 0]), at(near)], 'guide'));
  }
  // With xy the same everywhere, the curve is a hyperbola.
  const [[x, y], [x2]] = states;
  const track = kind === 'curve' ? Array.from({ length: 25 }, (_, step): Spot => at([x * (x2 / x) ** (step / 24), y * (x / x2) ** (step / 24)])) : states.map(at);
  shapes.push(line(track, 'curve', true));
  const legs = kind === 'curve' ? [[track[11], track[13]]] : track.slice(1).map((point, place) => [track[place], point]);
  for (const [from, to] of legs) {
    const [dx, dy] = unit(to[0] - from[0], to[1] - from[1]);
    const middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    shapes.push({ kind: 'arrow', from: [middle[0] - dx * 8, middle[1] - dy * 8], to: [middle[0] + dx * 8, middle[1] + dy * 8], isAccent: true });
  }
  const busy = track.slice(1).flatMap((point, place) => between(track[place], point));
  states.forEach((state, place) => shapes.push({ kind: 'dot', at: at(state), size: 3.5 }, nameAt(at(state), NAMES[place], [...busy, ...states.map(at)])));
  return { width: WIDTH, height: HEIGHT, shapes };
}

/** An arrow head in the middle of a field line. */
const headOn = (from: Spot, to: Spot, isOut: boolean): Shape => {
  const [dx, dy] = unit(to[0] - from[0], to[1] - from[1]);
  const middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const side = isOut ? 1 : -1;
  return { kind: 'arrow', from: [middle[0] - side * dx * 5, middle[1] - side * dy * 5], to: [middle[0] + side * dx * 5, middle[1] + side * dy * 5] };
};

/** Six field lines that are dense at one end, with a named place near each end. */
function bundle(denseSide: string, way: string, bend: string, denseName: string, thinName: string): Drawing {
  const at = (row: number, part: number): Spot => {
    const x = 22 + 296 * part;
    return [denseSide === 'left' ? x : WIDTH - x, 105 + (row - 2.5) * (9 + 21 * part ** 1.4) + Number(bend) * 16 * Math.sin(Math.PI * part)];
  };
  const shapes: Shape[] = [];
  for (let row = 0; row < 6; row += 1) {
    shapes.push(line(Array.from({ length: 25 }, (_, step) => at(row, step / 24)), 'thin'), headOn(at(row, 0.47), at(row, 0.52), way === 'out'));
  }
  for (const [part, name] of [[0.12, denseName], [0.86, thinName]] as const) {
    const [x, y] = at(0, part);
    shapes.push({ kind: 'dot', at: [x, y], size: 4, isAccent: true }, text([x, y - 10], name, 'middle', true));
  }
  return { width: WIDTH, height: HEIGHT, shapes };
}

function raysAt(center: Spot, long: number, isOut: boolean, count: number): Shape[] {
  return Array.from({ length: count }, (_, step) => {
    const [c, s] = [Math.cos((2 * Math.PI * step) / count), Math.sin((2 * Math.PI * step) / count)];
    const place = (far: number): Spot => [center[0] + far * c, center[1] + far * s];
    return [line([center, place(long)], 'thin'), headOn(place(long * 0.6), place(long * 0.75), isOut)];
  }).flat();
}

/** The field lines of one charge with two places. A place such as `4:a` is between two lines. */
function rays(sign: string, near: string, far: string): Drawing {
  const center: Spot = [170, 110];
  const shapes = [...raysAt(center, 104, sign === '+', 12), { kind: 'dot', at: center, size: 9 } as Shape];
  for (const [place, distance] of [[near, 40], [far, 86]] as const) {
    const [step, name] = place.split(':');
    const angle = ((Number(step) + 0.5) * Math.PI) / 6;
    const put = (long: number): Spot => [center[0] + long * Math.cos(angle), center[1] + long * Math.sin(angle)];
    shapes.push({ kind: 'dot', at: put(distance), size: 4, isAccent: true }, text([put(distance + 14)[0], put(distance + 14)[1] + 5], name, 'middle', true));
  }
  return { width: WIDTH, height: HEIGHT, shapes };
}

/** The field lines between two charges, which follow the direction of the field in small steps. */
function pairLines(isLike: boolean): Shape[] {
  const [half, middle] = [58, 110];
  const charges = [{ x: WIDTH / 2 - half, sign: 1 }, { x: WIDTH / 2 + half, sign: isLike ? 1 : -1 }];
  const shapes: Shape[] = [];
  for (const { x: from } of isLike ? charges : charges.slice(0, 1)) {
    for (let step = 0; step < 12; step += 1) {
      const angle = ((step + (isLike ? 0.5 : 0)) * Math.PI) / 6;
      let [x, y] = [from + 6 * Math.cos(angle), middle + 6 * Math.sin(angle)];
      const points: Spot[] = [[x, y]];
      while (points.length < 260 && x > 4 && x < WIDTH - 4 && y > 4 && y < HEIGHT - 4) {
        let [ex, ey] = [0, 0];
        for (const { x: place, sign } of charges) {
          const square = (x - place) ** 2 + (y - middle) ** 2;
          ex += (sign * (x - place)) / square;
          ey += (sign * (y - middle)) / square;
        }
        const [dx, dy] = unit(ex, ey);
        [x, y] = [x + 2 * dx, y + 2 * dy];
        points.push([x, y]);
        if (!isLike && Math.hypot(x - charges[1].x, y - middle) < 6) break;
      }
      const head = Math.min(points.length - 4, Math.max(8, Math.round(points.length * (points.length < 80 ? 0.5 : 0.35))));
      shapes.push(line(points, 'thin'), headOn(points[head], points[head + 3], true));
      // The lines that leave the picture come back into the other charge.
      const [endX, endY] = points[points.length - 1];
      if (!isLike && Math.hypot(endX - charges[1].x, endY - middle) > 8) {
        const mirrored = points.map(([px, py]): Spot => [WIDTH - px, py]);
        shapes.push(line(mirrored, 'thin'), headOn(mirrored[head + 3], mirrored[head], true));
      }
    }
  }
  return [...shapes, ...charges.map(({ x }): Shape => ({ kind: 'dot', at: [x, middle], size: 7, isAccent: true }))];
}

/** The field lines of a source. A turned picture has the same source, so the owner does not learn one picture. */
function source(name: string, turn = '0'): Drawing {
  const shapes: Shape[] = [];
  if (name === 'uniform') {
    for (let row = 0; row < 5; row += 1) {
      const [from, to]: Spot[] = [[60, 50 + row * 30], [280, 50 + row * 30]];
      shapes.push(line([from, to], 'thin'), headOn(from, to, true));
    }
  } else if (name === 'plus' || name === 'minus') {
    shapes.push(...raysAt([170, 110], 100, name === 'plus', 8 + (Number(turn) / 90) * 2), { kind: 'dot', at: [170, 110], size: 8, isAccent: true });
    return { width: WIDTH, height: HEIGHT, shapes };
  } else shapes.push(...pairLines(name === 'like'));
  const quarter = (Number(turn) * Math.PI) / 180;
  const [width, height] = Number(turn) % 180 ? [HEIGHT, WIDTH] : [WIDTH, HEIGHT];
  const turned = ([x, y]: Spot): Spot => {
    const [dx, dy] = [x - WIDTH / 2, y - HEIGHT / 2];
    return [width / 2 + dx * Math.cos(quarter) - dy * Math.sin(quarter), height / 2 + dx * Math.sin(quarter) + dy * Math.cos(quarter)];
  };
  return { width, height, shapes: shapes.map((shape) => moved(shape, turned)) };
}

function moved(shape: Shape, move: (at: Spot) => Spot): Shape {
  if (shape.kind === 'line') return { ...shape, points: shape.points.map(move) };
  if (shape.kind === 'arrow') return { ...shape, from: move(shape.from), to: move(shape.to) };
  return { ...shape, at: move(shape.at) };
}

const FORCE = 40;

/** A winding path from left to right with an arrow at a, b, c, and d: t with the motion, r against it, i to the inside, o to the outside. */
function path(first: string, kinds: string): Drawing {
  const side = first === 'up' ? 1 : -1;
  const at = (part: number): Spot => [24 + 68 * part, 105 - side * 46 * Math.sin(Math.PI * part)];
  const track = Array.from({ length: 81 }, (_, step) => at(step / 20));
  const end = track[80];
  const shapes: Shape[] = [line(track), { kind: 'arrow', from: track[79], to: [end[0] + 10, end[1] + (end[1] - track[79][1]) * 3] }];
  [...kinds].forEach((kind, place) => {
    const part = place + (place % 2 ? 0.62 : 0.4);
    const spot = at(part);
    const next = at(part + 0.01);
    const [tx, ty] = unit(next[0] - spot[0], next[1] - spot[1]);
    const isCrest = (place % 2 === 0) === side > 0;
    const inside: Spot = isCrest ? [-ty, tx] : [ty, -tx];
    const way: Spot = { t: [tx, ty], r: [-tx, -ty], i: inside, o: [-inside[0], -inside[1]] }[kind] as Spot;
    const to: Spot = [spot[0] + way[0] * FORCE, spot[1] + way[1] * FORCE];
    shapes.push({ kind: 'dot', at: spot, size: 4 }, { kind: 'arrow', from: spot, to, isAccent: true }, nameAt(spot, NAMES[place], [...track, ...between(spot, to)]));
  });
  return { width: WIDTH, height: HEIGHT, shapes };
}

/** A bend from above with four forces. `order` has the numbers of the ones to the front, the inside, the outside, and the back. */
function bend(order: string, way: string, start: string): Drawing {
  const side = way === 'left' ? 1 : -1;
  const center: Spot = [side > 0 ? 70 : 230, 195];
  const at = (radius: number, degrees: number): Spot => [center[0] + side * radius * Math.cos((degrees * Math.PI) / 180), center[1] - radius * Math.sin((degrees * Math.PI) / 180)];
  const track = (radius: number) => Array.from({ length: 19 }, (_, step) => at(radius, step * 5));
  const isUp = start === 'up';
  const spot = at(125, 45);
  const inside = unit(center[0] - spot[0], center[1] - spot[1]);
  const ahead = at(125, isUp ? 46 : 44);
  const front = unit(ahead[0] - spot[0], ahead[1] - spot[1]);
  const ways: Spot[] = [front, inside, [-inside[0], -inside[1]], [-front[0], -front[1]]];
  const lane = track(125);
  const [from, to] = isUp ? [lane[0], lane[2]] : [lane[18], lane[16]];
  const shapes: Shape[] = [line(track(95), 'thin'), line(track(155), 'thin'), line(lane, 'guide'), { kind: 'arrow', from, to }];
  const ends = ways.map(([x, y]): Spot => [spot[0] + x * 44, spot[1] + y * 44]);
  const busy = [...track(95), ...track(155), ...lane, ...ends.flatMap((end) => between(spot, end))];
  ends.forEach((end, place) => shapes.push({ kind: 'arrow', from: spot, to: end, isAccent: true }, nameAt(end, `F${'₀₁₂₃₄'[Number(order[place])]}`, busy, 16, 300)));
  shapes.push({ kind: 'dot', at: spot, size: 5 });
  return { width: 300, height: HEIGHT, shapes };
}

/** A thrown ball on its way up, at the top, or on its way down, with an arrow for the velocity and one for the acceleration. */
function thrown(stage: string, velocity: string, acceleration: string): Drawing {
  const at = (part: number): Spot => [50 + 240 * part, 190 - 4 * 130 * part * (1 - part)];
  const track = Array.from({ length: 41 }, (_, step) => at(step / 40));
  const part = { up: 0.25, top: 0.5, down: 0.75 }[stage]!;
  const spot = at(part);
  const along = unit(240, -4 * 130 * (1 - 2 * part));
  const ways: Record<string, Spot> = { along, back: [-along[0], -along[1]], inside: [-along[1], along[0]], right: [1, 0], up: [0, -1], down: [0, 1] };
  const ends = [[velocity, 56], [acceleration, velocity === acceleration ? 34 : 46]].map(([way, long]): Spot => [spot[0] + ways[way][0] * Number(long), spot[1] + ways[way][1] * Number(long)]);
  const busy = [...track, ...ends.flatMap((end) => between(spot, end))];
  return {
    width: WIDTH,
    height: HEIGHT,
    shapes: [
      line(track, 'guide'),
      { kind: 'arrow', from: track[4], to: track[6] },
      { kind: 'arrow', from: spot, to: ends[0], isAccent: true },
      { kind: 'arrow', from: spot, to: ends[1] },
      { kind: 'dot', at: spot, size: 4.5 },
      nameAt(ends[0], 'v', busy, 14),
      nameAt(ends[1], 'a', busy, 14),
    ],
  };
}

const KINDS = new Map<string, (...parts: string[]) => Drawing>(Object.entries({ plot, wave, sine, gas, bundle, rays, source, path, bend, thrown }));

const spotsIn = (shape: Shape) => (shape.kind === 'line' ? shape.points : shape.kind === 'arrow' ? [shape.from, shape.to] : [shape.at]);

/** Draws the text of a mark, or gives null when it is no picture of the app. */
export function drawFigure(spec: string): Drawing | null {
  const [kind, ...parts] = spec.trim().split(/ +/);
  try {
    const drawing = KINDS.get(kind)?.(...parts);
    const isRight = drawing?.shapes.every((shape) => spotsIn(shape).flat().every(Number.isFinite) && (shape.kind !== 'text' || !shape.text.includes('NaN')));
    return isRight ? drawing! : null;
  } catch {
    // The owner can write such a mark in a card, and then it stays a text.
    return null;
  }
}

/** Takes the pictures out of a text. */
export function splitFigures(input: string): { text: string; figures: string[] } {
  const figures: string[] = [];
  const words = input.replace(MARK, (mark, spec: string) => {
    if (!drawFigure(spec)) return mark;
    figures.push(spec);
    return ' ';
  });
  return figures.length ? { text: words.replace(/ {2,}/g, ' ').trim(), figures } : { text: input, figures };
}
