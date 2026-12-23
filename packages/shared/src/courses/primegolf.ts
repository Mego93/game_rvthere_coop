import type { Surface } from '../constants';
import type { Box, BuiltCourse, GroundBox } from '../course';
import { AXIS_Y, IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import { makePatch } from '../terrain';
import { GOLF_BUILDING, GOLF_RAIL, GOLF_SOLIDS } from './primegolfSolids';

// The tee is the origin and the field runs toward -z (the field coordinates of GOLF_RINGS): 240 m long and 80 m wide, with the bay and the waiting area behind the tee at z > 0.
const FIELD_HALF_X = 40;
const FIELD_FAR = -240;
const BAY_BACK = 30;
const BAY_HALF_X = 20;
const MAT_FLOOR = 0.02;
const WALL_HEIGHT = 3;
const HALF_THICKNESS = 0.15;
// The bay's open front: players on foot stay behind it. The drawn rail is lower than a jump, so its box goes up to the roof.
const RAIL_Z = GOLF_RAIL.z;

const ground = (x0: number, x1: number, z0: number, z1: number, top: number, bottom: number, surface: Surface): GroundBox => ({
  center: vec3((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
  surface,
});

const wall = (along: 'x' | 'z', at: number, from: number, to: number, height = WALL_HEIGHT): Box => {
  const mid = (from + to) / 2;
  const half = (to - from) / 2;
  return {
    center: along === 'x' ? vec3(mid, height / 2, at) : vec3(at, height / 2, mid),
    halfExtents: along === 'x' ? vec3(half, height / 2, HALF_THICKNESS) : vec3(HALF_THICKNESS, height / 2, half),
    rot: IDENTITY,
  };
};

// Grass banks along the two sides of the field, outside every ring; the ground between them stays flat.
export const GOLF_MOUNDS = deepFreeze({ inset: 8, height: 1.6, from: -10, to: -238, cell: 2 });

const rise = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const mound = (side: -1 | 1) => {
  const { inset, height, from, to, cell } = GOLF_MOUNDS;
  return makePatch(
    side < 0 ? 'golf-bank-west' : 'golf-bank-east',
    side < 0 ? -FIELD_HALF_X : FIELD_HALF_X - inset,
    to,
    cell,
    inset / cell,
    (from - to) / cell,
    (x, z) => height * rise((Math.abs(x) - (FIELD_HALF_X - inset)) / inset) * rise((from - z) / 12) * rise((z - to) / 12) * (0.7 + 0.3 * Math.sin(z * 0.11 + side)),
    'dirt',
  );
};

// The raised concrete walkway along the front, with a step of half its height down to the gravel.
export const GOLF_WALKWAY = deepFreeze({ top: 0.16, z0: GOLF_BUILDING.back + 0.15, z1: 18.6, step: 0.35 });

const groundBoxes: GroundBox[] = [
  ground(-FIELD_HALF_X, FIELD_HALF_X, FIELD_FAR, RAIL_Z, 0, -1, 'dirt'),
  // The bay: the mat at the tee and the floor of the waiting area behind it.
  ground(-FIELD_HALF_X, FIELD_HALF_X, RAIL_Z, BAY_BACK, 0, -1, 'dirt'),
  ground(-BAY_HALF_X, BAY_HALF_X, RAIL_Z, BAY_BACK, MAT_FLOOR / 2, 0, 'road'),
  ground(-2, 2, -2, 2, MAT_FLOOR, MAT_FLOOR / 2, 'road'),
  ground(-BAY_HALF_X, BAY_HALF_X, GOLF_WALKWAY.z0, GOLF_WALKWAY.z1, GOLF_WALKWAY.top, MAT_FLOOR / 2, 'road'),
  ground(-BAY_HALF_X, BAY_HALF_X, GOLF_WALKWAY.z1, GOLF_WALKWAY.z1 + GOLF_WALKWAY.step, GOLF_WALKWAY.top / 2, MAT_FLOOR / 2, 'road'),
];

const walls: Box[] = [
  // The perimeter.
  wall('x', FIELD_FAR, -FIELD_HALF_X, FIELD_HALF_X),
  wall('x', BAY_BACK, -FIELD_HALF_X, FIELD_HALF_X),
  wall('z', -FIELD_HALF_X, FIELD_FAR, BAY_BACK),
  wall('z', FIELD_HALF_X, FIELD_FAR, BAY_BACK),
  // The bay: its open front rail, which the ball passes over (the ball touches only ground), and the sides of the waiting area.
  wall('x', RAIL_Z, -BAY_HALF_X, BAY_HALF_X, GOLF_BUILDING.roof),
  wall('z', -BAY_HALF_X, RAIL_Z, BAY_BACK),
  wall('z', BAY_HALF_X, RAIL_Z, BAY_BACK),
  // The gap between the dividers and the upper floor, so nobody jumps from a table into the next bays.
  ...GOLF_SOLIDS.filter((s) => s.kind === 'divider').map((s): Box => ({ center: vec3(s.x, (s.h + GOLF_BUILDING.deck + GOLF_BUILDING.slab) / 2, s.z), halfExtents: vec3(s.w / 2, (GOLF_BUILDING.deck + GOLF_BUILDING.slab - s.h) / 2, s.d / 2), rot: IDENTITY })),
  ...GOLF_SOLIDS.map((s): Box => ({ center: vec3(s.x, s.y + s.h / 2, s.z), halfExtents: vec3(s.w / 2, s.h / 2, s.d / 2), rot: IDENTITY })),
];

export const primegolf: BuiltCourse = deepFreeze({
  id: 'primegolf',
  label: 'PrimeGolf',
  ground: groundBoxes,
  walls,
  props: [],
  pickups: [],
  anchors: [],
  stops: [],
  coins: [],
  decor: [],
  ravines: [],
  terrain: [mound(-1), mound(1)],
  checkpoints: [
    {
      id: 'cp-0',
      trigger: { center: vec3(0, 2, 22), halfExtents: vec3(6, 2, 6), rot: IDENTITY },
      // The Lodgy stands parked at the back of the waiting area; nobody drives it here.
      spawn: { pos: vec3(0, 0, 24), rot: quatFromAxisAngle(AXIS_Y, Math.PI) },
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
  golf: { tee: vec3(0, MAT_FLOOR, 0) },
});
