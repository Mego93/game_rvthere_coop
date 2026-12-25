import type { Surface } from '../constants';
import type { BuiltCourse, GroundBox, GroundPatch, Spot } from '../course';
import { AXIS_Y, IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import type { SpotKind } from '../story/days';
import { makePatch, withTerrain } from '../terrain';
import {
  VILLA_COURT_RECT, VILLA_FLOOR, VILLA_GYM_RECT, VILLA_HALF_X, VILLA_HOUSE_RECT, VILLA_NORTH, VILLA_POOL_RECT, VILLA_SOLIDS, VILLA_SOUTH,
  VILLA_WALL_HALF, VILLA_WALLS, VILLA_CAPS, solidBox,
} from './villaSolids';

// x east, z south: the grounds run x -40 to 40 and z -30 to 30, the gate is in the south fence at z = 30, and a verge with the ATM and the shop lies outside it to z = 40.
const HOUSE_FLOOR = VILLA_FLOOR.house;
const TERRACE_FLOOR = VILLA_FLOOR.terrace;

// The pool is a hole in the lawn 1 m deep; three steps of 0.25 m, each under PLAYER_STEP_HEIGHT, lead out of it on its west side.
const POOL = VILLA_POOL_RECT;
const POOL_STEPS = [
  { top: -0.75, width: 2 },
  { top: -0.5, width: 1.5 },
  { top: -0.25, width: 1 },
];

const ground = (x0: number, x1: number, z0: number, z1: number, top: number, bottom: number, surface: Surface): GroundBox => ({
  center: vec3((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
  surface,
});

// The garden's gentle mounds: cosine bumps (x, z, height, radius) that are zero at their patch's edges.
const mounds = (list: readonly (readonly [number, number, number, number])[]) => (x: number, z: number): number =>
  list.reduce((sum, [mx, mz, h, r]) => {
    const d = Math.hypot(x - mx, z - mz);
    return d >= r ? sum : sum + (h * (1 + Math.cos((Math.PI * d) / r))) / 2;
  }, 0);

export const VILLA_PATCHES: readonly GroundPatch[] = [
  makePatch('garden-west', -36, 10, 1, 28, 18, mounds([[-27, 19, 1.2, 8], [-16, 21, 0.8, 5], [-31, 15, 0.5, 4]]), 'dirt'),
  makePatch('garden-south', 8, 17, 1, 10, 12, mounds([[13, 23, 1, 4.8]]), 'dirt'),
  makePatch('garden-east', 33, -19, 1, 6, 22, mounds([[36, -14, 0.7, 3], [36, -2, 0.7, 3]]), 'dirt'),
];
const holes = [POOL, ...VILLA_PATCHES.map((p) => ({ x0: p.x0, x1: p.x0 + p.cols * p.cell, z0: p.z0, z1: p.z0 + p.rows * p.cell }))];

// The lawn: the grounds less the pool and the patches, as slabs with their top at y 0.
function lawn(): GroundBox[] {
  const xs = [...new Set([-VILLA_HALF_X, VILLA_HALF_X, ...holes.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b);
  const zs = [...new Set([VILLA_NORTH, VILLA_SOUTH, ...holes.flatMap((h) => [h.z0, h.z1])])].sort((a, b) => a - b);
  const boxes: GroundBox[] = [];
  for (let j = 0; j + 1 < zs.length; j++) {
    let from: number | null = null;
    for (let i = 0; i < xs.length; i++) {
      const open = i + 1 < xs.length && !holes.some((h) => (xs[i]! + xs[i + 1]!) / 2 > h.x0 && (xs[i]! + xs[i + 1]!) / 2 < h.x1 && (zs[j]! + zs[j + 1]!) / 2 > h.z0 && (zs[j]! + zs[j + 1]!) / 2 < h.z1);
      if (open && from === null) from = xs[i]!;
      if (!open && from !== null) {
        boxes.push(ground(from, xs[i]!, zs[j]!, zs[j + 1]!, 0, -1, 'dirt'));
        from = null;
      }
    }
  }
  return boxes;
}

const HOUSE = VILLA_HOUSE_RECT;
const groundBoxes: GroundBox[] = [
  ...lawn(),
  ground(POOL.x0, POOL.x1, POOL.z0, POOL.z1, -POOL.depth, -POOL.depth - 1, 'road'),
  ...POOL_STEPS.map((step) => ground(POOL.x0, POOL.x0 + step.width, POOL.z0, POOL.z1, step.top, -POOL.depth, 'road')),
  // The house floor and the terrace south of it.
  ground(HOUSE.x0, HOUSE.x1, HOUSE.z0, HOUSE.z1 + VILLA_WALL_HALF, HOUSE_FLOOR, 0, 'road'),
  ground(HOUSE.x0, HOUSE.x1, HOUSE.z1 + VILLA_WALL_HALF, 8, TERRACE_FLOOR, 0, 'road'),
  // The pickleball court and the gym pavilion floor.
  ground(VILLA_COURT_RECT.x0, VILLA_COURT_RECT.x1, VILLA_COURT_RECT.z0, VILLA_COURT_RECT.z1, VILLA_FLOOR.court, 0, 'road'),
  ground(VILLA_GYM_RECT.x0, VILLA_GYM_RECT.x1, VILLA_GYM_RECT.z0, VILLA_GYM_RECT.z1, VILLA_FLOOR.gym, 0, 'road'),
];

const spot = (id: string, kind: SpotKind, x: number, y: number, z: number, radius: number): Spot => ({ id, kind, pos: vec3(x, y, z), radius });
const row = (kind: SpotKind, count: number, x0: number, dx: number, y: number, z: number, radius: number): Spot[] =>
  Array.from({ length: count }, (_, i) => spot(`${kind}-${i}`, kind, x0 + dx * i, y, z, radius));

const spots: Spot[] = [
  spot('kitchen', 'kitchen', -7, HOUSE_FLOOR, -16, 2.2),
  spot('chef', 'chef', -11, HOUSE_FLOOR, -16, 2.2),
  // Inside the U of the sofa: the west arm, the back, the east arm.
  ...([[-9.5, -6.2], [-9.5, -7.3], [-9.1, -8.2], [-7.9, -8.2], [-7.5, -7.3], [-7.5, -6.4]] as const).map(([x, z], i) => spot(`couch-${i}`, 'couch', x, HOUSE_FLOOR, z, 0.4)),
  spot('board', 'board', -12, HOUSE_FLOOR, -4, 2),
  ...row('laptop', 6, -2.5, 1.8, HOUSE_FLOOR, -21.5, 0.8),
  ...row('bed', 6, -2.5, 1.8, HOUSE_FLOOR, -12, 0.8),
  // The Lodgy is parked just inside the gate; the outing starts when it stands here.
  spot('gate', 'gate', 0, 0, 27, 7),
  spot('atm', 'atm', -8, 0, 34, 2),
  spot('shop', 'shop', 8, 0, 34, 2.5),
  // Tuesday's exercise places: two treadmills, the bench, the rack and two mats.
  ...([[22.5, 13.35], [25.1, 13.35], [25.9, 15.4], [31.6, 17.05], [20.5, 18.2], [30.2, 14]] as const).map(([x, z], i) => spot(`gym-${i}`, 'gym', x, VILLA_FLOOR.gym, z, 0.8)),
  // Friday's nap: the four loungers along the pool, used from their pool end.
  ...row('lounger', 4, 12.4, 2.2, 0, -0.1, 0.8),
  spot('pool', 'pool', (POOL.x0 + POOL.x1) / 2, -POOL.depth, (POOL.z0 + POOL.z1) / 2, 3),
];

const draft: BuiltCourse = {
  id: 'villa',
  label: 'Villa',
  ground: groundBoxes,
  walls: [...VILLA_WALLS, ...VILLA_SOLIDS.map(solidBox), ...VILLA_CAPS],
  props: [],
  pickups: [],
  anchors: [],
  stops: [],
  coins: [],
  decor: [],
  ravines: [],
  checkpoints: [
    {
      id: 'cp-0',
      trigger: { center: vec3(0, 2, 22), halfExtents: vec3(6, 2, 6), rot: IDENTITY },
      spawn: { pos: vec3(0, 0, 22), rot: quatFromAxisAngle(AXIS_Y, Math.PI) },
    },
  ],
  route: [
    [0, 22],
    [0, -22],
  ],
  // Out of reach, under the kill plane: a story world is never won.
  finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
  killPlaneY: -20,
  targetTime: 1,
  spots,
};

export const villa: BuiltCourse = withTerrain(draft, VILLA_PATCHES);
