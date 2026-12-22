import { ENEMY_NAV_CELL, ENEMY_NAV_CLEARANCE, ENEMY_NAV_HEADROOM, PLAYER_STEP_HEIGHT } from './constants';
import type { Box, BuiltCourse, GroundPatch } from './course';
import { rotate, vec3, type Quat, type Vec3 } from './math';
import { terrainHeightAt } from './terrain';

const EPS = 1e-6;
const CELL = ENEMY_NAV_CELL;
// Orthogonal and diagonal step costs, in tenths of a cell.
const ORTH = 10;
const DIAG = 14;
const BUCKETS = DIAG + 1;
const UNIT = CELL / ORTH;
// Neighbour order: +x, -x, +z, -z, then the diagonals, each made of one x and one z side.
const DX = [1, -1, 0, 0, 1, 1, -1, -1] as const;
const DZ = [0, 0, 1, -1, 1, -1, 1, -1] as const;
const SIDES: readonly (readonly [number, number])[] = [[0, 2], [0, 3], [1, 2], [1, 3]];
// The floor a point stands on is at most this far under it, or this far over it; and it is looked for this many cells around.
const BELOW = 1.5;
const ABOVE = 0.4;
const SNAP_CELLS = 3;

export interface NavStep {
  x: number;
  z: number;
  y: number;
  // m walked from here to the target.
  distance: number;
}

export interface NavField {
  // The target's node.
  source: number;
  // Per node: the walk to the source in tenths of a cell (-1 where not reached) and the next node towards it.
  dist: Int32Array;
  parent: Int32Array;
  reached: Int32Array;
  count: number;
}

export interface EnemyNav {
  nodes: number;
  // The open floor cell a feet position stands on, or the nearest one beside it; -1 where there is none.
  nodeAt(pos: Vec3): number;
  position(node: number): Vec3;
  // Whether one can walk the straight line from a to b: never through a wall, over a drop or to another floor.
  clearLine(a: Vec3, b: Vec3): boolean;
  // Walking distances to the target's node, out to maxDistance m; `into` is filled again instead of a new field.
  field(target: Vec3, maxDistance: number, into?: NavField): NavField | null;
  next(field: NavField, pos: Vec3): NavStep | null;
  // m walked from pos to the field's target, or null when the field does not reach it.
  distance(field: NavField, pos: Vec3): number | null;
}

interface Column {
  lo: number;
  hi: number;
}

// The part of the vertical line at (x, z) inside the box widened sideways by `widen`; half open sideways, so two walls 0.7 m apart leave no cell between.
function verticalSpan(box: Box, inverse: Quat | null, x: number, z: number, widen: number, out: Column): boolean {
  const { center, halfExtents: h } = box;
  const hx = h.x + widen;
  const hz = h.z + widen;
  if (inverse === null) {
    const dx = x - center.x;
    const dz = z - center.z;
    if (dx < -hx - EPS || dx >= hx - EPS || dz < -hz - EPS || dz >= hz - EPS) return false;
    out.lo = center.y - h.y;
    out.hi = center.y + h.y;
    return true;
  }
  const o = rotate(inverse, vec3(x - center.x, -center.y, z - center.z));
  const d = rotate(inverse, vec3(0, 1, 0));
  let tmin = -Infinity;
  let tmax = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const half = axis === 'x' ? hx : axis === 'z' ? hz : h.y;
    if (Math.abs(d[axis]) < 1e-9) {
      if (o[axis] < -half - EPS || o[axis] >= half - EPS) return false;
    } else {
      const t1 = (-half - o[axis]) / d[axis];
      const t2 = (half - o[axis]) / d[axis];
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    }
  }
  out.lo = tmin;
  out.hi = tmax;
  return tmax >= tmin;
}

