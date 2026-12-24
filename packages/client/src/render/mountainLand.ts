import { routeFrame, type BuiltCourse } from '@lodgy/shared';
import { mountainRelief } from './mountainRelief';
import { routeDistance } from './terrain';

// The mountain road looks out over a valley: on that side the ridge that pens the car in is not drawn, and the land falls away. Drawing only, the physics is unchanged.

// m from the road, within which the drawn land is the physics land.
export const VALLEY_FROM = 80;
// m over which it falls from there.
const FALL = 30;
const NEAR_CELL = 8;
const NONE = [0, 0] as const;
// m below the road, the drawn land of the valley side.
export const VALLEY_DROP = 26;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export interface MountainLand {
  // How much (x, z) lies on the valley side of the road nearest to it, 0 to 1.
  side(x: number, z: number): number;
  // The height to draw the corridor's land at, `y` being its physics height.
  drawn(x: number, z: number, y: number): number;
}

// Kept per course, so that what one drawer has asked, the next need not work out again.
const lands = new WeakMap<BuiltCourse, MountainLand>();

export function mountainLand(course: BuiltCourse): MountainLand {
  let land = lands.get(course);
  if (!land) lands.set(course, (land = buildLand(course)));
  return land;
}

function buildLand(course: BuiltCourse): MountainLand {
  const frame = routeFrame(course);
  const route = course.route;
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1]! + Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]));
  const pointAt = (along: number): [number, number] => {
    let lo = 1;
    let hi = route.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cum[m]! < along) lo = m + 1;
      else hi = m;
    }
    const t = Math.min(1, Math.max(0, (along - cum[lo - 1]!) / (cum[lo]! - cum[lo - 1]! || 1)));
    return [route[lo - 1]![0] + (route[lo]![0] - route[lo - 1]![0]) * t, route[lo - 1]![1] + (route[lo]![1] - route[lo - 1]![1]) * t];
  };
  // The valley is where the road came from: the foot of the climb.
  const [sx, sz] = route[0]!;
  const side = (x: number, z: number): number => {
    const [px, pz] = pointAt(frame.nearest(x, z).along);
    const a = Math.hypot(sx - px, sz - pz);
    const b = Math.hypot(x - px, z - pz);
    if (a < 1 || b < 1) return 0;
    const cos = ((sx - px) * (x - px) + (sz - pz) * (z - pz)) / (a * b);
    // Near the foot itself there is no direction yet.
    return smooth((cos + 0.2) / 0.6) * smooth(a / 200);
  };
  // How far the valley side pulls the land down at a point, and to what height: asked many times over for the same points as a stage is built.
  const pulls = new Map<number, Map<number, readonly [pull: number, floor: number]>>();
  // The distance from the road at the middle of each NEAR_CELL m square: most points are settled by it, without a search of their own.
  const middles = new Map<number, number>();
  const surelyNear = (x: number, z: number): boolean => {
    const i = Math.floor(x / NEAR_CELL);
    const j = Math.floor(z / NEAR_CELL);
    const key = (i + 32768) * 65536 + (j + 32768);
    let middle = middles.get(key);
    if (middle === undefined) middles.set(key, (middle = routeDistance(course, (i + 0.5) * NEAR_CELL, (j + 0.5) * NEAR_CELL).distance));
    return middle + NEAR_CELL * Math.SQRT1_2 <= VALLEY_FROM;
  };
  const pullAt = (x: number, z: number): readonly [number, number] => {
    if (surelyNear(x, z)) return NONE;
    let row = pulls.get(x);
    if (!row) pulls.set(x, (row = new Map()));
    let found = row.get(z);
    if (!found) {
      const { distance, y: road } = routeDistance(course, x, z);
      found = distance <= VALLEY_FROM ? [0, 0] : [smooth((distance - VALLEY_FROM) / FALL) * side(x, z), road - VALLEY_DROP];
      row.set(z, found);
    }
    return found;
  };
  return {
    side,
    drawn(x, z, physics) {
      const y = physics + mountainRelief(course).delta(x, z);
      const [pull, floor] = pullAt(x, z);
      return pull === 0 ? y : y + (Math.min(y, floor) - y) * pull;
    },
  };
}
