import { GRAVITY, TICK_DT } from '../constants';
import { deepFreeze, vec3, type Vec3 } from '../math';
import { BASKET, DECK_HALF, LEVEL_HEIGHT, TOP_RADIUS } from '../story/flightConstants';

export interface FlightPlace {
  id: string;
  // Stood on: the top of a low balloon, or the deck under a high one.
  kind: 'low' | 'high';
  level: number;
  x: number;
  z: number;
  yaw: number;
  tourists: 0 | 1 | 2;
}

export interface FlightStop {
  levels: number;
  // The basket's level on arriving.
  start: number;
  arrival: string;
  gas: string;
  places: FlightPlace[];
  // '@' is the basket; each is listed in the way out.
  jumps: [string, string][];
}

type Row = [id: string, kind: 'low' | 'high', level: number, x: number, z: number];

function flightStop(levels: number, start: number, rows: Row[], jumps: string): FlightStop {
  const pairs = jumps.split(' ').map((pair): [string, string] => [pair[0]!, pair[1]!]);
  const places = rows.map(([id, kind, level, x, z]): FlightPlace => {
    if (kind === 'low') return { id, kind, level, x, z, yaw: 0, tourists: 0 };
    const from = rows.find((row) => row[0] === pairs.find(([, to]) => to === id)![0]);
    return { id, kind, level, x, z, yaw: Math.atan2(x - (from?.[3] ?? 0), z - (from?.[4] ?? 0)), tourists: id === 'b' ? 2 : 1 };
  });
  return { levels, start, arrival: 'a', gas: 'g', places, jumps: pairs };
}

export const FLIGHT_STOPS: readonly FlightStop[] = deepFreeze([
  flightStop(1, 0, [['a', 'low', 0, 6.5, 0], ['b', 'high', 0, 12.75, 0], ['c', 'low', 0, -6.5, 0], ['d', 'high', 0, -12.75, 0], ['g', 'low', 0, 19, 0]], '@a ab bg @c cd'),
  flightStop(
    2,
    1,
    [['a', 'low', 1, 6.8, 0], ['b', 'high', 1, 13.35, 0], ['j', 'low', 1, 17.56, -5.02], ['k', 'high', 1, 21.77, -10.04], ['c', 'low', 0, -6.8, 0], ['d', 'high', 0, -13.35, 0], ['g', 'low', 0, -17.56, 5.02]],
    '@a ab bj jk @c cd dg',
  ),
  flightStop(
    3,
    2,
    [
      ['a', 'low', 2, 7.6, 0], ['b', 'high', 2, 14.75, 0], ['n', 'low', 2, 19.35, -5.48], ['m', 'high', 2, 23.94, -10.95],
      ['c', 'low', 1, -7.4, 0], ['d', 'high', 1, -14.55, 0], ['e', 'low', 0, 0, 7.6], ['f', 'high', 0, 0, 14.75], ['g', 'low', 0, -4.6, 20.23],
    ],
    '@a ab bn nm @c cd @e ef fg',
  ),
  flightStop(
    3,
    2,
    [
      ['a', 'low', 2, 7.6, 0], ['b', 'high', 2, 14.03, -3.76], ['h', 'low', 1, 17.57, 2.98], ['i', 'high', 1, 17.67, 10.35], ['j', 'low', 0, 11.46, 13.24],
      ['f', 'high', 0, 3.93, 12.8], ['e', 'low', 0, -0.16, 7.9], ['c', 'low', 1, -7.4, 0], ['d', 'high', 1, -14.75, 0], ['g', 'low', 1, -19.47, 5.63],
    ],
    '@a ab bh hi ij jf fe e@ @c cd dg',
  ),
]);

// [radius, y] from the bottom up, y 0 where feet stand.
export type Profile = readonly (readonly [number, number])[];
export const LOW_PROFILE: Profile = deepFreeze([[1, -15], [1, -13.9], [0.7, -13.8], [0.8, -11.8], [2.2, -10.4], [3.6, -8.9], [4.6, -7.2], [5, -5.6], [4.85, -4.4], [4.2, -3], [3.2, -1.55], [2, 0]]);
export const HIGH_PROFILE: Profile = deepFreeze([[1.25, -0.25], [1.25, 0], [1.1, 3.3], [1.9, 4.6], [3.3, 6.2], [4.4, 7.9], [5, 9.9], [4.8, 11.4], [4, 13], [2.5, 14.3], [0, 15]]);
export const GROUP_PROFILE: Profile = deepFreeze([[2.5, -0.3], [2.5, 1], [1.3, 5], [2.6, 6.6], [4.4, 8.7], [6.1, 10.9], [7.2, 13.1], [7.6, 15.2], [7.3, 17.3], [6.3, 19.2], [4.7, 20.8], [2.6, 21.7], [0, 22]]);

export function radiusAt(profile: Profile, y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!;
    const [r1, y1] = profile[i]!;
    if (y >= y0 && y <= y1) return y1 === y0 ? Math.max(r0, r1) : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}

export const levelY = (level: number): number => level * LEVEL_HEIGHT;

export function placeOf(stop: FlightStop, id: string): FlightPlace {
  const place = stop.places.find((p) => p.id === id);
  if (!place) throw new Error(`No place ${id}`);
  return place;
}

export const placePos = (place: FlightPlace): Vec3 => vec3(place.x, levelY(place.level), place.z);

