import { deepFreeze } from '../math';

// The lanes round the villa on Friday morning as data: metres, x east, z south. Yaw 0 faces -z.

export interface LanesPlace {
  x: number;
  z: number;
  yaw: number;
}

export interface LanesWall {
  x: number;
  z: number;
  yaw: number;
  length: number;
}

export interface LanesTree {
  x: number;
  z: number;
  yaw: number;
  size: number;
}

export const LANES_BOUNDS = deepFreeze({ x0: -100, x1: 100, z0: -100, z1: 100 });
export const LANES_WALL_HEIGHT = 2.8;
export const LANES_WALL_THICK = 0.5;
export const LANES_VEHICLE = deepFreeze({ length: 5, width: 2.4, height: 2.2 });
export const LANES_TRUNK = 0.55;

// Just inside the villa's gate, facing east.
export const LANES_START: LanesPlace = deepFreeze({ x: -84, z: 0, yaw: -Math.PI / 2 });
export const LANES_VILLA_GATE = deepFreeze({ x: -79, z: 0, yaw: -Math.PI / 2, width: 4.2 });

// Six places, the nearest to the start first.
export const LANES_VEHICLES: readonly LanesPlace[] = deepFreeze([
  { x: -42, z: -28.6, yaw: -1.23 },
  { x: -27, z: 37, yaw: 1.05 },
  { x: 3, z: -35.2, yaw: -0.82 },
  { x: 29, z: 39.8, yaw: -2.38 },
  { x: 41, z: -44.8, yaw: -1.79 },
  { x: 62, z: 9.2, yaw: -1.71 },
]);

// What is open: lanes as polylines with a half width, and the olive groves as single points.
interface Lane {
  half: number;
  points: readonly (readonly [number, number])[];
}

const lane = (half: number, ...points: [number, number][]): Lane => ({ half, points });

const LANES: readonly Lane[] = [
  lane(7, [-88, 0], [-82, 0]),
  lane(3.6, [-84, 0], [-66, 0], [-56, -2]),
  // North to the chicken truck.
  lane(3.8, [-57, -1], [-55, -16], [-46, -27], [-29, -33]),
  lane(4.2, [-56, -2], [-46, 10], [-32, 8], [-12, -4], [6, 0]),
  lane(3.8, [-12, -4], [-9, -24], [6, -38]),
  lane(3.8, [6, -38], [22, -49], [45, -44]),
  lane(3.8, [-46, 10], [-41, 29], [-20, 41]),
  lane(3.8, [6, 0], [14, 24], [33, 44]),
  lane(4.2, [6, 0], [30, -7], [46, 7], [68, 10]),
  // The olive groves and the paths into them.
  lane(2.8, [-29, -33], [-22, -52], [-14, -58]),
  lane(15, [-9, -63]),
  lane(2.8, [-20, 41], [-13, 56]),
  lane(16, [-8, 66]),
  lane(2.8, [68, 10], [72, 26]),
  lane(13, [74, 34]),
];

const segmentDistance = (x: number, z: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]): number => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

// Metres to the earth wall: negative in the open, positive behind it. The wobble keeps the walls from running straight.
export function lanesOutside(x: number, z: number): number {
  let best = Infinity;
  for (const { half, points } of LANES)
    for (let i = 0; i < Math.max(1, points.length - 1); i++) best = Math.min(best, segmentDistance(x, z, points[i]!, points[i + 1] ?? points[i]!) - half);
  return best + 0.35 * Math.sin(x * 0.41 + z * 0.13) * Math.cos(z * 0.37 - x * 0.09);
}

type Point = [number, number];

