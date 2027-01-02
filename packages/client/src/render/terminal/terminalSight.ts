import { ARRIVAL_OPENINGS, LOUNGE_FLOOR, ROOM_HEIGHT, ARRIVAL_STAIRS, TERMINAL, type ZoneName } from '@lodgy/shared';
import { zoneAt } from './terminalZones';

// Which parts of the arrival can be seen from a point, through the building's openings. The view's direction is not asked for.

type Point = { x: number; y: number; z: number };
export interface Bounds {
  min: Point;
  max: Point;
}

export interface Cone {
  // Four numbers a plane, nx ny nz d: seen is where n·p + d >= 0. None: all of the zone.
  planes: readonly number[];
  // The eye and then six numbers a solid: what lies wholly behind one of them is hidden.
  behind: readonly number[] | null;
}

export type Sight = ReadonlyMap<ZoneName, readonly Cone[]>;

export interface Portal {
  a: ZoneName;
  // `b` lies on the higher side of the portal's axis.
  b: ZoneName;
  corners: readonly Point[] | null;
}

// Added to every side of an opening for the walls' thickness.
const MARGIN = 0.35;
// A third-person camera sits this close to a doorway, or past it, while its zone still says the other side.
const NEAR = 0.7;
const DEPTH = 5;
const ABOVE = TERMINAL.height;

type Axis = 0 | 1 | 2;
interface Way {
  to: ZoneName;
  // +1 if `to` is on the higher side of the axis.
  side: 1 | -1;
  axis: Axis;
  at: number;
  lo: readonly [number, number, number];
  hi: readonly [number, number, number];
}

const PORTAL_LIST: Portal[] = [];
const WAYS = new Map<ZoneName, (Way | { to: ZoneName; side: 0 })[]>();
const waysOf = (zone: ZoneName) => WAYS.get(zone) ?? WAYS.set(zone, []).get(zone)!;

function open(a: ZoneName, b: ZoneName): void {
  PORTAL_LIST.push({ a, b, corners: null });
  waysOf(a).push({ to: b, side: 0 });
  waysOf(b).push({ to: a, side: 0 });
}

function portal(a: ZoneName, b: ZoneName, axis: Axis, at: number, lo: [number, number, number], hi: [number, number, number]): void {
  lo[axis] = hi[axis] = at;
  const [u, v] = ([0, 1, 2] as const).filter((k) => k !== axis) as [Axis, Axis];
  const corner = (pu: number, pv: number): Point => {
    const c = [at, at, at];
    c[u] = pu;
    c[v] = pv;
    return { x: c[0]!, y: c[1]!, z: c[2]! };
  };
  PORTAL_LIST.push({ a, b, corners: [corner(lo[u], lo[v]), corner(hi[u], lo[v]), corner(hi[u], hi[v]), corner(lo[u], hi[v])] });
  const wide = (from: readonly number[], by: number) => from.map((n, k) => (k === axis ? n : n + by)) as [number, number, number];
  const shape = { axis, at, lo: wide(lo, -MARGIN), hi: wide(hi, MARGIN) };
  waysOf(a).push({ to: b, side: 1, ...shape });
  waysOf(b).push({ to: a, side: -1, ...shape });
}

const { x0, x1, z0: BACK, z1: FRONT, height } = TERMINAL;
portal('outside', 'hall', 2, FRONT, [x0, 0, 0], [x1, 7.2, 0]);
for (const o of ARRIVAL_OPENINGS) {
  const [a, b] = o.between;
  // The exits are part of the glass front; the cabin's doors lead to what is always open.
  if (o.id.startsWith('exit-') || o.id === 'cabin-door' || o.id === 'stair-door') continue;
  if (o.axis === 'x') {
    // Every door across z names its lower side first.
    portal(a, b, 2, o.at, [o.from, o.y0, 0], [o.to, o.y1, 0]);
  } else {
    const [west, east] = o.id === 'passport-baggage' ? [b, a] : [a, b];
    portal(west, east, 0, o.at, [0, o.y0, o.from], [0, o.y1, o.to]);
  }
}
portal('hall', 'lounge', 2, 4, [x0, LOUNGE_FLOOR, 0], [x1, height, 0]);
const WELL = ARRIVAL_STAIRS[0]!;
portal('baggage', 'lounge', 1, (ROOM_HEIGHT + LOUNGE_FLOOR) / 2, [WELL.x0, 0, Math.min(WELL.zTop, WELL.zFoot)], [WELL.x1, 0, Math.max(WELL.zTop, WELL.zFoot)]);
portal('lounge', 'apron', 2, BACK, [x0, LOUNGE_FLOOR, 0], [x1, 7.1, 0]);
open('bridge+cabin', 'apron');
open('apron', 'outside');

