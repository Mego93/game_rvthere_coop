import type { Box, BuiltCourse } from '../course';
import { IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import { withTerrain } from '../terrain';
import { TRAFFIC_HALF } from '../traffic';
import {
  JAM_BARRIER_HEIGHT, JAM_BARRIERS, JAM_BLOCKAGES, JAM_BLOCKS, JAM_CHECKPOINTS, JAM_DIVIDER, JAM_DOOR, JAM_PAVEMENTS, JAM_PROPS, JAM_QUEUES, JAM_RIAD, JAM_SITES, JAM_SOLIDS, JAM_STOP_RECT, jamFloor,
} from './jamLayout';
import { box, pose, quarter, slabs } from './quarter';
import { QUARTER_BASE, QUARTER_BOUNDS, quarterBlockBox, quarterSolidBox } from './quarterLayout';

const { x0, x1, z0, z1 } = QUARTER_BOUNDS;
const EDGE = 0.5;
const PERIMETER = 12;
// Pieces short enough to follow the grade.
const PIECE = 10;

const unseen = (b: Box): Box => ({ ...b, unseen: true });

const barriers = JAM_BARRIERS.map((r) => {
  const floors = [jamFloor(r.x0, r.z0), jamFloor(r.x1, r.z1)];
  return unseen(box(r.x0, r.x1, r.z0, r.z1, Math.min(...floors) - 0.5, Math.max(...floors) + JAM_BARRIER_HEIGHT));
});

const divider = Array.from({ length: Math.ceil((JAM_DIVIDER.z1 - JAM_DIVIDER.z0) / PIECE) }, (_, i) => {
  const from = JAM_DIVIDER.z0 + i * PIECE;
  const to = Math.min(JAM_DIVIDER.z1, from + PIECE);
  const floors = [jamFloor(43, from), jamFloor(43, to)];
  return unseen(box(JAM_DIVIDER.x0, JAM_DIVIDER.x1, from, to, Math.min(...floors) - 0.5, Math.max(...floors) + JAM_DIVIDER.wall));
});

const flankers = JAM_SITES.flatMap((site) =>
  site.flankers.map((f): Box => {
    const half = TRAFFIC_HALF[f.kind];
    return { center: vec3(f.x, jamFloor(f.x, f.z) + half.y - 0.1, f.z), halfExtents: half, rot: f.yaw === 0 ? IDENTITY : quatFromAxisAngle(vec3(0, 1, 0), f.yaw), unseen: true };
  }),
);

const walls = [
  ...JAM_BLOCKS.map(quarterBlockBox),
  box(x0 - EDGE, x1 + EDGE, z0 - EDGE, z0, QUARTER_BASE, PERIMETER),
  box(x0 - EDGE, x1 + EDGE, z1, z1 + EDGE, QUARTER_BASE, PERIMETER),
  box(x0 - EDGE, x0, z0, z1, QUARTER_BASE, PERIMETER),
  box(x1, x1 + EDGE, z0, z1, QUARTER_BASE, PERIMETER),
  ...JAM_SOLIDS.map(quarterSolidBox),
  box(JAM_RIAD.x0, JAM_RIAD.x1, JAM_RIAD.z0, JAM_RIAD.z1, QUARTER_BASE, JAM_RIAD.floor + JAM_RIAD.h),
  ...barriers,
  ...divider,
  ...flankers,
];

const checkpoints = JAM_CHECKPOINTS.map((c, i) => ({ id: `cp-${i}`, trigger: box(c.x - 4, c.x + 4, c.z - 4, c.z + 4, -1, 12), spawn: pose(c.x, c.z, c.yaw) }));
const stop = JAM_STOP_RECT;
const stopFloor = jamFloor((stop.x0 + stop.x1) / 2, (stop.z0 + stop.z1) / 2);

const flat: BuiltCourse = {
  id: 'jam',
  label: 'The way to the riad',
  ground: JAM_PAVEMENTS.flatMap(slabs),
  walls,
  props: [...JAM_PROPS],
  pickups: [],
  anchors: [],
  stops: [],
  coins: [],
  decor: [],
  ravines: [],
  checkpoints,
  route: [[43, 290], [43, 60], [41.575, 44], [41.575, -31.575], [-22, -31.575], [-60, -30], [-60, -94]],
  // Out of reach, under the kill plane: a story world is never won.
  finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
  killPlaneY: -20,
  targetTime: 1,
  jam: {
    door: JAM_DOOR,
    stop: box(stop.x0, stop.x1, stop.z0, stop.z1, stopFloor - 0.5, stopFloor + 2.5),
    blockages: [...JAM_BLOCKAGES],
    queues: [...JAM_QUEUES],
    marker: JAM_DOOR,
  },
};

export const jam: BuiltCourse = deepFreeze(withTerrain(flat, [...quarter.terrain!]));