// A point in a deck's own axes.
const local = (place: FlightPlace, x: number, z: number): { x: number; z: number } => {
  const sin = Math.sin(place.yaw);
  const cos = Math.cos(place.yaw);
  return { x: (x - place.x) * cos - (z - place.z) * sin, z: (x - place.x) * sin + (z - place.z) * cos };
};

// Whether a point is over the standing place, `margin` m beyond its edge included.
function over(place: FlightPlace | '@', x: number, z: number, margin: number): boolean {
  if (place === '@') return Math.abs(x) <= BASKET.halfX + margin && Math.abs(z) <= BASKET.halfZ + margin;
  if (place.kind === 'low') return Math.hypot(x - place.x, z - place.z) <= TOP_RADIUS + margin;
  const at = local(place, x, z);
  return Math.abs(at.x) <= DECK_HALF + margin && Math.abs(at.z) <= DECK_HALF + margin;
}

type Point = [number, number];
type Shape = { points: Point[]; radius: number };

function shapeOf(place: FlightPlace | '@'): Shape {
  if (place !== '@' && place.kind === 'low') return { points: [[place.x, place.z]], radius: TOP_RADIUS };
  const [cx, cz, hx, hz, yaw] = place === '@' ? [0, 0, BASKET.halfX, BASKET.halfZ, 0] : [place.x, place.z, DECK_HALF, DECK_HALF, place.yaw];
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { points: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [cx + i! * hx * cos + k! * hz * sin, cz - i! * hx * sin + k! * hz * cos]), radius: 0 };
}

function toSegment([px, pz]: Point, [ax, az]: Point, [bx, bz]: Point): number {
  const dx = bx - ax;
  const dz = bz - az;
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / length));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

// Edge to edge over the ground, for places that do not overlap.
export function gapBetween(a: FlightPlace | '@', b: FlightPlace | '@'): number {
  const one = shapeOf(a);
  const two = shapeOf(b);
  const near = (from: Shape, to: Shape) => Math.min(...from.points.flatMap((p) => to.points.map((q, i) => toSegment(p, q, to.points[(i + 1) % to.points.length]!))));
  return Math.min(near(one, two), near(two, one)) - one.radius - two.radius;
}

export function placeAt(stop: FlightStop | null, basketY: number, pos: Vec3): string | null {
  if (Math.abs(pos.y - basketY) <= 0.6 && over('@', pos.x, pos.z, 0.3)) return '@';
  const found = stop?.places.find((p) => Math.abs(pos.y - levelY(p.level)) <= 0.6 && over(p, pos.x, pos.z, p.kind === 'low' ? 0.6 : 0.35));
  return found?.id ?? null;
}

const facingIn = (x: number, z: number) => Math.atan2(x, z);
export const PILOT = deepFreeze({ x: 1.1, z: 1.55, yaw: facingIn(1.1, 1.55) });

export const BASKET_SPOTS = deepFreeze([
  { x: -0.85, z: -1.35 },
  { x: 0, z: -1.35 },
  { x: 0.85, z: -1.35 },
  { x: -0.85, z: -0.3 },
  { x: 0.85, z: -0.3 },
  { x: -0.85, z: 0.85 },
]);

export const liftSpots = (place: FlightPlace): Vec3[] =>
  Array.from({ length: 6 }, (_, i) => vec3(place.x + 0.8 * Math.cos((i * Math.PI) / 3), levelY(place.level), place.z + 0.8 * Math.sin((i * Math.PI) / 3)));

export function touristSpots(place: FlightPlace): { x: number; z: number; yaw: number }[] {
  const asides = place.tourists === 2 ? [-0.35, 0.35] : place.tourists === 1 ? [0] : [];
  return asides.map((aside) => ({ x: place.x + aside * Math.cos(place.yaw), z: place.z - aside * Math.sin(place.yaw), yaw: place.yaw }));
}

// Where the feet of a jumper, falling from here with the stick as it is, first meet a standing place.
export function landingSpot(stop: FlightStop | null, basketY: number, pos: Vec3, velocity: Vec3): { pos: Vec3; place: string } | null {
  const surfaces: { place: string; shape: FlightPlace | '@'; y: number }[] = [{ place: '@', shape: '@', y: basketY }, ...(stop?.places ?? []).map((p) => ({ place: p.id, shape: p, y: levelY(p.level) }))];
  const lowest = Math.min(...surfaces.map((s) => s.y));
  let { x, y, z } = pos;
  let vy = velocity.y;
  while (y >= lowest) {
    vy -= GRAVITY * TICK_DT;
    const nextY = y + vy * TICK_DT;
    let best: { pos: Vec3; place: string } | null = null;
    for (const s of surfaces) {
      if (vy > 0 || y < s.y - 0.05 || nextY >= s.y || (best && best.pos.y >= s.y)) continue;
      const fraction = Math.max(0, (y - s.y) / (y - nextY));
      const at = vec3(x + velocity.x * TICK_DT * fraction, s.y, z + velocity.z * TICK_DT * fraction);
      if (over(s.shape, at.x, at.z, 0.15)) best = { pos: at, place: s.place };
    }
    if (best) return best;
    x += velocity.x * TICK_DT;
    y = nextY;
    z += velocity.z * TICK_DT;
  }
  return null;
}