export function buildEnemyNav(course: BuiltCourse): EnemyNav {
  const patches: readonly GroundPatch[] = course.terrain ?? [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const reachOf = (b: Box, widen: number): { x: number; z: number } => {
    const hx = b.halfExtents.x + widen;
    const hz = b.halfExtents.z + widen;
    const hy = b.halfExtents.y;
    const ax = rotate(b.rot, vec3(hx, 0, 0));
    const ay = rotate(b.rot, vec3(0, hy, 0));
    const az = rotate(b.rot, vec3(0, 0, hz));
    return { x: Math.abs(ax.x) + Math.abs(ay.x) + Math.abs(az.x), z: Math.abs(ax.z) + Math.abs(ay.z) + Math.abs(az.z) };
  };
  for (const box of course.ground) {
    const r = reachOf(box, 0);
    minX = Math.min(minX, box.center.x - r.x);
    maxX = Math.max(maxX, box.center.x + r.x);
    minZ = Math.min(minZ, box.center.z - r.z);
    maxZ = Math.max(maxZ, box.center.z + r.z);
  }
  for (const p of patches) {
    minX = Math.min(minX, p.x0);
    maxX = Math.max(maxX, p.x0 + p.cols * p.cell);
    minZ = Math.min(minZ, p.z0);
    maxZ = Math.max(maxZ, p.z0 + p.rows * p.cell);
  }
  // Column (i, j) has its centre at (x0 + i * CELL, z0 + j * CELL).
  const x0 = Math.floor(minX / CELL) * CELL;
  const z0 = Math.floor(minZ / CELL) * CELL;
  const cols = Math.max(0, Math.ceil((maxX - x0) / CELL) + 1);
  const rows = Math.max(0, Math.ceil((maxZ - z0) / CELL) + 1);
  const columns = cols * rows;

  // Candidate floors, as a linked list per column.
  const head = new Int32Array(columns).fill(-1);
  let capacity = columns * 2 + 16;
  let link = new Int32Array(capacity);
  let height = new Float64Array(capacity);
  let shut = new Uint8Array(capacity);
  let candidates = 0;
  const addFloor = (column: number, y: number) => {
    if (candidates === capacity) {
      capacity *= 2;
      const l = new Int32Array(capacity);
      l.set(link);
      link = l;
      const h = new Float64Array(capacity);
      h.set(height);
      height = h;
      const s = new Uint8Array(capacity);
      s.set(shut);
      shut = s;
    }
    height[candidates] = y;
    link[candidates] = head[column]!;
    head[column] = candidates++;
  };
  const span: Column = { lo: 0, hi: 0 };
  const eachColumn = (box: Box, widen: number, visit: (column: number) => void) => {
    const r = reachOf(box, widen);
    const q = box.rot;
    const inverse = Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.z) < 1e-12 ? null : { x: -q.x, y: -q.y, z: -q.z, w: q.w };
    const i0 = Math.max(0, Math.ceil((box.center.x - r.x - x0) / CELL - EPS));
    const i1 = Math.min(cols - 1, Math.floor((box.center.x + r.x - x0) / CELL + EPS));
    const j0 = Math.max(0, Math.ceil((box.center.z - r.z - z0) / CELL - EPS));
    const j1 = Math.min(rows - 1, Math.floor((box.center.z + r.z - z0) / CELL + EPS));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        if (verticalSpan(box, inverse, x0 + i * CELL, z0 + j * CELL, widen, span)) visit(j * cols + i);
      }
    }
  };

  // Floors: the tops of the ground boxes (a hair wider than the box, so seams and edges are floor) and the patches.
  for (const box of course.ground) eachColumn(box, 2 * EPS, (column) => addFloor(column, span.hi));
  for (const patch of patches) {
    const only = { terrain: [patch] } as unknown as BuiltCourse;
    const i1 = Math.floor((patch.x0 + patch.cols * patch.cell - x0) / CELL + EPS);
    const j1 = Math.floor((patch.z0 + patch.rows * patch.cell - z0) / CELL + EPS);
    for (let j = Math.ceil((patch.z0 - z0) / CELL - EPS); j <= j1; j++) {
      for (let i = Math.ceil((patch.x0 - x0) / CELL - EPS); i <= i1; i++) {
        const y = terrainHeightAt(only, x0 + i * CELL, z0 + j * CELL);
        if (y !== null) addFloor(j * cols + i, y);
      }
    }
  }
  // A floor is shut when something solid is in the way of an enemy standing on it.
  const block = (column: number) => {
    for (let c = head[column]!; c >= 0; c = link[c]!) {
      const y = height[c]!;
      if (span.lo < y + ENEMY_NAV_HEADROOM - EPS && span.hi > y + PLAYER_STEP_HEIGHT + EPS) shut[c] = 1;
    }
  };
  for (const box of course.ground) eachColumn(box, ENEMY_NAV_CLEARANCE, block);
  for (const box of course.walls) eachColumn(box, ENEMY_NAV_CLEARANCE, block);

  // Nodes: each column's open floors, lowest first; of floors within a step of each other only the top one.
  const start = new Int32Array(columns + 1);
  const nodeHeight = new Float32Array(candidates);
  const nodeColumn = new Int32Array(candidates);
  let nodes = 0;
  const open: number[] = [];
  for (let column = 0; column < columns; column++) {
    start[column] = nodes;
    open.length = 0;
    for (let c = head[column]!; c >= 0; c = link[c]!) if (shut[c] === 0) open.push(height[c]!);
    if (open.length > 1) open.sort((a, b) => a - b);
    for (let k = 0; k < open.length; k++) {
      if (k + 1 < open.length && open[k + 1]! - open[k]! <= PLAYER_STEP_HEIGHT + EPS) continue;
      nodeHeight[nodes] = open[k]!;
      nodeColumn[nodes] = column;
      nodes++;
    }
  }
  start[columns] = nodes;

  const links = new Int32Array(nodes * 8).fill(-1);
  for (let n = 0; n < nodes; n++) {
    const column = nodeColumn[n]!;
    const i = column % cols;
    const j = (column - i) / cols;
    const y = nodeHeight[n]!;
    for (let d = 0; d < 8; d++) {
      if (d >= 4 && (links[n * 8 + SIDES[d - 4]![0]]! < 0 || links[n * 8 + SIDES[d - 4]![1]]! < 0)) continue;
      const a = i + DX[d]!;
      const b = j + DZ[d]!;
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      const other = b * cols + a;
      let best = PLAYER_STEP_HEIGHT + 1e-4;
      for (let m = start[other]!; m < start[other + 1]!; m++) {
        const step = Math.abs(nodeHeight[m]! - y);
        if (step <= best) {
          best = step;
          links[n * 8 + d] = m;
        }
      }
    }
  }

  const columnOf = (x: number, z: number): number => {
    const i = Math.round((x - x0) / CELL);
    const j = Math.round((z - z0) / CELL);
    return i < 0 || j < 0 || i >= cols || j >= rows ? -1 : j * cols + i;
  };
  // The highest node of a column within the window round y, or -1.
  const floorIn = (column: number, y: number): number => {
    for (let n = start[column + 1]! - 1; n >= start[column]!; n--) {
      const dy = y - nodeHeight[n]!;
      if (dy >= -ABOVE && dy <= BELOW) return n;
    }
    return -1;
  };
  const nodeAt = (pos: Vec3): number => {
    const own = columnOf(pos.x, pos.z);
    if (own >= 0) {
      const n = floorIn(own, pos.y);
      if (n >= 0) return n;
    }
    const ci = Math.round((pos.x - x0) / CELL);
    const cj = Math.round((pos.z - z0) / CELL);
    let best = -1;
    let bestD = Infinity;
    for (let j = Math.max(0, cj - SNAP_CELLS); j <= Math.min(rows - 1, cj + SNAP_CELLS); j++) {
      for (let i = Math.max(0, ci - SNAP_CELLS); i <= Math.min(cols - 1, ci + SNAP_CELLS); i++) {
        const n = floorIn(j * cols + i, pos.y);
        if (n < 0) continue;
        const d = (x0 + i * CELL - pos.x) ** 2 + (z0 + j * CELL - pos.z) ** 2;
        if (d < bestD) {
          best = n;
          bestD = d;
        }
      }
    }
    return best;
  };
  const xOf = (n: number) => x0 + (nodeColumn[n]! % cols) * CELL;
  const zOf = (n: number) => z0 + Math.floor(nodeColumn[n]! / cols) * CELL;

  const clearLine = (a: Vec3, b: Vec3): boolean => {
    const from = nodeAt(a);
    const to = nodeAt(b);
    if (from < 0 || to < 0) return false;
    // An end beside its node (against a wall) is walked from the node.
    const aOn = columnOf(a.x, a.z) === nodeColumn[from];
    const bOn = columnOf(b.x, b.z) === nodeColumn[to];
    const ax = aOn ? a.x : xOf(from);
    const az = aOn ? a.z : zOf(from);
    const bx = bOn ? b.x : xOf(to);
    const bz = bOn ? b.z : zOf(to);
    const samples = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL / 2));
    let node = from;
    let i = nodeColumn[from]! % cols;
    let j = Math.floor(nodeColumn[from]! / cols);
    for (let k = 1; k <= samples; k++) {
      const ni = Math.round((ax + ((bx - ax) * k) / samples - x0) / CELL);
      const nj = Math.round((az + ((bz - az) * k) / samples - z0) / CELL);
      const dx = ni - i;
      const dz = nj - j;
      if (dx === 0 && dz === 0) continue;
      const d = dz === 0 ? (dx > 0 ? 0 : 1) : dx === 0 ? (dz > 0 ? 2 : 3) : dx > 0 ? (dz > 0 ? 4 : 5) : dz > 0 ? 6 : 7;
      node = links[node * 8 + d]!;
      if (node < 0) return false;
      i = ni;
      j = nj;
    }
    return node === to;
  };

  // The frontier, one stack per cost.
  const buckets: Int32Array[] = Array.from({ length: BUCKETS }, () => new Int32Array(1024));
  const sizes = new Int32Array(BUCKETS);
  const field = (target: Vec3, maxDistance: number, into?: NavField): NavField | null => {
    const source = nodeAt(target);
    if (source < 0) return null;
    const out: NavField = into ?? { source, dist: new Int32Array(nodes).fill(-1), parent: new Int32Array(nodes), reached: new Int32Array(nodes), count: 0 };
    const { dist, parent, reached } = out;
    for (let k = 0; k < out.count; k++) dist[reached[k]!] = -1;
    out.source = source;
    const limit = maxDistance / UNIT;
    dist[source] = 0;
    parent[source] = source;
    reached[0] = source;
    let count = 1;
    sizes.fill(0);
    buckets[0]![0] = source;
    sizes[0] = 1;
    let pending = 1;
    for (let cost = 0; pending > 0; cost++) {
      const at = cost % BUCKETS;
      const bucket = buckets[at]!;
      while (sizes[at]! > 0) {
        const n = bucket[--sizes[at]!]!;
        pending--;
        if (dist[n] !== cost) continue;
        for (let d = 0, edge = n * 8; d < 8; d++, edge++) {
          const m = links[edge]!;
          if (m < 0) continue;
          const through = cost + (d < 4 ? ORTH : DIAG);
          const known = dist[m]!;
          if (known >= 0 ? known <= through : through > limit) continue;
          if (known < 0) reached[count++] = m;
          dist[m] = through;
          parent[m] = n;
          const to = through % BUCKETS;
          let stack = buckets[to]!;
          if (sizes[to] === stack.length) {
            const wider = new Int32Array(stack.length * 2);
            wider.set(stack);
            stack = buckets[to] = wider;
          }
          stack[sizes[to]!++] = m;
          pending++;
        }
      }
    }
    out.count = count;
    return out;
  };

  return {
    nodes,
    nodeAt,
    position: (n) => vec3(xOf(n), nodeHeight[n]!, zOf(n)),
    clearLine,
    field,
    next(f, pos) {
      const n = nodeAt(pos);
      if (n < 0 || f.dist[n]! < 0) return null;
      const m = f.parent[n]!;
      return { x: xOf(m), z: zOf(m), y: nodeHeight[m]!, distance: f.dist[n]! * UNIT };
    },
    distance(f, pos) {
      const n = nodeAt(pos);
      return n < 0 || f.dist[n]! < 0 ? null : f.dist[n]! * UNIT;
    },
  };
}

const built = new WeakMap<BuiltCourse, EnemyNav>();
// One grid per course object, shared by its worlds.
export function enemyNavOf(course: BuiltCourse): EnemyNav {
  let nav = built.get(course);
  if (!nav) {
    nav = buildEnemyNav(course);
    built.set(course, nav);
  }
  return nav;
}
