import type { Box, BuiltCourse } from '../course';
import { AXIS_Y, IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import { makePatch, terrainHeightAt, withTerrain } from '../terrain';
import {
  LANES_BOUNDS, LANES_START, LANES_TREES, LANES_TRUNK, LANES_VEHICLE, LANES_VEHICLES, LANES_VILLA_GATE, LANES_WALLS, LANES_WALL_HEIGHT, LANES_WALL_THICK,
} from './lanesLayout';

// The lumpy ground of the lanes, before it is levelled where things stand.
const lumps = (x: number, z: number): number =>
  0.85 * Math.sin(x / 13) * Math.cos(z / 17) + 0.45 * Math.sin((x + z) / 7.3) + 0.14 * Math.sin(x / 2.7) * Math.sin(z / 3.1);

const FLATS = [
  { x: LANES_START.x - 4, z: LANES_START.z, inner: 9, y: 0 },
  ...LANES_VEHICLES.map((v) => ({ x: v.x, z: v.z, inner: 3.5, y: lumps(v.x, v.z) })),
];
const BLEND = 6;

function height(x: number, z: number): number {
  let y = lumps(x, z);
  for (const flat of FLATS) {
    const t = Math.max(0, Math.min(1, (Math.hypot(x - flat.x, z - flat.z) - flat.inner) / BLEND));
    y = flat.y + (y - flat.y) * t * t * (3 - 2 * t);
  }
  return y;
}

const CELL = 2;
// Off the whole metres: a walker standing exactly on an edge of the heightfield is not found on the ground.
const [GX, GZ] = [LANES_BOUNDS.x0 - 0.13, LANES_BOUNDS.z0 - 0.29];
const patch = makePatch('lanes-ground', GX, GZ, CELL, Math.ceil((LANES_BOUNDS.x1 - GX) / CELL), Math.ceil((LANES_BOUNDS.z1 - GZ) / CELL), height, 'dirt');

const draft: BuiltCourse = {
  id: 'lanes',
  label: 'The lanes',
  ground: [],
  walls: [],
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
      trigger: { center: vec3(LANES_START.x, 2, LANES_START.z), halfExtents: vec3(6, 3, 6), rot: IDENTITY },
      // The car stays behind in the villa's forecourt.
      spawn: { pos: vec3(-90, 0, 0), rot: quatFromAxisAngle(AXIS_Y, LANES_START.yaw) },
    },
  ],
  route: [
    [LANES_START.x, LANES_START.z],
    [LANES_START.x + 10, LANES_START.z],
  ],
  // Out of reach, under the kill plane: a story world is never won.
  finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
  playerStart: { pos: vec3(LANES_START.x, 0, LANES_START.z), yaw: LANES_START.yaw },
  killPlaneY: -20,
  targetTime: 1,
  parked: true,
};

const terrained = withTerrain(draft, [patch]);
const ground = (x: number, z: number): number => terrainHeightAt(terrained, x, z) ?? 0;

// A box from under the lowest ground it covers to `top` above the highest.
function standing(x: number, z: number, yaw: number, width: number, length: number, top: number): Box {
  const [dx, dz] = [Math.sin(yaw) * (length / 2), Math.cos(yaw) * (length / 2)];
  const heights = [ground(x, z), ground(x + dx, z + dz), ground(x - dx, z - dz)];
  const [low, high] = [Math.min(...heights) - 0.6, Math.max(...heights) + top];
  return { center: vec3(x, (low + high) / 2, z), halfExtents: vec3(width / 2, (high - low) / 2, length / 2), rot: quatFromAxisAngle(AXIS_Y, yaw) };
}

// The two pillars of the villa's gate.
const gatePillars = [-1, 1].map((side) => standing(LANES_VILLA_GATE.x, LANES_VILLA_GATE.z + side * (LANES_VILLA_GATE.width / 2 + 0.3), 0, 0.6, 0.6, 3.2));

export const lanes: BuiltCourse = deepFreeze({
  ...terrained,
  walls: [
    ...LANES_WALLS.map((w) => standing(w.x, w.z, w.yaw, LANES_WALL_THICK, w.length, LANES_WALL_HEIGHT)),
    ...gatePillars,
    ...LANES_VEHICLES.map((v) => standing(v.x, v.z, v.yaw, LANES_VEHICLE.width, LANES_VEHICLE.length, LANES_VEHICLE.height)),
    ...LANES_TREES.map((t) => standing(t.x, t.z, t.yaw, LANES_TRUNK, LANES_TRUNK, 2.2)),
  ],
});