// The line where lanesOutside is zero, traced on a grid (marching squares), joined into chains.
function contour(cell: number): Point[][] {
  const { x0, x1, z0, z1 } = LANES_BOUNDS;
  const cols = Math.round((x1 - x0) / cell);
  const rows = Math.round((z1 - z0) / cell);
  const values: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) values.push(lanesOutside(x0 + i * cell, z0 + j * cell) || 1e-6);
  const value = (i: number, j: number) => values[j * (cols + 1) + i]!;
  const points = new Map<string, Point>();
  const links = new Map<string, string[]>();
  const crossing = (ai: number, aj: number, bi: number, bj: number): string => {
    const key = `${ai},${aj},${bi},${bj}`;
    if (!points.has(key)) {
      const t = value(ai, aj) / (value(ai, aj) - value(bi, bj));
      points.set(key, [x0 + (ai + (bi - ai) * t) * cell, z0 + (aj + (bj - aj) * t) * cell]);
      links.set(key, []);
    }
    return key;
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const cut: string[] = [];
      // The cell's edges in turn round it, so that a saddle pairs neighbours.
      if (value(i, j) > 0 !== value(i + 1, j) > 0) cut.push(crossing(i, j, i + 1, j));
      if (value(i + 1, j) > 0 !== value(i + 1, j + 1) > 0) cut.push(crossing(i + 1, j, i + 1, j + 1));
      if (value(i, j + 1) > 0 !== value(i + 1, j + 1) > 0) cut.push(crossing(i, j + 1, i + 1, j + 1));
      if (value(i, j) > 0 !== value(i, j + 1) > 0) cut.push(crossing(i, j, i, j + 1));
      for (let k = 0; k + 1 < cut.length; k += 2) {
        links.get(cut[k]!)!.push(cut[k + 1]!);
        links.get(cut[k + 1]!)!.push(cut[k]!);
      }
    }
  const seen = new Set<string>();
  const chains: Point[][] = [];
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const chain: Point[] = [];
    let at: string | undefined = start;
    while (at !== undefined) {
      seen.add(at);
      chain.push(points.get(at)!);
      at = links.get(at)!.find((next) => !seen.has(next));
    }
    // Every chain is a loop: the bounds are all behind the wall.
    chain.push(chain[0]!);
    chains.push(chain);
  }
  return chains;
}

// Douglas-Peucker.
function simplify(chain: readonly Point[], tolerance: number): Point[] {
  if (chain.length < 3) return [...chain];
  let worst = 0;
  let at = 0;
  for (let i = 1; i + 1 < chain.length; i++) {
    const d = segmentDistance(chain[i]![0], chain[i]![1], chain[0]!, chain[chain.length - 1]!);
    if (d > worst) [worst, at] = [d, i];
  }
  // A loop's ends meet, so it is always cut at least once.
  const closed = chain[0]![0] === chain[chain.length - 1]![0] && chain[0]![1] === chain[chain.length - 1]![1];
  if (worst <= tolerance && !closed) return [chain[0]!, chain[chain.length - 1]!];
  return [...simplify(chain.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(chain.slice(at), tolerance)];
}

export const LANES_WALLS: readonly LanesWall[] = deepFreeze(
  contour(1.5).flatMap((chain) => {
    const line = simplify(chain, 0.25);
    return line.slice(1).map(([bx, bz], i) => {
      const [ax, az] = line[i]!;
      // Long along z at yaw 0, a little over the joint.
      return { x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(bx - ax, bz - az), length: Math.hypot(bx - ax, bz - az) + 0.3 };
    });
  }),
);

// Walks from a point in the open towards `yaw` until the wall; the thing there faces back.
function atWall(x: number, z: number, yaw: number): LanesPlace {
  const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
  let far = 0;
  while (far < 30 && lanesOutside(x + dx * far, z + dz * far) < 0) far += 0.1;
  return { x: x + dx * far, z: z + dz * far, yaw: Math.atan2(dx, dz) };
}

// Three closed gates in the walls, and the grocery with its shutter down.
export const LANES_GATES: readonly LanesPlace[] = deepFreeze([atWall(-51, 2, 0.75), atWall(-24, 2, Math.PI - 0.55), atWall(28, -6, 0.3)]);
export const LANES_GROCERY: LanesPlace = deepFreeze(atWall(-19, 0, 0.55));

// The olives of the three groves: scattered, clear of the walls and of each other.
function grove(cx: number, cz: number, radius: number, seed: number): LanesTree[] {
  let state = seed;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const trees: LanesTree[] = [];
  for (let tries = 0; tries < 400; tries++) {
    const tree = { x: cx + (random() * 2 - 1) * radius, z: cz + (random() * 2 - 1) * radius, yaw: random() * Math.PI * 2, size: 3.4 + random() * 1.6 };
    if (lanesOutside(tree.x, tree.z) > -2.2 || trees.some((other) => Math.hypot(other.x - tree.x, other.z - tree.z) < 5.5)) continue;
    trees.push(tree);
  }
  return trees;
}

export const LANES_TREES: readonly LanesTree[] = deepFreeze([...grove(-9, -63, 15, 11), ...grove(-8, 66, 16, 23), ...grove(74, 34, 13, 37)]);