export const PORTALS: readonly Portal[] = PORTAL_LIST;

// What nothing is seen through but by the openings above: the rooms under the lounge and the two end walls.
const SOLIDS: readonly (readonly [number, number, number, number, number, number])[] = [
  [x0, 0, 4, x1, ROOM_HEIGHT, BACK],
  [x0 - 0.15, 0, FRONT, x0 + 0.15, height, BACK],
  [x1 - 0.15, 0, FRONT, x1 + 0.15, height, BACK],
];

const outdoor = (zone: ZoneName) => zone === 'apron' || zone === 'outside';

const ALL: Cone = { planes: [], behind: null };
const EVERYTHING: Sight = new Map((['hall', 'passport', 'baggage', 'duty-free', 'lounge', 'bridge+cabin', 'apron', 'outside'] as const).map((z) => [z, [ALL]]));

// The planes through the eye and each edge of the opening, and the opening's own, which keeps what is beyond it.
function narrowed(eye: readonly number[], way: Way, planes: readonly number[]): number[] | null {
  const { axis, at, lo, hi, side } = way;
  const u = axis === 0 ? 1 : 0;
  const v = axis === 2 ? 1 : 2;
  const corners = [0, 1, 2, 3].map((i) => {
    const c = [at, at, at];
    c[u] = i === 1 || i === 2 ? hi[u] : lo[u];
    c[v] = i >= 2 ? hi[v] : lo[v];
    return c;
  });
  for (let i = 0; i < planes.length; i += 4) {
    if (corners.every((c) => planes[i]! * c[0]! + planes[i + 1]! * c[1]! + planes[i + 2]! * c[2]! + planes[i + 3]! < 0)) return null;
  }
  const out = planes.slice();
  const centre = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    const ax = a[0]! - eye[0]!;
    const ay = a[1]! - eye[1]!;
    const az = a[2]! - eye[2]!;
    const bx = b[0]! - eye[0]!;
    const by = b[1]! - eye[1]!;
    const bz = b[2]! - eye[2]!;
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    let d = -(nx * eye[0]! + ny * eye[1]! + nz * eye[2]!);
    if (nx * centre[0]! + ny * centre[1]! + nz * centre[2]! + d < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
      d = -d;
    }
    out.push(nx, ny, nz, d);
  }
  const own = [0, 0, 0];
  own[axis] = side;
  out.push(own[0]!, own[1]!, own[2]!, -side * (at - side * MARGIN));
  return out;
}

