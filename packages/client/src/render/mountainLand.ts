import { routeFrame, type BuiltCourse, type RouteHit } from '@lodgy/shared';
import { mountainRelief, type Relief } from './mountainRelief';

// The mountain road looks out over a valley: on that side the ridge that pens the car in is not drawn, and the land falls away. Drawing only, the physics is unchanged.

// m from the road, within which the drawn land is the physics land.
export const VALLEY_FROM = 80;
// m over which it falls from there.
const FALL = 30;
const NEAR_CELL = 8;
// m from the middle of such a square to its corners.
const NEAR_REACH = NEAR_CELL * Math.SQRT1_2;
const NONE = [0, 0] as const;
// m below the road, the drawn land of the valley side.
export const VALLEY_DROP = 26;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export interface MountainLand {
  // How much (x, z) lies on the valley side of the road nearest to it, 0 to 1; `along` is that nearest place on the road, where the caller knows it.
  side(x: number, z: number, along?: number): number;
  // The height to draw the corridor's land at, `y` being its physics height and `hit` the nearest place on the road, where the caller knows it.
  drawn(x: number, z: number, y: number, hit?: RouteHit): number;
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
  const side = (x: number, z: number, along = frame.nearest(x, z).along): number => {
    const [px, pz] = pointAt(along);
    const a = Math.hypot(sx - px, sz - pz);
    const b = Math.hypot(x - px, z - pz);
    if (a < 1 || b < 1) return 0;
    const cos = ((sx - px) * (x - px) + (sz - pz) * (z - pz)) / (a * b);
    // Near the foot itself there is no direction yet.
    return smooth((cos + 0.2) / 0.6) * smooth(a / 200);
  };
  // How far the valley side pulls the land down at a point, and to what height: asked many times over for the same points as a stage is built.
  const pulls = new Map<number, Map<number, readonly [pull: number, floor: number]>>();
  // Whether each NEAR_CELL m square round the route surely lies within VALLEY_FROM of the road (1) or not (2), by its middle: most points are settled by it, without a search of their own. 0 is not yet asked.
  const left = Math.floor((Math.min(...route.map((p) => p[0])) - VALLEY_FROM) / NEAR_CELL);
  const top = Math.floor((Math.min(...route.map((p) => p[1])) - VALLEY_FROM) / NEAR_CELL);
  const across = Math.ceil((Math.max(...route.map((p) => p[0])) + VALLEY_FROM) / NEAR_CELL) - left;
  const down = Math.ceil((Math.max(...route.map((p) => p[1])) + VALLEY_FROM) / NEAR_CELL) - top;
  const squares = new Uint8Array(across * down);
  const surelyNear = (x: number, z: number): boolean => {
    const i = Math.floor(x / NEAR_CELL) - left;
    const j = Math.floor(z / NEAR_CELL) - top;
    if (i < 0 || j < 0 || i >= across || j >= down) return false;
    let found = squares[i + j * across]!;
    if (found === 0) squares[i + j * across] = found = frame.nearest((i + left + 0.5) * NEAR_CELL, (j + top + 0.5) * NEAR_CELL).d + NEAR_REACH <= VALLEY_FROM ? 1 : 2;
    return found === 1;
  };
  const pullAt = (x: number, z: number, known?: RouteHit): readonly [number, number] => {
    if (surelyNear(x, z)) return NONE;
    let row = pulls.get(x);
    if (!row) pulls.set(x, (row = new Map()));
    let found = row.get(z);
    if (!found) {
      const hit = known ?? frame.nearest(x, z);
      found = hit.d <= VALLEY_FROM ? NONE : [smooth((hit.d - VALLEY_FROM) / FALL) * side(x, z, hit.along), frame.heightAt(hit) - VALLEY_DROP];
      row.set(z, found);
    }
    return found;
  };
  let relief: Relief | null = null;
  return {
    side,
    drawn(x, z, physics, hit) {
      relief ??= mountainRelief(course);
      const y = physics + relief.delta(x, z);
      const [pull, floor] = pullAt(x, z, hit);
      return pull === 0 ? y : y + (Math.min(y, floor) - y) * pull;
    },
  };
}
