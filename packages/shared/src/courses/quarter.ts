import type { Box, BuiltCourse, GroundBox } from '../course';
import { IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import { makePatch, withTerrain } from '../terrain';
import { QUARTER_LANES } from './quarterLanes';
import {
  QUARTER_BAY, QUARTER_BLOCKS, QUARTER_BOUNDS, QUARTER_DOOR, QUARTER_KERB, QUARTER_NEIGHBOURS, QUARTER_PAVEMENTS, QUARTER_ROUNDABOUTS, QUARTER_SOLIDS, quarterBlockBox, quarterFloor, quarterHeight, quarterSolidBox,
  type QuarterRect,
} from './quarterLayout';

const SLAB = 0.4;
const GRADE_TURNS = [-230, -140, -90, -50, 100, 200];

// A pavement's slab, tilted to the grade; cut where the grade turns.
export function slabs(r: QuarterRect): GroundBox[] {
  const marks = [r.z0, ...GRADE_TURNS.filter((z) => z > r.z0 && z < r.z1), r.z1];
  return marks.slice(1).map((z1, i) => {
    const z0 = marks[i]!;
    const [y0, y1] = [quarterHeight(z0), quarterHeight(z1)];
    const tilt = -Math.atan2(y1 - y0, z1 - z0);
    const half = SLAB / 2;
    return {
      // Its top face runs from (z0, y0) to (z1, y1), a kerb higher.
      center: vec3((r.x0 + r.x1) / 2, (y0 + y1) / 2 + QUARTER_KERB - half * Math.cos(tilt), (z0 + z1) / 2 - half * Math.sin(tilt)),
      halfExtents: vec3((r.x1 - r.x0) / 2, half, Math.hypot(z1 - z0, y1 - y0) / 2),
      rot: tilt === 0 ? IDENTITY : quatFromAxisAngle(vec3(1, 0, 0), tilt),
      surface: 'road',
    };
  });
}

const { x0, x1, z0, z1 } = QUARTER_BOUNDS;
const EDGE = 0.5;
const PERIMETER = 12;
export const box = (ax0: number, ax1: number, az0: number, az1: number, bottom: number, top: number): Box => ({
  center: vec3((ax0 + ax1) / 2, (top + bottom) / 2, (az0 + az1) / 2),
  halfExtents: vec3((ax1 - ax0) / 2, (top - bottom) / 2, (az1 - az0) / 2),
  rot: IDENTITY,
});

const blocks = [
  ...QUARTER_BLOCKS.map(quarterBlockBox),
  box(x0 - EDGE, x1 + EDGE, z0 - EDGE, z0, -2, PERIMETER),
  box(x0 - EDGE, x1 + EDGE, z1, z1 + EDGE, -2, PERIMETER),
  box(x0 - EDGE, x0, z0, z1, -2, PERIMETER),
  box(x1, x1 + EDGE, z0, z1, -2, PERIMETER),
];
const walls = [...blocks, ...QUARTER_SOLIDS.map(quarterSolidBox)];

// Heading `yaw`, standing on the road.
export const pose = (x: number, z: number, yaw: number) => ({ pos: vec3(x, quarterFloor(x, z), z), rot: yaw === 0 ? IDENTITY : quatFromAxisAngle(vec3(0, 1, 0), yaw) });
const START = pose(43, 290, 0);
const trigger = (x: number, z: number, halfX: number, halfZ: number): Box => box(x - halfX, x + halfX, z - halfZ, z + halfZ, -1, 12);

const checkpoints = [
  { id: 'cp-0', trigger: trigger(START.pos.x, START.pos.z, 6, 6), spawn: START },
  // On the south side of each roundabout's circle, heading east with the traffic.
  ...QUARTER_ROUNDABOUTS.map((r, i) => ({ id: `cp-${i + 1}`, trigger: trigger(r.x, r.z, r.half, r.half), spawn: pose(r.x, r.z + r.lane, -Math.PI / 2) })),
];

const flat: BuiltCourse = {
  id: 'quarter',
  label: 'The rich quarter',
  ground: QUARTER_PAVEMENTS.flatMap(slabs),
  walls,
  props: [],
  pickups: [],
  anchors: [],
  stops: [],
  coins: [],
  decor: [],
  ravines: [],
  checkpoints,
  route: [[START.pos.x, START.pos.z], [40, 50], [240, 50], [240, -180], [60, -180], [60, -30], [QUARTER_BAY.x, -30]],
  // Out of reach, under the kill plane: a story world is never won.
  finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
  killPlaneY: -20,
  targetTime: 1,
  quarter: {
    bay: { center: vec3(QUARTER_BAY.x, quarterHeight(QUARTER_BAY.z) + 1, QUARTER_BAY.z), halfExtents: vec3(QUARTER_BAY.length / 2, 1.5, QUARTER_BAY.width / 2), rot: IDENTITY },
    bayYaw: QUARTER_BAY.yaw,
    door: QUARTER_DOOR,
    neighbours: QUARTER_NEIGHBOURS.map((n) => blocks.length + QUARTER_SOLIDS.indexOf(n)),
    lanes: [...QUARTER_LANES],
  },
};

// Off the whole metres: a walker standing exactly on an edge of the heightfield is not found on the ground.
const [gx, gz] = [x0 - 0.13, z0 - 0.29];
export const quarter: BuiltCourse = deepFreeze(withTerrain(flat, [makePatch('quarter-ground', gx, gz, 2, Math.ceil((x1 - gx) / 2), Math.ceil((z1 - gz) / 2), quarterFloor, 'road')]));