export function sightFrom(eye: Point): Sight {
  // Over the roof, which is taken away there; beside the building the walls hide as much from up high.
  if (eye.y > ABOVE && eye.x > x0 - 2 && eye.x < x1 + 2 && eye.z > FRONT - 2 && eye.z < BACK + 2) return EVERYTHING;
  const e = [eye.x, eye.y, eye.z];
  const sight = new Map<ZoneName, Cone[]>();
  // A solid the eye is in or against hides nothing.
  const behind = [eye.x, eye.y, eye.z];
  for (const s of SOLIDS) {
    if (e.some((n, k) => n < s[k]! - 0.6 || n > s[k + 3]! + 0.6)) behind.push(...s);
  }

  const add = (zone: ZoneName, cone: Cone) => {
    const list = sight.get(zone);
    if (!list) sight.set(zone, [cone]);
    else if (!list.some((c) => !c.behind && (c.planes.length === 0 || same(c.planes, cone.planes)))) list.push(cone);
  };

  const walk = (zone: ZoneName, planes: readonly number[], path: ZoneName[], direct: boolean) => {
    add(zone, { planes, behind: direct && outdoor(zone) ? behind : null });
    if (path.length >= DEPTH) return;
    for (const way of WAYS.get(zone)!) {
      if (path.includes(way.to) || way.to === zone) continue;
      let next: readonly number[] | null = planes;
      if (way.side !== 0) {
        const { axis, at, lo, hi, side } = way;
        const past = (e[axis]! - at) * side;
        const near = Math.abs(past) <= NEAR && e.every((n, k) => k === axis || (n >= lo[k]! - NEAR && n <= hi[k]! + NEAR));
        if (!near) {
          if (past > 0.05) continue;
          if (past < -0.05) next = narrowed(e, way, planes);
        }
      }
      if (!next) continue;
      path.push(zone);
      walk(way.to, next, path, direct && outdoor(way.to));
      path.pop();
    }
  };

  // Within a wall's thickness of another zone, the eye may really be in that one.
  const starts = new Set<ZoneName>();
  for (const [dx, dz] of [[0, 0], [-0.2, 0], [0.2, 0], [0, -0.2], [0, 0.2]] as const) starts.add(zoneAt(eye.x + dx, eye.y, eye.z + dz));
  for (const zone of starts) walk(zone, ALL.planes, [], outdoor(zone));
  return sight;
}

function same(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Whether the line from the eye to the point goes through the solid whose numbers begin at `i`.
function through(behind: readonly number[], i: number, x: number, y: number, z: number): boolean {
  const ex = behind[0]!;
  const ey = behind[1]!;
  const ez = behind[2]!;
  // A line along an axis divides by zero; the infinities still order rightly.
  const ix = 1 / (x - ex || 1e-9);
  const iy = 1 / (y - ey || 1e-9);
  const iz = 1 / (z - ez || 1e-9);
  const ax = (behind[i]! - ex) * ix;
  const bx = (behind[i + 3]! - ex) * ix;
  const ay = (behind[i + 1]! - ey) * iy;
  const by = (behind[i + 4]! - ey) * iy;
  const az = (behind[i + 2]! - ez) * iz;
  const bz = (behind[i + 5]! - ez) * iz;
  const near = Math.max(0, Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz));
  const far = Math.min(1, Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
  return near <= far;
}

// A solid is convex, so with all eight corners behind it the whole box is.
function covered(behind: readonly number[], { min, max }: Bounds): boolean {
  for (let i = 3; i < behind.length; i += 6) {
    if (
      through(behind, i, min.x, min.y, min.z) &&
      through(behind, i, max.x, max.y, max.z) &&
      through(behind, i, max.x, min.y, min.z) &&
      through(behind, i, min.x, max.y, max.z) &&
      through(behind, i, min.x, max.y, min.z) &&
      through(behind, i, max.x, min.y, max.z) &&
      through(behind, i, min.x, min.y, max.z) &&
      through(behind, i, max.x, max.y, min.z)
    ) return true;
  }
  return false;
}

export function inSight(sight: Sight, zone: ZoneName, bounds: Bounds): boolean {
  const cones = sight.get(zone);
  if (!cones) return false;
  const { min, max } = bounds;
  next: for (let c = 0; c < cones.length; c++) {
    const { planes, behind } = cones[c]!;
    for (let i = 0; i < planes.length; i += 4) {
      const nx = planes[i]!;
      const ny = planes[i + 1]!;
      const nz = planes[i + 2]!;
      // The corner furthest along the normal.
      if (nx * (nx > 0 ? max.x : min.x) + ny * (ny > 0 ? max.y : min.y) + nz * (nz > 0 ? max.z : min.z) + planes[i + 3]! < 0) continue next;
    }
    if (!behind || !covered(behind, bounds)) return true;
  }
  return false;
}
